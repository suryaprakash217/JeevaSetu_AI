"""
Alembic migration — medicine stock management tables
=====================================================
Adds:
  - medicines           (catalogue)
  - stock_transactions  (ledger)
  - stock_alerts        (alerts)
  - inventory columns   (daily_consumption, days_remaining, predicted_runout_date)

Run:
  alembic upgrade head
"""
from alembic import op
import sqlalchemy as sa

revision = "0002_stock_management"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ── medicines ──────────────────────────────────────────────────────────────
    op.create_table(
        "medicines",
        sa.Column("id", sa.String, primary_key=True),
        sa.Column("name", sa.String, nullable=False, unique=True),
        sa.Column("name_gu", sa.String, nullable=True),
        sa.Column("generic_name", sa.String, nullable=True),
        sa.Column("category", sa.String, nullable=True),
        sa.Column("unit", sa.String, server_default="tablets"),
        sa.Column("standard_daily_consumption", sa.Float, server_default="5.0"),
        sa.Column("reorder_threshold_default", sa.Integer, server_default="100"),
        sa.Column("is_essential", sa.Boolean, server_default="true"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index("ix_medicines_name", "medicines", ["name"])

    # ── new inventory columns ──────────────────────────────────────────────────
    op.add_column("inventory",
        sa.Column("daily_consumption", sa.Float, server_default="5.0"))
    op.add_column("inventory",
        sa.Column("days_remaining", sa.Integer, nullable=True))
    op.add_column("inventory",
        sa.Column("predicted_runout_date", sa.DateTime(timezone=True), nullable=True))

    # ── stock_transactions ─────────────────────────────────────────────────────
    op.create_table(
        "stock_transactions",
        sa.Column("id", sa.String, primary_key=True),
        sa.Column("inventory_id", sa.String,
                  sa.ForeignKey("inventory.id"), nullable=False),
        sa.Column("phc_id", sa.String, nullable=False),
        sa.Column("medicine_name", sa.String, nullable=False),
        sa.Column("transaction_type", sa.String, nullable=False),
        sa.Column("quantity_delta", sa.Integer, nullable=False),
        sa.Column("quantity_after", sa.Integer, nullable=False),
        sa.Column("reference_id", sa.String, nullable=True),
        sa.Column("notes", sa.String, nullable=True),
        sa.Column("recorded_by_id", sa.String, nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True),
                  server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_st_phc_medicine", "stock_transactions", ["phc_id", "medicine_name"])
    op.create_index("ix_st_created", "stock_transactions", ["created_at"])

    # ── stock_alerts ───────────────────────────────────────────────────────────
    op.create_table(
        "stock_alerts",
        sa.Column("id", sa.String, primary_key=True),
        sa.Column("inventory_id", sa.String,
                  sa.ForeignKey("inventory.id"), nullable=False),
        sa.Column("phc_id", sa.String, nullable=False),
        sa.Column("medicine_name", sa.String, nullable=False),
        sa.Column("alert_type", sa.String, nullable=False),
        sa.Column("severity", sa.String, nullable=False),
        sa.Column("message", sa.Text, nullable=False),
        sa.Column("days_until_event", sa.Integer, nullable=True),
        sa.Column("suggested_action", sa.Text, nullable=True),
        sa.Column("is_active", sa.Boolean, server_default="true"),
        sa.Column("acknowledged_by_id", sa.String, nullable=True),
        sa.Column("acknowledged_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True),
                  server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_sa_phc_active", "stock_alerts", ["phc_id", "is_active"])
    op.create_index("ix_stock_alerts_phc_id", "stock_alerts", ["phc_id"])


def downgrade() -> None:
    op.drop_table("stock_alerts")
    op.drop_table("stock_transactions")
    op.drop_column("inventory", "predicted_runout_date")
    op.drop_column("inventory", "days_remaining")
    op.drop_column("inventory", "daily_consumption")
    op.drop_table("medicines")
