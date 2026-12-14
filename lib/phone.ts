import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import type { PhoneLine } from "@prisma/client";
import { prisma } from "./db";
import { decrypt } from "./crypto";
import { appUrl } from "./stripe";

/* ---------- numbers ---------- */

/** Normalise a phone number to E.164. Bare 10-digit numbers are treated as US/Canada. */
export function e164(raw: string) {
  const s = String(raw ?? "").trim();
  const d = s.replace(/\D/g, "");
  if (!d) return "";
  if (s.startsWith("+")) return "+" + d;
  if (d.length === 10) return "+1" + d;
  if (d.length === 11 && d.startsWith("1")) return "+" + d;
  return "+" + d;
}

/** (555) 123-4567 for North American numbers, otherwise the E.164 string. */
export function prettyPhone(n: string) {
  const m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(n);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : n;
}

/** Find the store's customer with this number. Customers are saved with whatever digits staff typed. */
export async function customerForNumber(storeId: string, number: string) {
  const d = number.replace(/\D/g, "");
  if (d.length < 7) return null;
  const ten = d.slice(-10);
  return prisma.customer.findFirst({
    where: { storeId, phoneDigits: { in: [...new Set([d, ten, "1" + ten])] } },
    orderBy: { createdAt: "asc" },
  });
}

/* ---------- Twilio REST ---------- */

const API = "https://api.twilio.com/2010-04-01";

export function lineToken(line: Pick<PhoneLine, "authTokenEnc">) {
  return decrypt(line.authTokenEnc);
}

/** POST/GET to the store's own Twilio account. Throws with Twilio's message on failure. */
export async function twilio(accountSid: string, token: string, path: string, params?: Record<string, string>) {
  const res = await fetch(`${API}/Accounts/${accountSid}${path}`, {
    method: params ? "POST" : "GET",
    headers: {
      Authorization: "Basic " + Buffer.from(`${accountSid}:${token}`).toString("base64"),
      ...(params ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    body: params ? new URLSearchParams(params).toString() : undefined,
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(String(data.message ?? `Twilio error ${res.status}`));
  return data;
}

/** Where Twilio should call us back. */
export const hookUrl = (path: string) => `${appUrl().replace(/\/$/, "")}/api/phone/${path}`;

/** Send a text from the store's number and save it to the inbox. */
export async function sendText(
  line: PhoneLine,
  to: string,
  body: string,
  opts: { customerId?: string | null; ticketId?: string | null; author?: string; ai?: boolean } = {},
) {
  const counterpart = e164(to);
  const r = await twilio(line.accountSid, lineToken(line), "/Messages.json", {
    From: line.number,
    To: counterpart,
    Body: body,
    StatusCallback: hookUrl("sms/status"),
  });
  const customerId = opts.customerId ?? (await customerForNumber(line.storeId, counterpart))?.id ?? null;
  return prisma.phoneMessage.create({
    data: {
      storeId: line.storeId,
      counterpart,
      customerId,
      ticketId: opts.ticketId ?? null,
      direction: "out",
      body,
      status: String(r.status ?? "queued"),
      sid: String(r.sid ?? "") || null,
      author: opts.author ?? "",
      ai: !!opts.ai,
      readAt: new Date(),
    },
  });
}

/** Text the owner's alert number. Never throws: an alert failing must not break a call. */
export async function alertOwner(line: PhoneLine, body: string) {
  if (!line.alertTo) return;
  try {
    await twilio(line.accountSid, lineToken(line), "/Messages.json", { From: line.number, To: line.alertTo, Body: body.slice(0, 1500) });
  } catch (e) {
    console.error("phone: owner alert failed", (e as Error).message);
  }
}

/* ---------- webhooks ---------- */

/** Twilio's request signature: HMAC-SHA1 over the full URL plus sorted POST params. */
export function twilioSignature(token: string, url: string, params: Record<string, string>) {
  const data = Object.keys(params)
    .sort()
    .reduce((acc, k) => acc + k + params[k], url);
  return createHmac("sha1", token).update(data, "utf8").digest("base64");
}

function same(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export type Hook = { line: PhoneLine; params: Record<string, string> };

/**
 * Read a Twilio webhook, find the store from the number that was called/texted (or the account),
 * and check the signature with that store's auth token. Returns null if anything doesn't match.
 */
export async function readHook(req: Request, storeNumberField: "To" | "From" = "To"): Promise<Hook | null> {
  const form = await req.formData();
  const params: Record<string, string> = {};
  form.forEach((v, k) => (params[k] = String(v)));
  const sig = req.headers.get("x-twilio-signature") ?? "";
  if (!sig) return null;

  // Some callbacks (transcriptions) don't include the number, so fall back to the Twilio account.
  const line = await prisma.phoneLine.findUnique({ where: { number: e164(params[storeNumberField] ?? "") || "-" } });
  const candidates = line ? [line] : await prisma.phoneLine.findMany({ where: { accountSid: params.AccountSid ?? "-" } });

  const u = new URL(req.url);
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? u.host;
  const proto = req.headers.get("x-forwarded-proto") ?? u.protocol.replace(":", "");
  const urls = [...new Set([`${appUrl().replace(/\/$/, "")}${u.pathname}${u.search}`, `${proto}://${host}${u.pathname}${u.search}`])];

  for (const l of candidates) {
    if (params.AccountSid && params.AccountSid !== l.accountSid) continue;
    let token: string;
    try {
      token = lineToken(l);
    } catch {
      continue;
    }
    if (urls.some((url) => same(twilioSignature(token, url, params), sig))) return { line: l, params };
  }
  return null;
}

/* ---------- TwiML ---------- */

const esc = (s: string) => s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);
export const VOICE = "Polly.Joanna-Neural";
export const say = (text: string) => `<Say voice="${VOICE}">${esc(text)}</Say>`;
export const attr = esc;

export function twiml(inner = "") {
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><Response>${inner}</Response>`, {
    headers: { "Content-Type": "text/xml" },
  });
}
export const forbidden = () => new Response("Invalid signature", { status: 403 });

/** Comma/space separated list of numbers to E.164. */
export const numberList = (s: string) =>
  s
    .split(/[,;\n]+/)
    .map((x) => e164(x))
    .filter((x) => x.length >= 11);
