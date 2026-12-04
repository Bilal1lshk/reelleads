import crypto from "node:crypto";

const ENC_PREFIX = "enc:v1:";

function getKeyBytes(): Buffer {
  const raw =
    process.env.ENCRYPTION_KEY?.trim() ||
    process.env.AUTH_SECRET?.trim() ||
    "nicheleads-dev-encryption-key-change-in-production";
  return crypto.createHash("sha256").update(raw).digest();
}

export function encryptSecret(plaintext: string): string {
  if (!plaintext) return "";
  if (plaintext.startsWith(ENC_PREFIX)) return plaintext;
  const key = getKeyBytes();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${ENC_PREFIX}${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptSecret(stored: string): string {
  if (!stored) return "";
  if (!stored.startsWith(ENC_PREFIX)) {
    // Backwards-compatible fallback for legacy plaintext values
    return stored;
  }
  const rest = stored.slice(ENC_PREFIX.length);
  const parts = rest.split(":");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted secret format");
  }
  const [ivB64, tagB64, dataB64] = parts;
  const key = getKeyBytes();
  const iv = Buffer.from(ivB64, "base64");
  const tag = Buffer.from(tagB64, "base64");
  const data = Buffer.from(dataB64, "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

export function createUnsubscribeToken(payload: {
  workspaceId: string;
  email: string;
  campaignEmailId?: string;
}): string {
  const data = Buffer.from(
    JSON.stringify({
      w: payload.workspaceId,
      e: payload.email.trim().toLowerCase(),
      c: payload.campaignEmailId || "",
    })
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getKeyBytes())
    .update(data)
    .digest("base64url");
  return `${data}.${sig}`;
}

export function verifyUnsubscribeToken(token: string): {
  workspaceId: string;
  email: string;
  campaignEmailId?: string;
} | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expected = crypto
    .createHmac("sha256", getKeyBytes())
    .update(data)
    .digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(data, "base64url").toString("utf8")) as {
      w?: string;
      e?: string;
      c?: string;
    };
    if (!parsed.w || !parsed.e) return null;
    return {
      workspaceId: parsed.w,
      email: parsed.e.trim().toLowerCase(),
      campaignEmailId: parsed.c || undefined,
    };
  } catch {
    return null;
  }
}
