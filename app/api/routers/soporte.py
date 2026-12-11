from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.dependencies import requerir_roles
from app.core.notifications import notificar_roles, notificar_usuario
from app.database.connection import get_db
from app.models.solicitud_soporte import SolicitudSoporte
from app.models.usuario import Usuario
from app.schemas.experiencia_cliente import (
    SolicitudSoporteCrear,
    SolicitudSoporteRespuesta,
    SolicitudSoporteRespuestaStaff,
)

router = APIRouter(prefix="/soporte", tags=["Centro de ayuda"])


@router.post(
    "/solicitudes",
    response_model=SolicitudSoporteRespuesta,
    status_code=status.HTTP_201_CREATED,
)
def crear_solicitud(
    datos: SolicitudSoporteCrear,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(requerir_roles("cliente")),
):
    ticket = SolicitudSoporte(
        usuario_id=usuario.id,
        asunto=datos.asunto.strip(),
        mensaje=datos.mensaje.strip(),
    )
    db.add(ticket)
    db.flush()
    notificar_roles(
        db,
        ("administrador", "empleado"),
        tipo="soporte_nuevo",
        titulo="Nueva solicitud de ayuda",
        mensaje=f"{usuario.nombre} envió la solicitud «{ticket.asunto}».",
        referencia_tipo="soporte",
        referencia_id=ticket.id,
    )
    db.commit()
    db.refresh(ticket)
    return ticket


@router.get("/mis-solicitudes", response_model=list[SolicitudSoporteRespuesta])
def mis_solicitudes(
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(requerir_roles("cliente")),
):
    return (
        db.query(SolicitudSoporte)
        .filter(SolicitudSoporte.usuario_id == usuario.id)
        .order_by(SolicitudSoporte.actualizada_en.desc())
        .all()
    )


@router.get("/solicitudes", response_model=list[SolicitudSoporteRespuesta])
def listar_solicitudes(
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(requerir_roles("administrador", "empleado")),
):
    return db.query(SolicitudSoporte).order_by(
        SolicitudSoporte.actualizada_en.desc()
    ).all()


@router.patch(
    "/solicitudes/{solicitud_id}/respuesta",
    response_model=SolicitudSoporteRespuesta,
)
def responder_solicitud(
    solicitud_id: int,
    datos: SolicitudSoporteRespuestaStaff,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(requerir_roles("administrador", "empleado")),
):
    ticket = db.query(SolicitudSoporte).filter(
        SolicitudSoporte.id == solicitud_id
    ).first()
    if ticket is None:
        raise HTTPException(status_code=404, detail="Solicitud de ayuda no encontrada")
    if ticket.estado == "cerrada":
        raise HTTPException(status_code=400, detail="La solicitud ya está cerrada")
    if datos.estado == "respondida" and not (datos.respuesta or "").strip():
        raise HTTPException(
            status_code=422,
            detail="Escribe una respuesta antes de enviarla",
        )
    if datos.respuesta is not None:
        ticket.respuesta = datos.respuesta.strip() or ticket.respuesta
    ticket.estado = datos.estado
    notificar_usuario(
        db,
        ticket.usuario_id,
        tipo="soporte_cerrado" if datos.estado == "cerrada" else "soporte_respondido",
        titulo=(
            "Tu solicitud de ayuda fue cerrada"
            if datos.estado == "cerrada"
            else "Tu solicitud de ayuda tiene una respuesta"
        ),
        mensaje=(
            f"Se cerró la solicitud «{ticket.asunto}»."
            if datos.estado == "cerrada"
            else f"Se respondió la solicitud «{ticket.asunto}»."
        ),
        severidad="success",
        referencia_tipo="soporte",
        referencia_id=ticket.id,
    )
    db.commit()
    db.refresh(ticket)
    return ticket
