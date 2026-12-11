from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.experiencia_cliente import EventoPedidoRespuesta

class DetallePedidoCrear(BaseModel):
    producto_id: int
    cantidad: int = Field(gt=0)


class PedidoCrear(BaseModel):
    detalles: list[DetallePedidoCrear] = Field(min_length=1)
    direccion_entrega: str = Field(min_length=8, max_length=500)

    @field_validator("direccion_entrega")
    @classmethod
    def validar_direccion_entrega(cls, value: str) -> str:
        normalized = " ".join(value.split())
        if len(normalized) < 8:
            raise ValueError("La dirección de entrega debe tener al menos 8 caracteres")
        return normalized


class DetallePedidoRespuesta(BaseModel):
    id: int
    producto_id: int
    nombre_producto: str
    cantidad: int
    precio_unitario: float
    subtotal: float

    model_config = ConfigDict(from_attributes=True)


class PedidoRespuesta(BaseModel):
    id: int
    usuario_id: int
    fecha: datetime
    estado: str
    total: float
    direccion_entrega: str | None = None
    detalles: list[DetallePedidoRespuesta]
    eventos: list[EventoPedidoRespuesta] = Field(default_factory=list)

    model_config = ConfigDict(from_attributes=True)


class PedidoCambiarEstado(BaseModel):
    estado: Literal["confirmado", "rechazado"]
