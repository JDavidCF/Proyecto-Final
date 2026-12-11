from decimal import ROUND_HALF_UP, Decimal
from typing import Literal

from sqlalchemy import JSON, Boolean, Integer, Numeric, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


def calcular_precio_con_descuento(
    precio: Decimal | float,
    descuento_porcentaje: Decimal | float
) -> Decimal:
    descuento = Decimal(str(descuento_porcentaje))
    precio_decimal = Decimal(str(precio))
    precio_final = precio_decimal * (Decimal(100) - descuento) / Decimal(100)
    return precio_final.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


class Producto(Base):
    __tablename__ = "productos"

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        index=True
    )

    codigo: Mapped[str] = mapped_column(
        String(50),
        unique=True,
        nullable=False
    )

    nombre: Mapped[str] = mapped_column(
        String(100),
        nullable=False
    )

    categoria: Mapped[str] = mapped_column(
        String(100),
        nullable=False
    )

    precio: Mapped[float] = mapped_column(
        Numeric(10, 2),
        nullable=False
    )

    stock: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False
    )

    marca: Mapped[str] = mapped_column(
        String(100),
        nullable=False
    )

    disponible: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        nullable=False
    )

    destacado: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default=text("false"),
        nullable=False,
    )

    imagen_url: Mapped[str | None] = mapped_column(
        String(500),
        nullable=True
    )

    descuento_porcentaje: Mapped[Decimal] = mapped_column(
        Numeric(5, 2),
        default=Decimal(0),
        server_default=text("0"),
        nullable=False
    )

    descripcion: Mapped[str | None] = mapped_column(Text, nullable=True)

    galeria_imagenes: Mapped[list[str]] = mapped_column(
        JSON, default=list, server_default=text("'[]'"), nullable=False
    )

    especificaciones: Mapped[dict[str, str]] = mapped_column(
        JSON, default=dict, server_default=text("'{}'"), nullable=False
    )

    presentacion: Mapped[str | None] = mapped_column(String(120), nullable=True)

    garantia: Mapped[str | None] = mapped_column(String(200), nullable=True)

    @property
    def precio_con_descuento(self) -> Decimal:
        return calcular_precio_con_descuento(
            self.precio,
            self.descuento_porcentaje or 0
        )

    @property
    def nivel_disponibilidad(self) -> Literal["DISPONIBLE", "POCAS_UNIDADES", "AGOTADO"]:
        if not self.disponible or self.stock <= 0:
            return "AGOTADO"
        if self.stock <= 5:
            return "POCAS_UNIDADES"
        return "DISPONIBLE"
