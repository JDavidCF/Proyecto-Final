from sqlalchemy.orm import Session

from app.models.notificacion import Notificacion
from app.models.usuario import Usuario


def notificar_usuario(
    db: Session,
    usuario_id: int,
    *,
    tipo: str,
    titulo: str,
    mensaje: str,
    severidad: str = "info",
    referencia_tipo: str | None = None,
    referencia_id: int | None = None,
) -> None:
    db.add(
        Notificacion(
            usuario_id=usuario_id,
            tipo=tipo,
            titulo=titulo,
            mensaje=mensaje,
            severidad=severidad,
            referencia_tipo=referencia_tipo,
            referencia_id=referencia_id,
        )
    )


def notificar_roles(
    db: Session,
    roles: tuple[str, ...],
    *,
    tipo: str,
    titulo: str,
    mensaje: str,
    severidad: str = "info",
    referencia_tipo: str | None = None,
    referencia_id: int | None = None,
) -> None:
    usuarios = db.query(Usuario).filter(
        Usuario.rol.in_(roles),
        Usuario.activo.is_(True),
    ).all()
    for usuario in usuarios:
        notificar_usuario(
            db,
            usuario.id,
            tipo=tipo,
            titulo=titulo,
            mensaje=mensaje,
            severidad=severidad,
            referencia_tipo=referencia_tipo,
            referencia_id=referencia_id,
        )
