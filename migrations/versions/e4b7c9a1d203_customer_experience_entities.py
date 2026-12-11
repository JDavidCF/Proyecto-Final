"""Add customer profile, commerce and notification entities.

Revision ID: e4b7c9a1d203
Revises: d2e8a1b4c6f0
Create Date: 2026-12-03
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "e4b7c9a1d203"
down_revision: str | Sequence[str] | None = "d2e8a1b4c6f0"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("productos", sa.Column("descripcion", sa.Text(), nullable=True))
    op.add_column(
        "productos",
        sa.Column(
            "galeria_imagenes",
            sa.JSON(),
            server_default=sa.text("'[]'"),
            nullable=False,
        ),
    )
    op.add_column(
        "productos",
        sa.Column(
            "especificaciones",
            sa.JSON(),
            server_default=sa.text("'{}'"),
            nullable=False,
        ),
    )
    op.add_column("productos", sa.Column("presentacion", sa.String(length=120), nullable=True))
    op.add_column("productos", sa.Column("garantia", sa.String(length=200), nullable=True))

    op.add_column("usuarios", sa.Column("telefono", sa.String(length=30), nullable=True))
    op.add_column("usuarios", sa.Column("empresa", sa.String(length=150), nullable=True))
    op.add_column(
        "usuarios", sa.Column("identificacion_fiscal", sa.String(length=50), nullable=True)
    )
    op.add_column(
        "usuarios",
        sa.Column(
            "preferencia_idioma",
            sa.String(length=12),
            server_default="es-CO",
            nullable=False,
        ),
    )

    op.create_table(
        "direcciones_cliente",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "usuario_id", sa.Integer(), sa.ForeignKey("usuarios.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("alias", sa.String(length=60), nullable=False),
        sa.Column("direccion", sa.String(length=500), nullable=False),
        sa.Column("ciudad", sa.String(length=120), nullable=False),
        sa.Column("indicaciones", sa.Text(), nullable=True),
        sa.Column("predeterminada", sa.Boolean(), server_default=sa.false(), nullable=False),
    )
    op.create_index("ix_direcciones_cliente_usuario_id", "direcciones_cliente", ["usuario_id"])

    op.create_table(
        "favoritos",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "usuario_id", sa.Integer(), sa.ForeignKey("usuarios.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "producto_id", sa.Integer(), sa.ForeignKey("productos.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.UniqueConstraint("usuario_id", "producto_id", name="uq_favorito_usuario_producto"),
    )
    op.create_index("ix_favoritos_usuario_id", "favoritos", ["usuario_id"])
    op.create_index("ix_favoritos_producto_id", "favoritos", ["producto_id"])

    op.create_table(
        "notificaciones",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "usuario_id", sa.Integer(), sa.ForeignKey("usuarios.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("tipo", sa.String(length=40), nullable=False),
        sa.Column("titulo", sa.String(length=160), nullable=False),
        sa.Column("mensaje", sa.Text(), nullable=False),
        sa.Column("severidad", sa.String(length=16), server_default="info", nullable=False),
        sa.Column("referencia_tipo", sa.String(length=40), nullable=True),
        sa.Column("referencia_id", sa.Integer(), nullable=True),
        sa.Column(
            "creada_en", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column("leida_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("resuelta_en", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_notificaciones_usuario_id", "notificaciones", ["usuario_id"])
    op.create_index("ix_notificaciones_tipo", "notificaciones", ["tipo"])

    op.create_table(
        "eventos_pedido",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "pedido_id", sa.Integer(), sa.ForeignKey("pedidos.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "actor_id", sa.Integer(), sa.ForeignKey("usuarios.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("estado_anterior", sa.String(length=20), nullable=True),
        sa.Column("estado_nuevo", sa.String(length=20), nullable=False),
        sa.Column("nota", sa.Text(), nullable=True),
        sa.Column(
            "creada_en", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )
    op.create_index("ix_eventos_pedido_pedido_id", "eventos_pedido", ["pedido_id"])
    op.execute(
        """
        INSERT INTO eventos_pedido
            (pedido_id, actor_id, estado_anterior, estado_nuevo, nota, creada_en)
        SELECT id, NULL, NULL, estado, 'Estado inicial del pedido', fecha
        FROM pedidos
        """
    )

    op.create_table(
        "cotizaciones",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "usuario_id", sa.Integer(), sa.ForeignKey("usuarios.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("estado", sa.String(length=20), server_default="enviada", nullable=False),
        sa.Column("observaciones", sa.Text(), nullable=True),
        sa.Column("respuesta", sa.Text(), nullable=True),
        sa.Column("total_propuesto", sa.Numeric(10, 2), nullable=True),
        sa.Column("vence_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "creada_en", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column("respondida_en", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_cotizaciones_usuario_id", "cotizaciones", ["usuario_id"])

    op.create_table(
        "detalles_cotizacion",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "cotizacion_id",
            sa.Integer(),
            sa.ForeignKey("cotizaciones.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "producto_id", sa.Integer(), sa.ForeignKey("productos.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("nombre_producto", sa.String(length=100), nullable=False),
        sa.Column("cantidad", sa.Integer(), nullable=False),
        sa.Column("precio_unitario_propuesto", sa.Numeric(10, 2), nullable=True),
    )
    op.create_index(
        "ix_detalles_cotizacion_cotizacion_id", "detalles_cotizacion", ["cotizacion_id"]
    )

    op.create_table(
        "solicitudes_soporte",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "usuario_id", sa.Integer(), sa.ForeignKey("usuarios.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("asunto", sa.String(length=160), nullable=False),
        sa.Column("mensaje", sa.Text(), nullable=False),
        sa.Column("respuesta", sa.Text(), nullable=True),
        sa.Column("estado", sa.String(length=20), server_default="abierta", nullable=False),
        sa.Column(
            "creada_en", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "actualizada_en", sa.DateTime(timezone=True), server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index("ix_solicitudes_soporte_usuario_id", "solicitudes_soporte", ["usuario_id"])


def downgrade() -> None:
    op.drop_index("ix_solicitudes_soporte_usuario_id", table_name="solicitudes_soporte")
    op.drop_table("solicitudes_soporte")
    op.drop_index("ix_detalles_cotizacion_cotizacion_id", table_name="detalles_cotizacion")
    op.drop_table("detalles_cotizacion")
    op.drop_index("ix_cotizaciones_usuario_id", table_name="cotizaciones")
    op.drop_table("cotizaciones")
    op.drop_index("ix_eventos_pedido_pedido_id", table_name="eventos_pedido")
    op.drop_table("eventos_pedido")
    op.drop_index("ix_notificaciones_tipo", table_name="notificaciones")
    op.drop_index("ix_notificaciones_usuario_id", table_name="notificaciones")
    op.drop_table("notificaciones")
    op.drop_index("ix_favoritos_producto_id", table_name="favoritos")
    op.drop_index("ix_favoritos_usuario_id", table_name="favoritos")
    op.drop_table("favoritos")
    op.drop_index("ix_direcciones_cliente_usuario_id", table_name="direcciones_cliente")
    op.drop_table("direcciones_cliente")

    op.drop_column("usuarios", "preferencia_idioma")
    op.drop_column("usuarios", "identificacion_fiscal")
    op.drop_column("usuarios", "empresa")
    op.drop_column("usuarios", "telefono")

    op.drop_column("productos", "garantia")
    op.drop_column("productos", "presentacion")
    op.drop_column("productos", "especificaciones")
    op.drop_column("productos", "galeria_imagenes")
    op.drop_column("productos", "descripcion")
