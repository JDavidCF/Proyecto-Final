from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class UsuarioCrear(BaseModel):
    nombre: str = Field(min_length=1, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8)


class UsuarioRespuesta(BaseModel):
    id: int
    nombre: str
    email: EmailStr
    rol: str
    activo: bool
    telefono: str | None = None
    empresa: str | None = None
    identificacion_fiscal: str | None = None
    preferencia_idioma: str = "es-CO"

    model_config = ConfigDict(from_attributes=True)


class UsuarioLogin(BaseModel):
    email: EmailStr
    password: str


class UsuarioCambiarRol(BaseModel):
    rol: Literal["administrador", "empleado", "cliente"]
    activo: bool
    model_config = ConfigDict(from_attributes=True)


class UsuarioPerfilActualizar(BaseModel):
    nombre: str = Field(min_length=1, max_length=100)
    telefono: str | None = Field(default=None, max_length=30)
    empresa: str | None = Field(default=None, max_length=150)
    identificacion_fiscal: str | None = Field(default=None, max_length=50)
    preferencia_idioma: Literal[
        "es-CO",
        "en",
        "ru",
        "it",
        "fr",
        "pt-BR",
        "zh-CN",
        "ja",
        "la",
        "de",
        "ar",
        "ko",
        "hi",
    ] = "es-CO"


class UsuarioCambiarContrasena(BaseModel):
    contrasena_actual: str = Field(min_length=1)
    contrasena_nueva: str = Field(min_length=8, max_length=128)
