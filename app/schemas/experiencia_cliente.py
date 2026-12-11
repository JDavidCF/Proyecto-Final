from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class DireccionClienteBase(BaseModel):
    alias: str = Field(min_length=1, max_length=60)
    direccion: str = Field(min_length=8, max_length=500)
    ciudad: str = Field(min_length=1, max_length=120)
    indicaciones: str | None = Field(default=None, max_length=1000)
    predeterminada: bool = False

    @field_validator("alias", "direccion", "ciudad")
    @classmethod
    def normalizar_texto_requerido(cls, value: str) -> str:
        normalized = " ".join(value.split())
        if not normalized:
            raise ValueError("Este campo es obligatorio")
        return normalized

    @field_validator("indicaciones")
    @classmethod
    def normalizar_indicaciones(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = " ".join(value.split())
        return normalized or None


class DireccionClienteCrear(DireccionClienteBase):
    pass


class DireccionClienteRespuesta(DireccionClienteBase):
    id: int

    model_config = ConfigDict(from_attributes=True)


class NotificacionRespuesta(BaseModel):
    id: int
    tipo: str
    titulo: str
    mensaje: str
    severidad: Literal["info", "success", "warning", "critical"]
    referencia_tipo: str | None
    referencia_id: int | None
    creada_en: datetime
    leida_en: datetime | None
    resuelta_en: datetime | None

    model_config = ConfigDict(from_attributes=True)


class EventoPedidoRespuesta(BaseModel):
    id: int
    actor_id: int | None
    estado_anterior: str | None
    estado_nuevo: str
    nota: str | None
    creada_en: datetime

    model_config = ConfigDict(from_attributes=True)


class CotizacionDetalleCrear(BaseModel):
    producto_id: int
    cantidad: int = Field(gt=0, le=10000)


class CotizacionCrear(BaseModel):
    detalles: list[CotizacionDetalleCrear] = Field(min_length=1, max_length=50)
    observaciones: str | None = Field(default=None, max_length=2000)


class CotizacionRespuestaComercial(BaseModel):
    respuesta: str = Field(min_length=1, max_length=2000)
    vence_en: datetime
    detalles: list[CotizacionLineaPropuesta] = Field(min_length=1, max_length=50)


class CotizacionLineaPropuesta(BaseModel):
    id: int
    precio_unitario_propuesto: Decimal = Field(gt=0, max_digits=10, decimal_places=2)


class CotizacionEstadoActualizar(BaseModel):
    estado: Literal["aceptada", "rechazada"]


class CotizacionDetalleRespuesta(BaseModel):
    id: int
    producto_id: int
    nombre_producto: str
    cantidad: int
    precio_unitario_propuesto: Decimal | None

    model_config = ConfigDict(from_attributes=True)


class CotizacionRespuesta(BaseModel):
    id: int
    usuario_id: int
    estado: str
    observaciones: str | None
    respuesta: str | None
    total_propuesto: Decimal | None
    vence_en: datetime | None
    creada_en: datetime
    respondida_en: datetime | None
    detalles: list[CotizacionDetalleRespuesta]

    model_config = ConfigDict(from_attributes=True)


class SolicitudSoporteCrear(BaseModel):
    asunto: str = Field(min_length=4, max_length=160)
    mensaje: str = Field(min_length=10, max_length=4000)


class SolicitudSoporteRespuestaStaff(BaseModel):
    respuesta: str | None = Field(default=None, max_length=4000)
    estado: Literal["respondida", "cerrada"] = "respondida"


class SolicitudSoporteRespuesta(BaseModel):
    id: int
    usuario_id: int
    asunto: str
    mensaje: str
    respuesta: str | None
    estado: str
    creada_en: datetime
    actualizada_en: datetime

    model_config = ConfigDict(from_attributes=True)
