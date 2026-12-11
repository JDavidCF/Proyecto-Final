from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.dependencies import obtener_usuario_actual, requerir_roles
from app.core.notifications import notificar_usuario
from app.database.connection import get_db
from app.models.cotizacion import DetalleCotizacion
from app.models.favorito import Favorito
from app.models.notificacion import Notificacion
from app.models.producto import Producto
from app.models.usuario import Usuario
from app.schemas.producto import (
    ProductoClienteRespuesta,
    ProductoCrear,
    ProductoRespuesta,
)

router = APIRouter(
    prefix="/productos",
    tags=["Productos"]
)


@router.get("/")
def mostrar_productos(
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(obtener_usuario_actual),
):
    productos = db.query(Producto).all()
    schema = ProductoClienteRespuesta if usuario.rol == "cliente" else ProductoRespuesta
    return [schema.model_validate(producto) for producto in productos]




@router.post("/", response_model=ProductoRespuesta, status_code=201)
def crear_producto(
    datos: ProductoCrear,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(
        requerir_roles("administrador", "empleado")
    )
):
    existente = db.query(Producto).filter(
        Producto.codigo == datos.codigo
    ).first()

    if existente:
        raise HTTPException(
            status_code=400,
            detail="Ya existe un producto con ese codigo"
        )

    nuevo_producto = Producto(**datos.model_dump())

    db.add(nuevo_producto)
    db.commit()
    db.refresh(nuevo_producto)

    return nuevo_producto




@router.get("/buscar")
def buscar_productos(
    nombre: str | None = None,
    categoria: str | None = None,
    disponible: bool | None = None,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(obtener_usuario_actual),
):
    consulta = db.query(Producto)

    if nombre:
        consulta = consulta.filter(
            Producto.nombre.ilike(f"%{nombre}%")
        )

    if categoria:
        consulta = consulta.filter(
            Producto.categoria.ilike(f"%{categoria}%")
        )

    if disponible is not None:
        consulta = consulta.filter(
            Producto.disponible == disponible
        )

    schema = ProductoClienteRespuesta if usuario.rol == "cliente" else ProductoRespuesta
    return [schema.model_validate(producto) for producto in consulta.all()]




@router.get("/{producto_id}")
def consultar_producto(
    producto_id: int,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(obtener_usuario_actual),
):
    producto = db.query(Producto).filter(
        Producto.id == producto_id
    ).first()

    if producto is None:
        raise HTTPException(
            status_code=404,
            detail="Producto no encontrado"
        )

    schema = ProductoClienteRespuesta if usuario.rol == "cliente" else ProductoRespuesta
    return schema.model_validate(producto)



@router.put("/{producto_id}", response_model=ProductoRespuesta)
def actualizar_producto(
    producto_id: int,
    datos: ProductoCrear,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(
        requerir_roles("administrador", "empleado")
    )
):
    producto = db.query(Producto).filter(
        Producto.id == producto_id
    ).first()

    if producto is None:
        raise HTTPException(
            status_code=404,
            detail="Producto no encontrado"
        )

    existente = db.query(Producto).filter(
        Producto.codigo == datos.codigo,
        Producto.id != producto_id
    ).first()

    if existente:
        raise HTTPException(
            status_code=400,
            detail="Ya existe otro producto con ese codigo"
        )

    estaba_disponible = producto.disponible and producto.stock > 0
    for campo, valor in datos.model_dump(exclude_unset=True).items():
        setattr(producto, campo, valor)

    esta_disponible = producto.disponible and producto.stock > 0
    if esta_disponible and not estaba_disponible:
        favoritos = db.query(Favorito).filter(
            Favorito.producto_id == producto.id
        ).all()
        for favorito in favoritos:
            notificar_usuario(
                db,
                favorito.usuario_id,
                tipo="favorito_disponible",
                titulo="Un producto de tus favoritos volvió",
                mensaje=f"{producto.nombre} vuelve a estar disponible.",
                severidad="success",
                referencia_tipo="producto",
                referencia_id=producto.id,
            )

    stock_bajo = producto.disponible and producto.stock <= 5
    alertas_stock = db.query(Notificacion).filter(
        Notificacion.tipo == "stock_bajo",
        Notificacion.referencia_tipo == "producto",
        Notificacion.referencia_id == producto.id,
        Notificacion.resuelta_en.is_(None),
    ).all()
    if not stock_bajo:
        from datetime import datetime, timezone

        for alerta in alertas_stock:
            alerta.resuelta_en = datetime.now(timezone.utc)

    db.commit()
    db.refresh(producto)

    return producto


@router.delete("/{producto_id}")
def eliminar_producto(
    producto_id: int,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(
        requerir_roles("administrador", "empleado")
    )
):
    producto = db.query(Producto).filter(
        Producto.id == producto_id
    ).first()

    if producto is None:
        raise HTTPException(
            status_code=404,
            detail="Producto no encontrado"
        )

    if db.query(DetalleCotizacion).filter(
        DetalleCotizacion.producto_id == producto_id
    ).first() is not None:
        raise HTTPException(
            status_code=409,
            detail="No puedes eliminar un producto incluido en cotizaciones históricas",
        )

    db.delete(producto)
    db.commit()

    return {
        "mensaje": "Producto eliminado correctamente",
        "producto_id": producto_id
    }
