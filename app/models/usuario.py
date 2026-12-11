from sqlalchemy import Boolean, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base
from app.models.rol import Rol


class Usuario(Base):
    __tablename__ = "usuarios"

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        index=True
    )

    nombre: Mapped[str] = mapped_column(
        String(100),
        nullable=False
    )

    email: Mapped[str] = mapped_column(
        String(150),
        unique=True,
        nullable=False,
        index=True
    )

    password_hash: Mapped[str] = mapped_column(
        String(255),
        nullable=False
    )

    rol: Mapped[str] = mapped_column(
        String(20),
        ForeignKey("roles.nombre"),
        default="cliente",
        nullable=False
    )

    activo: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        nullable=False
    )

    telefono: Mapped[str | None] = mapped_column(String(30), nullable=True)

    empresa: Mapped[str | None] = mapped_column(String(150), nullable=True)

    identificacion_fiscal: Mapped[str | None] = mapped_column(String(50), nullable=True)

    preferencia_idioma: Mapped[str] = mapped_column(
        String(12),
        default="es-CO",
        nullable=False
    )

    rol_relacion = relationship(Rol, back_populates="usuarios")
