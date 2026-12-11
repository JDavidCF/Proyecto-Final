from sqlalchemy import Boolean, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class DireccionCliente(Base):
    __tablename__ = "direcciones_cliente"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    usuario_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("usuarios.id", ondelete="CASCADE"), nullable=False, index=True
    )
    alias: Mapped[str] = mapped_column(String(60), nullable=False)
    direccion: Mapped[str] = mapped_column(String(500), nullable=False)
    ciudad: Mapped[str] = mapped_column(String(120), nullable=False)
    indicaciones: Mapped[str | None] = mapped_column(Text, nullable=True)
    predeterminada: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
