"""Add order delivery address.

Revision ID: d2e8a1b4c6f0
Revises: c7f41a2e9b63
Create Date: 2026-12-01
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "d2e8a1b4c6f0"
down_revision: str | Sequence[str] | None = "c7f41a2e9b63"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "pedidos",
        sa.Column("direccion_entrega", sa.String(length=500), nullable=True)
    )


def downgrade() -> None:
    op.drop_column("pedidos", "direccion_entrega")
