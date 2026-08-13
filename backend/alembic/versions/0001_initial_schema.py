"""Initial schema — all core tables.

Revision ID: 0001_initial_schema
Revises: (none — first migration)
Create Date: 2025-01-01 00:00:00

Creates:
  users
  asha_worker_profiles
  phc_staff_profiles
  phcs
  patients
  triage_sessions
  consultations
  prescriptions
  inventory
  followup_reminders
  audit_logs
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0001_initial_schema"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ── Enum types ─────────────────────────────────────────────────────────────
    userrole = postgresql.ENUM(
        "patient", "asha_worker", "phc_staff", "administrator",
        name="userrole", create_type=True,
    )
    userrole.create(op.get_bind(), checkfirst=True)

    severitylevel = postgresql.ENUM(
        "green", "yellow", "orange", "red",
        name="severitylevel", create_type=True,
    )
    severitylevel.create(op.get_bind(), checkfirst=True)

    consultationstatus = postgresql.ENUM(
        "scheduled", "in_progress", "completed", "cancelled",
        name="consultationstatus", create_type=True,
    )
    consultationstatus.create(op.get_bind(), checkfirst=True)

    inventorystatus = postgresql.ENUM(
        "adequate", "low", "critical", "out_of_stock",
        name="inventorystatus", create_type=True,
    )
    inventorystatus.create(op.get_bind(), checkfirst=True)

    followupstatus = postgresql.ENUM(
        "pending", "sent", "acknowledged", "failed",
        name="followupstatus", create_type=True,
    )
    followupstatus.create(op.get_bind(), checkfirst=True)

    # ── users ──────────────────────────────────────────────────────────────────
    op.create_table(
        "users",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("email", sa.String(), nullable=False, unique=True, index=True),
        sa.Column("hashed_password", sa.String(), nullable=False),
        sa.Column("full_name", sa.String(), nullable=False),
        sa.Column("phone", sa.String(), nullable=True),
        sa.Column("role", sa.Enum("patient", "asha_worker", "phc_staff", "administrator",
                                   name="userrole", create_type=False), nullable=False),
        sa.Column("language_pref", sa.String(), server_default="gu"),
        sa.Column("is_active", sa.Boolean(), server_default="true"),
        sa.Column("is_verified", sa.Boolean(), server_default="false"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ── phcs ──────────────────────────────────────────────────────────────────
    op.create_table(
        "phcs",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("district", sa.String(), nullable=False),
        sa.Column("state", sa.String(), server_default="Gujarat"),
        sa.Column("phone", sa.String(), nullable=True),
        sa.Column("latitude", sa.Float(), nullable=True),
        sa.Column("longitude", sa.Float(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ── asha_worker_profiles ──────────────────────────────────────────────────
    op.create_table(
        "asha_worker_profiles",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("user_id", sa.String(), sa.ForeignKey("users.id", ondelete="CASCADE"),
                  unique=True, nullable=False),
        sa.Column("phc_id", sa.String(), sa.ForeignKey("phcs.id"), nullable=True),
        sa.Column("village", sa.String(), nullable=False),
        sa.Column("district", sa.String(), nullable=True),
        sa.Column("is_verified", sa.Boolean(), server_default="false"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ── phc_staff_profiles ────────────────────────────────────────────────────
    op.create_table(
        "phc_staff_profiles",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("user_id", sa.String(), sa.ForeignKey("users.id", ondelete="CASCADE"),
                  unique=True, nullable=False),
        sa.Column("phc_id", sa.String(), sa.ForeignKey("phcs.id"), nullable=True),
        sa.Column("designation", sa.String(), nullable=True),
        sa.Column("license_number", sa.String(), nullable=True),
        sa.Column("is_available", sa.Boolean(), server_default="true"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ── patients ──────────────────────────────────────────────────────────────
    op.create_table(
        "patients",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("name_gu", sa.String(), nullable=True),
        sa.Column("dob", sa.DateTime(timezone=True), nullable=True),
        sa.Column("gender", sa.String(), nullable=True),
        sa.Column("phone", sa.String(), nullable=True),
        sa.Column("village", sa.String(), nullable=False),
        sa.Column("district", sa.String(), nullable=True),
        sa.Column("asha_worker_id", sa.String(),
                  sa.ForeignKey("asha_worker_profiles.id"), nullable=True),
        sa.Column("language_pref", sa.String(), server_default="gu"),
        sa.Column("chronic_conditions", sa.JSON(), server_default="[]"),
        sa.Column("is_active", sa.Boolean(), server_default="true"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ── triage_sessions ───────────────────────────────────────────────────────
    op.create_table(
        "triage_sessions",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("patient_id", sa.String(), sa.ForeignKey("patients.id"), nullable=True),
        sa.Column("created_by_id", sa.String(), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("symptoms_raw", sa.Text(), nullable=False),
        sa.Column("symptoms_structured", sa.JSON(), nullable=True),
        sa.Column("severity", sa.Enum("green", "yellow", "orange", "red",
                                      name="severitylevel", create_type=False), nullable=False),
        sa.Column("rationale", sa.Text(), nullable=False),
        sa.Column("recommendations", sa.JSON(), server_default="[]"),
        sa.Column("disclaimer", sa.Text(), nullable=False),
        sa.Column("escalation_required", sa.Boolean(), server_default="false"),
        sa.Column("audio_url", sa.String(), nullable=True),
        sa.Column("language_used", sa.String(), server_default="gu"),
        sa.Column("agent_trace", sa.JSON(), nullable=True),
        sa.Column("ai_provider", sa.String(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ── consultations ─────────────────────────────────────────────────────────
    op.create_table(
        "consultations",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("triage_session_id", sa.String(),
                  sa.ForeignKey("triage_sessions.id"), nullable=True),
        sa.Column("patient_id", sa.String(), sa.ForeignKey("patients.id"), nullable=False),
        sa.Column("doctor_id", sa.String(),
                  sa.ForeignKey("phc_staff_profiles.id"), nullable=True),
        sa.Column("scheduled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("status", sa.Enum("scheduled", "in_progress", "completed", "cancelled",
                                    name="consultationstatus", create_type=False),
                  server_default="scheduled"),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ── prescriptions ─────────────────────────────────────────────────────────
    op.create_table(
        "prescriptions",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("consultation_id", sa.String(),
                  sa.ForeignKey("consultations.id"), unique=True, nullable=False),
        sa.Column("medicines", sa.JSON(), server_default="[]"),
        sa.Column("instructions_gu", sa.Text(), nullable=True),
        sa.Column("instructions_en", sa.Text(), nullable=True),
        sa.Column("issued_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ── inventory ─────────────────────────────────────────────────────────────
    op.create_table(
        "inventory",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("phc_id", sa.String(), sa.ForeignKey("phcs.id"), nullable=False),
        sa.Column("medicine_name", sa.String(), nullable=False),
        sa.Column("medicine_name_gu", sa.String(), nullable=True),
        sa.Column("generic_name", sa.String(), nullable=True),
        sa.Column("quantity", sa.Integer(), server_default="0"),
        sa.Column("unit", sa.String(), server_default="tablets"),
        sa.Column("reorder_threshold", sa.Integer(), server_default="50"),
        sa.Column("status", sa.Enum("adequate", "low", "critical", "out_of_stock",
                                    name="inventorystatus", create_type=False),
                  server_default="adequate"),
        sa.Column("expiry_date", sa.DateTime(timezone=True), nullable=True),
        sa.Column("updated_by_id", sa.String(), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("last_updated", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.UniqueConstraint("phc_id", "medicine_name", name="uq_phc_medicine"),
    )

    # ── followup_reminders ────────────────────────────────────────────────────
    op.create_table(
        "followup_reminders",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("patient_id", sa.String(), sa.ForeignKey("patients.id"), nullable=False),
        sa.Column("due_date", sa.DateTime(timezone=True), nullable=False),
        sa.Column("channel", sa.String(), server_default="sms"),
        sa.Column("status", sa.Enum("pending", "sent", "acknowledged", "failed",
                                    name="followupstatus", create_type=False),
                  server_default="pending"),
        sa.Column("message_gu", sa.Text(), nullable=True),
        sa.Column("message_en", sa.Text(), nullable=True),
        sa.Column("condition", sa.String(), nullable=True),
        sa.Column("sent_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ── audit_logs (general user actions) ─────────────────────────────────────
    op.create_table(
        "audit_logs",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("actor_id", sa.String(), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("action", sa.String(), nullable=False),
        sa.Column("entity_type", sa.String(), nullable=False),
        sa.Column("entity_id", sa.String(), nullable=True),
        sa.Column("payload", sa.JSON(), nullable=True),
        sa.Column("ip_address", sa.String(), nullable=True),
        sa.Column("user_agent", sa.String(), nullable=True),
        sa.Column("timestamp", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )


def downgrade() -> None:
    op.drop_table("audit_logs")
    op.drop_table("followup_reminders")
    op.drop_table("inventory")
    op.drop_table("prescriptions")
    op.drop_table("consultations")
    op.drop_table("triage_sessions")
    op.drop_table("patients")
    op.drop_table("phc_staff_profiles")
    op.drop_table("asha_worker_profiles")
    op.drop_table("phcs")
    op.drop_table("users")

    for name in ("followupstatus", "inventorystatus", "consultationstatus",
                 "severitylevel", "userrole"):
        postgresql.ENUM(name=name).drop(op.get_bind(), checkfirst=True)
