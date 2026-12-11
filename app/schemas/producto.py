from decimal import Decimal

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class ProductoCrear(BaseModel):
    codigo: str = Field(min_length=1, max_length=50)
    nombre: str = Field(min_length=1, max_length=100)
    categoria: str = Field(min_length=1, max_length=100)
    precio: float = Field(gt=0)
    stock: int = Field(ge=0)
    marca: str = Field(min_length=1, max_length=100)
    disponible: bool = True
    destacado: bool = False
    imagen_url: str | None = Field(default=None, max_length=500)
    descuento_porcentaje: Decimal = Field(
        default=Decimal(0),
        ge=0,
        le=100,
        max_digits=5,
        decimal_places=2
    )
    descripcion: str | None = Field(default=None, max_length=4000)
    galeria_imagenes: list[str] = Field(default_factory=list, max_length=8)
    especificaciones: dict[str, str] = Field(default_factory=dict)
    presentacion: str | None = Field(default=None, max_length=120)
    garantia: str | None = Field(default=None, max_length=200)

    @field_validator("imagen_url")
    @classmethod
    def validate_image_url(cls, value: str | None) -> str | None:
        if value is None:
            return None
        image_url = value.strip()
        if not image_url:
            return None
        if image_url.startswith("//") or (
            not image_url.startswith("/") and not image_url.startswith("https://")
        ):
            raise ValueError("La imagen debe ser una ruta local o una URL HTTPS")
        return image_url

    @field_validator("galeria_imagenes")
    @classmethod
    def validate_gallery(cls, values: list[str]) -> list[str]:
        for value in values:
            image_url = value.strip()
            if image_url.startswith("//") or (
                not image_url.startswith("/") and not image_url.startswith("https://")
            ):
                raise ValueError("Las imágenes deben usar rutas locales o URLs HTTPS")
        return [value.strip() for value in values if value.strip()]


class ProductoRespuesta(ProductoCrear):
    id: int
    nivel_disponibilidad: Literal["DISPONIBLE", "POCAS_UNIDADES", "AGOTADO"]

    model_config = ConfigDict(from_attributes=True)


class ProductoClienteRespuesta(BaseModel):
    id: int
    codigo: str
    nombre: str
    categoria: str
    precio: float
    marca: str
    disponible: bool
    destacado: bool
    imagen_url: str | None
    descuento_porcentaje: Decimal
    descripcion: str | None
    galeria_imagenes: list[str]
    especificaciones: dict[str, str]
    presentacion: str | None
    garantia: str | None
    nivel_disponibilidad: Literal["DISPONIBLE", "POCAS_UNIDADES", "AGOTADO"]

    model_config = ConfigDict(from_attributes=True)
