"""Add a curated featured flag to products.

Revision ID: f3c8d1a2e907
Revises: e4b7c9a1d203
Create Date: 2026-12-04
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "f3c8d1a2e907"
down_revision: str | Sequence[str] | None = "e4b7c9a1d203"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "productos",
        sa.Column(
            "destacado",
            sa.Boolean(),
            server_default=sa.false(),
            nullable=False,
        ),
    )


def downgrade() -> None:
    op.drop_column("productos", "destacado")
