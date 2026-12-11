from decimal import Decimal
from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from app.api.routers.pedidos import crear_pedido
from app.models.producto import calcular_precio_con_descuento
from app.schemas.pedido import DetallePedidoCrear, PedidoCrear
from app.schemas.producto import ProductoCrear


@pytest.mark.parametrize(
    ("price", "discount", "expected"),
    [
        ("389000.00", "15.00", "330650.00"),
        ("99.99", "10.00", "89.99"),
        ("100.00", "0.00", "100.00"),
        ("10.00", "100.00", "0.00"),
    ],
)
def test_discounted_price_is_rounded_to_cents(price, discount, expected):
    assert calcular_precio_con_descuento(
        Decimal(price),
        Decimal(discount),
    ) == Decimal(expected)


def test_product_payload_defaults_optional_merchandising_fields():
    product = ProductoCrear(
        codigo="SKU-1",
        nombre="Producto",
        categoria="General",
        precio=100,
        stock=1,
        marca="Marca",
    )

    assert product.imagen_url is None
    assert product.descuento_porcentaje == Decimal(0)


@pytest.mark.parametrize("discount", ["-1", "100.01"])
def test_product_payload_rejects_discount_outside_percentage_range(discount):
    with pytest.raises(ValidationError):
        ProductoCrear(
            codigo="SKU-1",
            nombre="Producto",
            categoria="General",
            precio=100,
            stock=1,
            marca="Marca",
            descuento_porcentaje=discount,
        )


def test_product_payload_rejects_non_https_image_urls():
    with pytest.raises(ValidationError):
        ProductoCrear(
            codigo="SKU-1",
            nombre="Producto",
            categoria="General",
            precio=100,
            stock=1,
            marca="Marca",
            imagen_url="http://example.com/product.png",
        )


def test_order_creation_rejects_combined_quantity_over_current_stock():
    product = SimpleNamespace(id=7, disponible=True, stock=2, nombre="Scanner")

    class Query:
        def filter(self, *_conditions):
            return self

        def first(self):
            return product

    class Database:
        def query(self, _model):
            return Query()

    with pytest.raises(HTTPException) as error:
        crear_pedido(
            PedidoCrear(
                detalles=[
                    DetallePedidoCrear(producto_id=7, cantidad=2),
                    DetallePedidoCrear(producto_id=7, cantidad=1),
                ],
                direccion_entrega="Calle 123, Bogotá",
            ),
            db=Database(),
            usuario=SimpleNamespace(id=3),
        )

    assert error.value.status_code == 400
    assert "Stock insuficiente" in error.value.detail


def test_order_delivery_address_is_normalized():
    order = PedidoCrear(
        detalles=[DetallePedidoCrear(producto_id=7, cantidad=1)],
        direccion_entrega="  Calle  123, \n Bogotá  ",
    )

    assert order.direccion_entrega == "Calle 123, Bogotá"


@pytest.mark.parametrize("address", ["", "   ", "Calle"])
def test_order_delivery_address_must_be_complete(address):
    with pytest.raises(ValidationError):
        PedidoCrear(
            detalles=[DetallePedidoCrear(producto_id=7, cantidad=1)],
            direccion_entrega=address,
        )
