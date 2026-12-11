from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.core.dependencies import requerir_roles
from app.database.connection import get_db
from app.models.direccion_cliente import DireccionCliente
from app.models.favorito import Favorito
from app.models.producto import Producto
from app.models.usuario import Usuario
from app.schemas.experiencia_cliente import (
    DireccionClienteCrear,
    DireccionClienteRespuesta,
)
from app.schemas.producto import ProductoRespuesta

router = APIRouter(prefix="/clientes", tags=["Experiencia del cliente"])


@router.get("/direcciones", response_model=list[DireccionClienteRespuesta])
def listar_direcciones(
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(requerir_roles("cliente")),
):
    return (
        db.query(DireccionCliente)
        .filter(DireccionCliente.usuario_id == usuario.id)
        .order_by(DireccionCliente.predeterminada.desc(), DireccionCliente.id.desc())
        .all()
    )


@router.post(
    "/direcciones",
    response_model=DireccionClienteRespuesta,
    status_code=status.HTTP_201_CREATED,
)
def crear_direccion(
    datos: DireccionClienteCrear,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(requerir_roles("cliente")),
):
    direccion = DireccionCliente(
        usuario_id=usuario.id,
        **datos.model_dump(),
    )
    if direccion.predeterminada:
        db.query(DireccionCliente).filter(
            DireccionCliente.usuario_id == usuario.id
        ).update({"predeterminada": False})
    elif db.query(DireccionCliente).filter(
        DireccionCliente.usuario_id == usuario.id
    ).count() == 0:
        direccion.predeterminada = True
    direccion.direccion = " ".join(direccion.direccion.split())
    db.add(direccion)
    db.commit()
    db.refresh(direccion)
    return direccion


@router.put("/direcciones/{direccion_id}", response_model=DireccionClienteRespuesta)
def actualizar_direccion(
    direccion_id: int,
    datos: DireccionClienteCrear,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(requerir_roles("cliente")),
):
    direccion = db.query(DireccionCliente).filter(
        DireccionCliente.id == direccion_id,
        DireccionCliente.usuario_id == usuario.id,
    ).first()
    if direccion is None:
        raise HTTPException(status_code=404, detail="Dirección no encontrada")

    for field, value in datos.model_dump().items():
        setattr(direccion, field, value)
    direccion.direccion = " ".join(direccion.direccion.split())
    if direccion.predeterminada:
        db.query(DireccionCliente).filter(
            DireccionCliente.usuario_id == usuario.id,
            DireccionCliente.id != direccion_id,
        ).update({"predeterminada": False})
    db.commit()
    db.refresh(direccion)
    return direccion


@router.delete("/direcciones/{direccion_id}", status_code=status.HTTP_204_NO_CONTENT)
def eliminar_direccion(
    direccion_id: int,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(requerir_roles("cliente")),
):
    direccion = db.query(DireccionCliente).filter(
        DireccionCliente.id == direccion_id,
        DireccionCliente.usuario_id == usuario.id,
    ).first()
    if direccion is None:
        raise HTTPException(status_code=404, detail="Dirección no encontrada")
    was_default = direccion.predeterminada
    db.delete(direccion)
    db.flush()
    if was_default:
        replacement = db.query(DireccionCliente).filter(
            DireccionCliente.usuario_id == usuario.id
        ).order_by(DireccionCliente.id.desc()).first()
        if replacement is not None:
            replacement.predeterminada = True
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/favoritos", response_model=list[ProductoRespuesta])
def listar_favoritos(
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(requerir_roles("cliente")),
):
    return (
        db.query(Producto)
        .join(Favorito, Favorito.producto_id == Producto.id)
        .filter(Favorito.usuario_id == usuario.id)
        .order_by(Favorito.id.desc())
        .all()
    )


@router.put("/favoritos/{producto_id}", status_code=status.HTTP_204_NO_CONTENT)
def agregar_favorito(
    producto_id: int,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(requerir_roles("cliente")),
):
    producto = db.query(Producto).filter(Producto.id == producto_id).first()
    if producto is None:
        raise HTTPException(status_code=404, detail="Producto no encontrado")
    existing = db.query(Favorito).filter(
        Favorito.usuario_id == usuario.id,
        Favorito.producto_id == producto_id,
    ).first()
    if existing is None:
        db.add(Favorito(usuario_id=usuario.id, producto_id=producto_id))
        db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/favoritos/{producto_id}", status_code=status.HTTP_204_NO_CONTENT)
def eliminar_favorito(
    producto_id: int,
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(requerir_roles("cliente")),
):
    favorite = db.query(Favorito).filter(
        Favorito.usuario_id == usuario.id,
        Favorito.producto_id == producto_id,
    ).first()
    if favorite is not None:
        db.delete(favorite)
        db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
