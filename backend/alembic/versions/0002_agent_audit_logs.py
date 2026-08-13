"""Agent audit log table.

Revision ID: 0002_agent_audit_logs
Revises: 0001_initial_schema
Create Date: 2025-01-01 00:00:01

Adds:
  agent_audit_logs — immutable audit trail for every agent action.

Schema matches AuditEntry dataclass in app/agents/contracts.py.

Every agent action in the orchestration pipeline writes one row:
  - Never contains raw audio or full PII
  - input_summary and output_summary are truncated to ≤500 chars
  - reason explains WHY the action was taken (explainability requirement)
  - human_review_required is true for all non-GREEN severity outputs
"""
from alembic import op
import sqlalchemy as sa

revision = "0002_agent_audit_logs"
down_revision = "0001_initial_schema"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "agent_audit_logs",
        sa.Column("id", sa.String(), primary_key=True),
        # patient_id is nullable — anonymous triage is permitted
        sa.Column("patient_id", sa.String(), nullable=True, index=True),
        # session_id groups all agent steps belonging to one orchestration run
        sa.Column("session_id", sa.String(), nullable=True, index=True),
        # which agent wrote this row (e.g. "severity_agent")
        sa.Column("agent", sa.String(), nullable=False, index=True),
        # what action was taken (e.g. "severity_classified")
        sa.Column("action", sa.String(), nullable=False),
        # ≤500 chars — NEVER contains raw audio bytes or full PII
        sa.Column("input_summary", sa.Text(), nullable=False),
        # ≤500 chars — truncated result description
        sa.Column("output_summary", sa.Text(), nullable=False),
        # human-readable explanation of WHY this action was taken
        sa.Column("reason", sa.Text(), nullable=False),
        # 0.0–1.0 confidence at time of action
        sa.Column("confidence", sa.Float(), nullable=False, server_default="0.0"),
        # true for all yellow/orange/red outcomes — non-negotiable
        sa.Column("human_review_required", sa.Boolean(), nullable=False,
                  server_default="false"),
        # risk level at the time this action was taken (nullable for non-triage agents)
        sa.Column("risk_level", sa.String(), nullable=True),
        # additional structured metadata (provider name, routing decision, etc.)
        sa.Column("extra", sa.JSON(), nullable=True),
        # UTC timestamp — immutable once written
        sa.Column("timestamp", sa.DateTime(timezone=True),
                  server_default=sa.func.now(), nullable=False),
    )

    # Compound index for the most common audit query patterns
    op.create_index(
        "ix_agent_audit_logs_session_agent",
        "agent_audit_logs",
        ["session_id", "agent"],
    )
    op.create_index(
        "ix_agent_audit_logs_patient_timestamp",
        "agent_audit_logs",
        ["patient_id", "timestamp"],
    )


def downgrade() -> None:
    op.drop_index("ix_agent_audit_logs_patient_timestamp", "agent_audit_logs")
    op.drop_index("ix_agent_audit_logs_session_agent", "agent_audit_logs")
    op.drop_table("agent_audit_logs")
