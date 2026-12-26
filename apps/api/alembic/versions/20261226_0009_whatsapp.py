"""Verified WhatsApp numbers and short-lived challenges."""
from alembic import op
import sqlalchemy as sa

revision = "20261226_0009"
down_revision = "20261222_0008"
branch_labels = depends_on = None


def upgrade():
    op.add_column("users", sa.Column("verified_phone", sa.String(15), unique=True))
    op.add_column("users", sa.Column("reset_at", sa.DateTime(timezone=True)))
    op.create_table("phone_challenges",
        sa.Column("subject", sa.String(48), primary_key=True),
        sa.Column("signature", sa.String(64), nullable=False),
        sa.Column("sent_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("window_start", sa.DateTime(timezone=True), nullable=False),
        sa.Column("sends", sa.Integer, nullable=False),
        sa.Column("attempts", sa.Integer, nullable=False))


def downgrade():
    op.drop_table("phone_challenges")
    op.drop_column("users", "reset_at")
    op.drop_column("users", "verified_phone")
