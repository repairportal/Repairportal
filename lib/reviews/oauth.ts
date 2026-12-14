import "server-only";
import { randomBytes } from "crypto";
import { cookies } from "next/headers";
import { decrypt, encrypt } from "@/lib/crypto";
import { appUrl } from "@/lib/stripe";

const COOKIE = "rp_oauth_nonce";
export const redirectUri = (platform: string) => `${appUrl()}/api/reviews/${platform}/callback`;

/** Encrypted state bound to the store and to a nonce cookie, so a callback can't be replayed into another shop. */
export async function makeState(storeId: string, platform: string) {
  const nonce = randomBytes(16).toString("base64url");
  (await cookies()).set(COOKIE, nonce, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/reviews", maxAge: 600 });
  return encrypt(JSON.stringify({ storeId, platform, nonce, exp: Date.now() + 600_000 }));
}

export async function checkState(state: string, storeId: string, platform: string) {
  const jar = await cookies();
  const nonce = jar.get(COOKIE)?.value;
  jar.delete(COOKIE);
  try {
    const s = JSON.parse(decrypt(state)) as { storeId: string; platform: string; nonce: string; exp: number };
    return !!nonce && s.nonce === nonce && s.storeId === storeId && s.platform === platform && s.exp > Date.now();
  } catch {
    return false;
  }
}
