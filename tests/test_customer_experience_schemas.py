from types import SimpleNamespace

import pytest
from pydantic import ValidationError

from app.schemas.experiencia_cliente import SolicitudSoporteRespuestaStaff
from app.schemas.producto import ProductoClienteRespuesta
from app.schemas.usuario import UsuarioPerfilActualizar


def test_customer_profile_accepts_supported_locale():
    profile = UsuarioPerfilActualizar(nombre="Cliente", preferencia_idioma="pt-BR")

    assert profile.preferencia_idioma == "pt-BR"


def test_customer_profile_rejects_unsupported_locale():
    with pytest.raises(ValidationError):
        UsuarioPerfilActualizar(nombre="Cliente", preferencia_idioma="xx")


def test_staff_can_close_support_request_without_replacing_existing_response():
    update = SolicitudSoporteRespuestaStaff(estado="cerrada")

    assert update.respuesta is None


def test_customer_product_response_hides_exact_stock():
    product = SimpleNamespace(
        id=1,
        codigo="SKU-1",
        nombre="Producto",
        categoria="General",
        precio=100,
        marca="Marca",
        disponible=True,
        destacado=True,
        imagen_url=None,
        descuento_porcentaje=0,
        descripcion=None,
        galeria_imagenes=[],
        especificaciones={},
        presentacion=None,
        garantia=None,
        nivel_disponibilidad="DISPONIBLE",
    )
    response = ProductoClienteRespuesta.model_validate(product)

    assert response.nivel_disponibilidad == "DISPONIBLE"
    assert response.destacado is True
    assert "stock" not in response.model_dump()


def test_fastapi_startup_registers_all_sqlalchemy_relationships():
    from sqlalchemy.orm import configure_mappers

    from app.main import app

    configure_mappers()

    assert app.title == "StockNova API"
