"""
Test configuration and shared fixtures for the JeevaSetu AI backend.

Uses pytest-asyncio in 'auto' mode (set in pyproject.toml).
All async test functions are discovered automatically.

Database-dependent tests are skipped when DATABASE_URL is not set to
a live database — they use the None-db path so agents still run.
"""
from __future__ import annotations

import os
import pytest

# ── Ensure settings can be loaded without a real DATABASE_URL ─────────────────
# Tests that exercise agents directly do not need a live DB.
# The DATABASE_URL default silences the pydantic-settings required-field error.
os.environ.setdefault("DATABASE_URL", "postgresql+asyncpg://test:test@localhost/test")
os.environ.setdefault("SECRET_KEY", "test-secret-key-not-for-production-use-only")


@pytest.fixture
def no_provider():
    """Return None AI provider — forces rule-based path in all agents."""
    return None


@pytest.fixture
def patient_ctx():
    """Reusable PatientContext for a chronic patient in Tapi district."""
    from app.agents.contracts import PatientContext
    return PatientContext(
        patient_id="pt-test-1",
        age=38,
        sex="F",
        language="gu",
        chronic_conditions=["Diabetes"],
        phc_id="phc-1",
        asha_worker_id="asha-1",
        village="Vagad",
        district="Tapi",
    )


@pytest.fixture
def patient_ctx_no_chronic():
    """Reusable PatientContext for a patient with no chronic conditions."""
    from app.agents.contracts import PatientContext
    return PatientContext(
        patient_id="pt-test-2",
        age=25,
        sex="M",
        language="en",
        chronic_conditions=[],
        phc_id="phc-2",
        village="Nizar",
        district="Narmada",
    )
