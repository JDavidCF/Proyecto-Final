import asyncio
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import MagicMock

import httpx
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import create_engine, event
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import sessionmaker

from app.api.routers import asistente
from app.api.routers.asistente import (
    AssistantRequest,
    build_model_payload,
    contains_sensitive_data,
    extract_model_answer,
)
from app.main import app
from app.models.producto import Producto


def empty_catalog_db():
    db = MagicMock()
    db.query.return_value.filter.return_value.order_by.return_value.limit.return_value.all.return_value = []
    return db


def test_assistant_request_trims_message_and_rejects_private_data():
    request = AssistantRequest(message="  ¿Cómo consulto mis pedidos?  ")
    assert request.message == "¿Cómo consulto mis pedidos?"

    with pytest.raises(ValidationError):
        AssistantRequest(message="Mi correo es cliente@example.com")


def test_assistant_request_rejects_unsupported_language_and_extra_fields():
    with pytest.raises(ValidationError):
        AssistantRequest(message="Help me", language="xx")

    with pytest.raises(ValidationError):
        AssistantRequest(message="Help me", account_id=123)


def test_model_payload_contains_only_question_and_allowlisted_section_context():
    request = AssistantRequest(
        message="¿Cómo registro un ajuste?",
        language="es-CO",
        section="movements",
    )
    payload = build_model_payload(request)
    serialized = str(payload)

    assert "¿Cómo registro un ajuste?" in serialized
    assert "inventory movements" in serialized
    assert "Reply in Spanish (Colombia)" in serialized
    assert "user@example.com" not in serialized
    assert "private_user_data" not in serialized


def test_extract_model_answer_joins_text_parts_and_handles_empty_response():
    payload = {
        "candidates": [
            {"content": {"parts": [{"text": "Primera parte."}, {"text": "Segunda parte."}]}}
        ]
    }
    assert extract_model_answer(payload) == "Primera parte. Segunda parte."
    assert extract_model_answer({"candidates": []}) is None


@pytest.mark.parametrize(
    "message",
    [
        "Mi teléfono es +57 300 123 4567",
        "Mi teléfono es 3001234567",
        "Mi clave es super-secret-value",
        "Mi token es eyJabcdefghijk.abcdefghijk.abcdefghijk",
        "Consulta mi pedido PED-1047",
    ],
)
def test_sensitive_values_are_detected(message):
    assert contains_sensitive_data(message)


def test_assistant_endpoint_uses_server_key_and_sends_only_current_question(monkeypatch):
    sent_requests = []
    real_async_client = httpx.AsyncClient

    async def provider_response(request):
        sent_requests.append(request)
        return httpx.Response(
            200,
            json={
                "candidates": [
                    {"content": {"parts": [{"text": "Abre el módulo de pedidos."}]}}
                ]
            },
            request=request,
        )

    transport = httpx.MockTransport(provider_response)
    monkeypatch.setenv("GEMINI_API_KEY", "test-server-key")

    def mock_client(*, timeout):
        return real_async_client(timeout=timeout, transport=transport)

    monkeypatch.setattr(asistente.httpx, "AsyncClient", mock_client)
    asistente._requests_by_actor.pop(321, None)
    request = AssistantRequest(
        message="¿Dónde veo mis pedidos?",
        language="es-CO",
        section="orders",
    )

    result = asyncio.run(
        asistente.consultar_asistente(request, usuario=SimpleNamespace(id=321), db=empty_catalog_db())
    )

    assert result.answer == "Abre el módulo de pedidos."
    assert len(sent_requests) == 1
    outgoing = sent_requests[0]
    assert outgoing.headers["x-goog-api-key"] == "test-server-key"
    assert outgoing.headers.get("authorization") is None
    assert "test-server-key" not in str(outgoing.url)
    outgoing_body = outgoing.content.decode("utf-8")
    assert "¿Dónde veo mis pedidos?" in outgoing_body
    assert "321" not in outgoing_body
    assert "test-server-key" not in outgoing_body
    asistente._requests_by_actor.pop(321, None)


def test_assistant_endpoint_reports_missing_server_key(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    asistente._requests_by_actor.pop(654, None)

    with pytest.raises(HTTPException) as error:
        asyncio.run(
            asistente.consultar_asistente(
                AssistantRequest(message="¿Cómo creo un pedido?"),
                usuario=SimpleNamespace(id=654),
                db=empty_catalog_db(),
            )
        )

    assert error.value.status_code == 503
    assert ".env" in error.value.detail
    assert "reinicia FastAPI" in error.value.detail


@pytest.mark.parametrize("provider_status", [401, 403])
def test_assistant_reports_invalid_or_unauthorized_provider_key(monkeypatch, provider_status):
    real_async_client = httpx.AsyncClient

    async def provider_response(request):
        return httpx.Response(
            provider_status,
            json={"error": {"message": "provider details"}},
            request=request,
        )

    transport = httpx.MockTransport(provider_response)
    monkeypatch.setenv("GEMINI_API_KEY", "invalid-test-key")

    def mock_client(*, timeout):
        return real_async_client(timeout=timeout, transport=transport)

    monkeypatch.setattr(asistente.httpx, "AsyncClient", mock_client)
    user_id = f"invalid-provider-key:{provider_status}"
    asistente._requests_by_actor.pop(user_id, None)

    with pytest.raises(HTTPException) as error:
        asyncio.run(
            asistente.consultar_asistente(
                AssistantRequest(message="¿Cómo creo un pedido?"),
                usuario=SimpleNamespace(id=user_id),
                db=empty_catalog_db(),
            )
        )

    assert error.value.status_code == 503
    assert "clave del servicio de IA" in error.value.detail
    asistente._requests_by_actor.pop(user_id, None)


def test_assistant_rate_limit_is_per_user():
    user_id = 987
    asistente._requests_by_actor.pop(user_id, None)

    async def make_requests():
        for _ in range(asistente.REQUESTS_PER_MINUTE):
            await asistente.enforce_rate_limit(user_id)
        with pytest.raises(HTTPException) as error:
            await asistente.enforce_rate_limit(user_id)
        assert error.value.status_code == 429

    asyncio.run(make_requests())
    asistente._requests_by_actor.pop(user_id, None)


def test_assistant_route_is_registered_and_requires_authentication():
    response = TestClient(app).post(
        "/asistente/consulta",
        json={"message": "¿Cómo consulto mis pedidos?", "language": "es-CO", "section": "orders"},
    )
    assert response.status_code == 401


def test_public_assistant_route_is_available_without_login(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    asistente._requests_by_actor.pop("guest:testclient", None)
    response = TestClient(app).post(
        "/asistente/consulta-publica",
        json={"message": "¿Qué puedo hacer en StockNova?", "section": "general"},
    )
    assert response.status_code == 503
    assert "GEMINI_API_KEY" in response.json()["detail"]


def test_catalog_context_ranks_product_matches_and_excludes_exact_stock():
    engine = create_engine("sqlite:///:memory:")

    @event.listens_for(engine, "connect")
    def register_translate(dbapi_connection, _connection_record):
        def translate(value, source, target):
            mapping = dict(zip(source, target))
            return "".join(mapping.get(character, character) for character in value)

        dbapi_connection.create_function("translate", 3, translate)

    Producto.__table__.create(engine)
    session_factory = sessionmaker(bind=engine)
    with session_factory() as db:
        db.add_all([
            Producto(
                codigo="JAB-003",
                nombre="Jabón de manos",
                categoria="Aseo",
                marca="Limpio",
                descripcion="Jabón líquido para limpieza e higiene.",
                precio=12000,
                descuento_porcentaje=10,
                disponible=True,
                stock=47,
                destacado=False,
                presentacion="500 ml",
                especificaciones={"Origen": "Colombia", "Instrucciones": "Uso externo"},
            ),
            Producto(
                codigo="JAB-008",
                nombre="Jabón neutro",
                categoria="Aseo",
                marca="Cuidado",
                descripcion="Producto para higiene diaria.",
                precio=9000,
                descuento_porcentaje=0,
                disponible=True,
                stock=6,
                destacado=True,
            ),
            Producto(
                codigo="JAB-009",
                nombre="Jabón de manos fuera de venta",
                categoria="Aseo",
                marca="Limpio",
                precio=8000,
                stock=0,
                disponible=False,
            ),
        ])
        db.commit()

        products = asistente.retrieve_catalog_products(db, "¿Qué usos tiene el jabón de manos?")

    assert [product["sku"] for product in products] == ["JAB-003", "JAB-008"]
    assert Decimal(str(products[0]["price"])) == Decimal("10800.00")
    assert products[0]["specifications"]["Origen"] == "Colombia"
    assert all("stock" not in product for product in products)
    assert "47" not in str(products)
    assert "usuario" not in str(products).lower()


def test_catalog_retrieval_skips_generic_requests_without_terms():
    db = empty_catalog_db()

    assert asistente.retrieve_catalog_products(db, "¿Qué puedo hacer?") == []
    db.query.assert_not_called()


def test_catalog_database_failure_returns_service_unavailable():
    db = MagicMock()
    db.query.side_effect = SQLAlchemyError("database unavailable")

    with pytest.raises(HTTPException) as error:
        asistente.retrieve_catalog_products(db, "¿Qué ofrece el jabón?")

    assert error.value.status_code == 503
    assert "No se pudo consultar el catálogo" in error.value.detail
