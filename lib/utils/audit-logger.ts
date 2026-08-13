import { prisma } from "@/lib/db/prisma";

export type AuditAction =
  | "TRIAGE_CREATED"
  | "TRIAGE_VIEWED"
  | "CONSULT_SCHEDULED"
  | "CONSULT_STARTED"
  | "CONSULT_COMPLETED"
  | "CONSULT_CANCELLED"
  | "CONSULT_NO_SHOW"
  | "CONSULT_NOTES_SAVED"
  | "CONSULT_FOLLOWUP_SET"
  | "CONSULT_SUMMARY_GENERATED"
  | "AVAILABILITY_SLOT_CREATED"
  | "AVAILABILITY_SLOT_BLOCKED"
  | "PATIENT_REGISTERED"
  | "PATIENT_UPDATED"
  | "INVENTORY_UPDATED"
  | "FOLLOWUP_SENT"
  | "ESCALATION_TRIGGERED"
  | "USER_LOGIN"
  | "USER_LOGOUT";

interface AuditParams {
  actorId?: string;
  action: AuditAction;
  entityType: string;
  entityId?: string;
  payload?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
}

export async function writeAuditLog(params: AuditParams): Promise<void> {
  try {
    // Anonymize any PII before storing
    const sanitizedPayload = params.payload ? anonymizePayload(params.payload) : undefined;

    await prisma.auditLog.create({
      data: {
        actorId: params.actorId,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId,
        payload: sanitizedPayload as any,
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
      },
    });
  } catch (err) {
    // Audit logging must never throw and break the main flow
    console.error("[AuditLog] Failed to write audit log:", err);
  }
}

/**
 * Remove known PII and PHI fields from payload before persisting to audit log.
 *
 * PII: personally identifiable information (name, phone, etc.)
 * PHI: protected health information (raw symptoms, notes, dob)
 *
 * These fields are redacted — their presence is logged but not their value.
 * This ensures audit trails are useful for compliance without being a secondary
 * data breach vector.
 */
function anonymizePayload(payload: Record<string, unknown>): Record<string, unknown> {
  const SENSITIVE_KEYS = [
    // PII
    "phone", "dob", "name", "email", "address", "nameGu",
    // PHI — patient health data
    "symptomsRaw", "symptomsStructured", "rationale", "consultationNotes",
    "followUpNotes", "agentTrace", "rawText",
    // Credentials — should never appear here but block as a last resort
    "password", "token", "apiKey", "secret",
  ];
  const result: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(payload)) {
    if (SENSITIVE_KEYS.some((k) => k.toLowerCase() === key.toLowerCase())) {
      result[key] = "[REDACTED]";
    } else if (typeof value === "object" && value !== null && !Array.isArray(value)) {
      result[key] = anonymizePayload(value as Record<string, unknown>);
    } else {
      result[key] = value;
    }
  }

  return result;
}
