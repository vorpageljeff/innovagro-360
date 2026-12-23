"""Single-use invitations for workspace membership."""
from alembic import op
import sqlalchemy as sa

revision = "20261222_0008"
down_revision = "20261009_0007"
branch_labels = depends_on = None


def upgrade():
    op.create_table(
        "invitations",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("organization_id", sa.Uuid(), sa.ForeignKey("organizations.id"), nullable=False, index=True),
        sa.Column("issuer_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("target_id", sa.Uuid(), sa.ForeignKey("users.id")),
        sa.Column("token_hash", sa.String(64), nullable=False, unique=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True)),
    )


def downgrade():
    op.drop_table("invitations")
