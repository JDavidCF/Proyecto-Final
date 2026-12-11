from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.dependencies import obtener_usuario_actual
from app.database.connection import get_db
from app.models.notificacion import Notificacion
from app.models.producto import Producto
from app.models.usuario import Usuario
from app.schemas.experiencia_cliente import NotificacionRespuesta

router = APIRouter(prefix="/notificaciones", tags=["Notificaciones"])
UMBRAL_STOCK_BAJO = 5


def sincronizar_alertas_internas(db: Session) -> None:
    staff = db.query(Usuario).filter(
        Usuario.activo.is_(True),
        Usuario.rol.in_(("administrador", "empleado")),
    ).all()
    productos = db.query(Producto).all()
    inventario_bajo = {
        producto.id: producto
        for producto in productos
        if producto.disponible and producto.stock <= UMBRAL_STOCK_BAJO
    }

    for usuario in staff:
        abiertas = db.query(Notificacion).filter(
            Notificacion.usuario_id == usuario.id,
            Notificacion.tipo == "stock_bajo",
            Notificacion.resuelta_en.is_(None),
        ).all()
        abiertas_por_producto = {item.referencia_id: item for item in abiertas}

        for producto_id, producto in inventario_bajo.items():
            if producto_id not in abiertas_por_producto:
                es_agotado = producto.stock == 0
                db.add(
                    Notificacion(
                        usuario_id=usuario.id,
                        tipo="stock_bajo",
                        titulo="Producto agotado" if es_agotado else "Stock bajo",
                        mensaje=(
                            f"{producto.nombre} no tiene unidades disponibles."
                            if es_agotado
                            else f"{producto.nombre} tiene {producto.stock} unidades."
                        ),
                        severidad="critical" if es_agotado else "warning",
                        referencia_tipo="producto",
                        referencia_id=producto.id,
                    )
                )

        for producto_id, notification in abiertas_por_producto.items():
            if producto_id not in inventario_bajo:
                notification.resuelta_en = datetime.now(timezone.utc)


@router.get("/", response_model=list[NotificacionRespuesta])
def listar_notificaciones(
    no_leidas: bool = False,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(obtener_usuario_actual),
):
    if usuario.rol in ("administrador", "empleado"):
        sincronizar_alertas_internas(db)
        db.commit()
    consulta = db.query(Notificacion).filter(Notificacion.usuario_id == usuario.id)
    if no_leidas:
        consulta = consulta.filter(
            Notificacion.leida_en.is_(None),
            Notificacion.resuelta_en.is_(None),
        )
    return consulta.order_by(Notificacion.creada_en.desc()).limit(100).all()


@router.patch("/marcar-todas-leidas")
def marcar_todas_leidas(
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(obtener_usuario_actual),
):
    db.query(Notificacion).filter(
        Notificacion.usuario_id == usuario.id,
        Notificacion.leida_en.is_(None),
    ).update({"leida_en": datetime.now(timezone.utc)}, synchronize_session=False)
    db.commit()
    return {"actualizadas": True}


@router.patch("/{notificacion_id}/leida", response_model=NotificacionRespuesta)
def marcar_leida(
    notificacion_id: int,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(obtener_usuario_actual),
):
    notification = db.query(Notificacion).filter(
        Notificacion.id == notificacion_id,
        Notificacion.usuario_id == usuario.id,
    ).first()
    if notification is None:
        raise HTTPException(status_code=404, detail="Notificación no encontrada")
    if notification.leida_en is None:
        notification.leida_en = datetime.now(timezone.utc)
        db.commit()
        db.refresh(notification)
    return notification
