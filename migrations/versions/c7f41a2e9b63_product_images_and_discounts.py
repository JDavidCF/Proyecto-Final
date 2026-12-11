"""Add product images and discounts.

Revision ID: c7f41a2e9b63
Revises: bdab4d163389
Create Date: 2026-11-30
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "c7f41a2e9b63"
down_revision: str | Sequence[str] | None = "bdab4d163389"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "productos",
        sa.Column("imagen_url", sa.String(length=500), nullable=True)
    )
    op.add_column(
        "productos",
        sa.Column(
            "descuento_porcentaje",
            sa.Numeric(precision=5, scale=2),
            server_default=sa.text("0"),
            nullable=False
        )
    )


def downgrade() -> None:
    op.drop_column("productos", "descuento_porcentaje")
    op.drop_column("productos", "imagen_url")
