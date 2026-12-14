import "server-only";

/**
 * Platform-level alerts to shop owners and customers.
 * Email goes through Resend (RESEND_API_KEY, ALERT_FROM_EMAIL).
 * Text messages go through Twilio (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER).
 * When keys are missing, sends are skipped and reported as not sent; nothing throws.
 */
export const emailEnabled = () => !!(process.env.RESEND_API_KEY && process.env.ALERT_FROM_EMAIL);
export const smsEnabled = () => !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER);

export type SendResult = { ok: true } | { ok: false; error: string };

export async function sendEmail(to: string, subject: string, text: string): Promise<SendResult> {
  if (!emailEnabled()) return { ok: false, error: "Email sending is not set up yet." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return { ok: false, error: "Invalid email address." };
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.ALERT_FROM_EMAIL, to: [to], subject, text }),
    });
    return r.ok ? { ok: true } : { ok: false, error: `Email failed (${r.status})` };
  } catch {
    return { ok: false, error: "Email failed (network)" };
  }
}

/** US/Canada numbers without a country code get +1. */
export function e164(phone: string) {
  const d = phone.replace(/\D/g, "");
  if (phone.trim().startsWith("+")) return "+" + d;
  if (d.length === 10) return "+1" + d;
  if (d.length === 11 && d.startsWith("1")) return "+" + d;
  return d.length >= 8 ? "+" + d : "";
}

export async function sendSms(to: string, body: string): Promise<SendResult> {
  if (!smsEnabled()) return { ok: false, error: "Text messages are not set up yet." };
  const num = e164(to);
  if (!num) return { ok: false, error: "Invalid phone number." };
  const sid = process.env.TWILIO_ACCOUNT_SID!;
  try {
    const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: "Basic " + Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64"),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ To: num, From: process.env.TWILIO_FROM_NUMBER!, Body: body }),
    });
    return r.ok ? { ok: true } : { ok: false, error: `Text failed (${r.status})` };
  } catch {
    return { ok: false, error: "Text failed (network)" };
  }
}
