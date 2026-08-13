import { prisma } from "@/lib/db/prisma";
import { callWithFallback } from "@/lib/llm/provider-registry";
import { FOLLOWUP_MESSAGE_PROMPT } from "@/lib/llm/prompt-templates";
import { FollowupMessageSchema } from "@/lib/llm/schemas";
import { writeAuditLog } from "@/lib/utils/audit-logger";

export interface FollowupJob {
  patientId: string;
  condition: string;
  channel: "sms" | "whatsapp";
}

/**
 * Follow-up agent — runs on schedule (daily cron).
 * 1. Queries patients with follow-ups due today
 * 2. Generates personalized Gujarati messages via LLM
 * 3. Dispatches via SMS/WhatsApp
 * 4. Updates status in DB
 */
export async function runFollowupAgent(): Promise<{ processed: number; failed: number }> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  // Fetch due reminders
  const dueReminders = await prisma.followupReminder.findMany({
    where: {
      status: "PENDING",
      dueDate: { gte: today, lt: tomorrow },
    },
    include: { patient: true },
  });

  let processed = 0;
  let failed = 0;

  for (const reminder of dueReminders) {
    try {
      // Generate personalized message if not already set
      let messageGu = reminder.messageGu;
      let messageEn = reminder.messageEn;

      if (!messageGu) {
        const prompt = FOLLOWUP_MESSAGE_PROMPT.replace(
          "{{condition}}",
          reminder.condition ?? "chronic condition"
        );

        const { result } = await callWithFallback((p) =>
          p.generate_structured(
            prompt,
            `Patient name: ${reminder.patient.name}, Condition: ${reminder.condition ?? "general follow-up"}`,
            FollowupMessageSchema
          )
        );
        messageGu = result.messageGu;
        messageEn = result.messageEn;
      }

      // Dispatch notification
      const dispatched = await dispatchNotification({
        phone: reminder.patient.phone ?? "",
        channel: reminder.channel as "sms" | "whatsapp",
        message: messageGu ?? messageEn ?? "Please visit your ASHA worker for a follow-up.",
      });

      // Update status
      await prisma.followupReminder.update({
        where: { id: reminder.id },
        data: {
          status: dispatched ? "SENT" : "FAILED",
          sentAt: dispatched ? new Date() : undefined,
          messageGu: messageGu ?? undefined,
          messageEn: messageEn ?? undefined,
        },
      });

      await writeAuditLog({
        action: "FOLLOWUP_SENT",
        entityType: "FollowupReminder",
        entityId: reminder.id,
        payload: { patientId: reminder.patientId, channel: reminder.channel, dispatched },
      });

      processed++;
    } catch (err) {
      console.error(`[FollowupAgent] Failed for reminder ${reminder.id}:`, err);
      await prisma.followupReminder.update({
        where: { id: reminder.id },
        data: { status: "FAILED" },
      });
      failed++;
    }
  }

  return { processed, failed };
}

/** Dispatch via SMS (Exotel) or WhatsApp (Meta) */
async function dispatchNotification({
  phone,
  channel,
  message,
}: {
  phone: string;
  channel: "sms" | "whatsapp";
  message: string;
}): Promise<boolean> {
  if (!phone) return false;

  if (channel === "whatsapp" && process.env.WHATSAPP_TOKEN) {
    return sendWhatsApp(phone, message);
  }

  if (channel === "sms" && process.env.EXOTEL_SID) {
    return sendSMS(phone, message);
  }

  // Demo mode — log without the phone number (PII must not appear in logs)
  console.log(`[FollowupAgent:DEMO] ${channel.toUpperCase()} to [REDACTED]: ${message}`);
  return true;
}

async function sendWhatsApp(to: string, message: string): Promise<boolean> {
  try {
    const res = await fetch(
      `https://graph.facebook.com/v20.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: to.replace("+", ""),
          type: "text",
          text: { body: message },
        }),
      }
    );
    return res.ok;
  } catch {
    return false;
  }
}

async function sendSMS(to: string, message: string): Promise<boolean> {
  try {
    const credentials = Buffer.from(
      `${process.env.EXOTEL_SID}:${process.env.EXOTEL_TOKEN}`
    ).toString("base64");

    const body = new URLSearchParams({
      From: process.env.EXOTEL_CALLER_ID ?? "",
      To: to,
      Body: message,
    });

    const res = await fetch(
      `https://api.exotel.com/v1/Accounts/${process.env.EXOTEL_SID}/Sms/send`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${credentials}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: body.toString(),
      }
    );
    return res.ok;
  } catch {
    return false;
  }
}
