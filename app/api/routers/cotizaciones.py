from datetime import datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, selectinload

from app.core.dependencies import obtener_usuario_actual, requerir_roles
from app.core.notifications import notificar_roles, notificar_usuario
from app.database.connection import get_db
from app.models.cotizacion import Cotizacion, DetalleCotizacion
from app.models.producto import Producto
from app.models.usuario import Usuario
from app.schemas.experiencia_cliente import (
    CotizacionCrear,
    CotizacionEstadoActualizar,
    CotizacionRespuesta,
    CotizacionRespuestaComercial,
)

router = APIRouter(prefix="/cotizaciones", tags=["Cotizaciones"])


def _consulta_con_detalles(db: Session):
    return db.query(Cotizacion).options(selectinload(Cotizacion.detalles))


def _obtener_autorizada(
    db: Session, cotizacion_id: int, usuario: Usuario
) -> Cotizacion:
    cotizacion = _consulta_con_detalles(db).filter(Cotizacion.id == cotizacion_id).first()
    if cotizacion is None:
        raise HTTPException(status_code=404, detail="Cotización no encontrada")
    if usuario.rol == "cliente" and cotizacion.usuario_id != usuario.id:
        raise HTTPException(status_code=403, detail="No puedes consultar otras cotizaciones")
    if usuario.rol not in ("cliente", "empleado", "administrador"):
        raise HTTPException(status_code=403, detail="No tienes permiso para consultar cotizaciones")
    return cotizacion


@router.post(
    "/",
    response_model=CotizacionRespuesta,
    status_code=status.HTTP_201_CREATED,
)
def crear_cotizacion(
    datos: CotizacionCrear,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(requerir_roles("cliente")),
):
    productos: dict[int, tuple[Producto, int]] = {}
    for linea in datos.detalles:
        producto = db.query(Producto).filter(Producto.id == linea.producto_id).first()
        if producto is None or not producto.disponible:
            raise HTTPException(
                status_code=404,
                detail=f"El producto {linea.producto_id} no está disponible para cotización",
            )
        current = productos.get(producto.id)
        cantidad_total = linea.cantidad + (current[1] if current else 0)
        if cantidad_total > 10000:
            raise HTTPException(
                status_code=422,
                detail=f"La cantidad solicitada para {producto.nombre} no puede superar 10000",
            )
        productos[producto.id] = (producto, cantidad_total)

    cotizacion = Cotizacion(
        usuario_id=usuario.id,
        observaciones=datos.observaciones.strip() if datos.observaciones else None,
    )
    db.add(cotizacion)
    db.flush()
    for producto, cantidad in productos.values():
        db.add(
            DetalleCotizacion(
                cotizacion_id=cotizacion.id,
                producto_id=producto.id,
                nombre_producto=producto.nombre,
                cantidad=cantidad,
            )
        )
    notificar_roles(
        db,
        ("administrador", "empleado"),
        tipo="cotizacion_nueva",
        titulo="Nueva solicitud de cotización",
        mensaje=f"{usuario.nombre} envió la cotización COT-{cotizacion.id:05d}.",
        referencia_tipo="cotizacion",
        referencia_id=cotizacion.id,
    )
    db.commit()
    return _consulta_con_detalles(db).filter(Cotizacion.id == cotizacion.id).first()


@router.get("/mis-cotizaciones", response_model=list[CotizacionRespuesta])
def mis_cotizaciones(
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(requerir_roles("cliente")),
):
    return (
        _consulta_con_detalles(db)
        .filter(Cotizacion.usuario_id == usuario.id)
        .order_by(Cotizacion.creada_en.desc())
        .all()
    )


@router.get("/", response_model=list[CotizacionRespuesta])
def listar_cotizaciones(
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(requerir_roles("administrador", "empleado")),
):
    return _consulta_con_detalles(db).order_by(Cotizacion.creada_en.desc()).all()


@router.get("/{cotizacion_id}", response_model=CotizacionRespuesta)
def obtener_cotizacion(
    cotizacion_id: int,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(obtener_usuario_actual),
):
    return _obtener_autorizada(db, cotizacion_id, usuario)


@router.post("/{cotizacion_id}/revisar", response_model=CotizacionRespuesta)
def marcar_en_revision(
    cotizacion_id: int,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(requerir_roles("administrador", "empleado")),
):
    cotizacion = _obtener_autorizada(db, cotizacion_id, usuario)
    if cotizacion.estado != "enviada":
        raise HTTPException(status_code=400, detail="La cotización ya está siendo procesada")
    cotizacion.estado = "en_revision"
    db.commit()
    return _obtener_autorizada(db, cotizacion_id, usuario)


@router.post("/{cotizacion_id}/respuesta", response_model=CotizacionRespuesta)
def responder_cotizacion(
    cotizacion_id: int,
    datos: CotizacionRespuestaComercial,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(requerir_roles("administrador", "empleado")),
):
    cotizacion = _obtener_autorizada(db, cotizacion_id, usuario)
    if cotizacion.estado not in ("enviada", "en_revision"):
        raise HTTPException(status_code=400, detail="Esta cotización ya fue respondida")
    if datos.vence_en <= datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="La vigencia debe ser una fecha futura")

    prices = {line.id: line.precio_unitario_propuesto for line in datos.detalles}
    if set(prices) != {line.id for line in cotizacion.detalles}:
        raise HTTPException(
            status_code=400,
            detail="Debes proponer un precio para cada producto solicitado",
        )
    total = Decimal("0.00")
    for line in cotizacion.detalles:
        line.precio_unitario_propuesto = prices[line.id]
        total += prices[line.id] * line.cantidad

    cotizacion.estado = "respondida"
    cotizacion.respuesta = datos.respuesta.strip()
    cotizacion.vence_en = datos.vence_en
    cotizacion.respondida_en = datetime.now(timezone.utc)
    cotizacion.total_propuesto = total
    notificar_usuario(
        db,
        cotizacion.usuario_id,
        tipo="cotizacion_respondida",
        titulo="Tu cotización tiene una respuesta",
        mensaje=f"La cotización COT-{cotizacion.id:05d} ya puede consultarse.",
        severidad="success",
        referencia_tipo="cotizacion",
        referencia_id=cotizacion.id,
    )
    db.commit()
    return _obtener_autorizada(db, cotizacion_id, usuario)


@router.patch("/{cotizacion_id}/estado", response_model=CotizacionRespuesta)
def actualizar_estado_cotizacion(
    cotizacion_id: int,
    datos: CotizacionEstadoActualizar,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(requerir_roles("cliente")),
):
    cotizacion = _obtener_autorizada(db, cotizacion_id, usuario)
    if cotizacion.estado != "respondida":
        raise HTTPException(status_code=400, detail="Solo puedes responder cotizaciones propuestas")
    if cotizacion.vence_en is not None and cotizacion.vence_en <= datetime.now(timezone.utc):
        cotizacion.estado = "vencida"
        db.commit()
        raise HTTPException(status_code=400, detail="La vigencia de esta cotización terminó")
    cotizacion.estado = datos.estado
    notificar_roles(
        db,
        ("administrador", "empleado"),
        tipo="cotizacion_decidida",
        titulo="El cliente respondió una cotización",
        mensaje=f"La cotización COT-{cotizacion.id:05d} fue {datos.estado}.",
        referencia_tipo="cotizacion",
        referencia_id=cotizacion.id,
    )
    db.commit()
    return _obtener_autorizada(db, cotizacion_id, usuario)
