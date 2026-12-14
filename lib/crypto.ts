import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "crypto";

/**
 * Encrypt per-store secrets (bank, Google, Twilio tokens) before saving them.
 * ENCRYPTION_KEY must be 32 random bytes, base64 (openssl rand -base64 32).
 */
function key() {
  const k = Buffer.from(process.env.ENCRYPTION_KEY ?? "", "base64");
  if (k.length !== 32) throw new Error("ENCRYPTION_KEY is missing or not 32 bytes (base64).");
  return k;
}

export function encrypt(plain: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), data.toString("base64")].join(".");
}

export function decrypt(box: string) {
  const [v, iv, tag, data] = box.split(".");
  if (v !== "v1") throw new Error("Unknown secret format");
  const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(data, "base64")), d.final()]).toString("utf8");
}

export const hasEncryptionKey = () => Buffer.from(process.env.ENCRYPTION_KEY ?? "", "base64").length === 32;
