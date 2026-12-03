import dns from "node:dns/promises";
import type { EmailVerificationResult } from "@/types/lead";

const EMAIL_SYNTAX_RE =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

const ROLE_PREFIXES = new Set([
  "info",
  "admin",
  "administrator",
  "support",
  "sales",
  "contact",
  "hello",
  "hi",
  "team",
  "office",
  "help",
  "billing",
  "accounts",
  "hr",
  "jobs",
  "careers",
  "marketing",
  "press",
  "media",
  "enquiry",
  "enquiries",
  "inquiries",
  "inquiry",
  "webmaster",
  "postmaster",
  "noreply",
  "no-reply",
  "donotreply",
  "mailer-daemon",
  "service",
  "services",
  "feedback",
]);

const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com",
  "guerrillamail.com",
  "guerrillamail.org",
  "guerrillamail.net",
  "sharklasers.com",
  "tempmail.com",
  "temp-mail.org",
  "temp-mail.io",
  "10minutemail.com",
  "10minutemail.net",
  "yopmail.com",
  "yopmail.fr",
  "trashmail.com",
  "trashmail.net",
  "throwawaymail.com",
  "getnada.com",
  "nada.email",
  "dispostable.com",
  "maildrop.cc",
  "mintemail.com",
  "mytemp.email",
  "fakemail.net",
  "mohmal.com",
  "mailnesia.com",
  "tempinbox.com",
  "emailondeck.com",
  "burnermail.io",
  "inboxbear.com",
  "spamgourmet.com",
  "mailcatch.com",
  "dropmail.me",
  "anonbox.net",
  "harakirimail.com",
  "jetable.org",
  "mailexpire.com",
  "meltmail.com",
  "spambog.com",
  "spambox.us",
  "tempr.email",
  "wegwerfmail.de",
]);

export const FREE_EMAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.co.uk",
  "hotmail.com",
  "outlook.com",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
  "zoho.com",
  "yandex.com",
  "gmx.com",
]);

const MX_CACHE_TTL_MS = 30 * 60 * 1000;
const mxCache = new Map<string, { mxValid: boolean | null; expiresAt: number }>();

export function isValidEmailSyntax(email?: string | null): boolean {
  if (!email) return false;
  const trimmed = email.trim().toLowerCase();
  if (trimmed.length > 254 || trimmed.includes("..")) return false;
  if (!EMAIL_SYNTAX_RE.test(trimmed)) return false;
  const domain = trimmed.split("@")[1] || "";
  const tld = domain.split(".").pop() || "";
  if (tld.length < 2 || /^\d+$/.test(tld)) return false;
  if (["png", "jpg", "jpeg", "gif", "webp", "svg", "css", "js"].includes(tld)) {
    return false;
  }
  return true;
}

export function isRoleEmailAddress(email: string): boolean {
  const local = email.trim().toLowerCase().split("@")[0] || "";
  const baseLocal = local.split("+")[0] || local;
  return ROLE_PREFIXES.has(baseLocal);
}

export function isDisposableEmailDomain(email: string): boolean {
  const domain = email.trim().toLowerCase().split("@")[1] || "";
  return DISPOSABLE_DOMAINS.has(domain);
}

export async function checkDomainMx(domain: string): Promise<boolean | null> {
  const normalized = domain.trim().toLowerCase();
  if (!normalized) return false;

  const cached = mxCache.get(normalized);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.mxValid;
  }

  try {
    const records = await Promise.race([
      dns.resolveMx(normalized),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("MX lookup timeout")), 2500)
      ),
    ]);
    const valid = Array.isArray(records) && records.length > 0 && Boolean(records[0]?.exchange);
    mxCache.set(normalized, { mxValid: valid, expiresAt: Date.now() + MX_CACHE_TTL_MS });
    return valid;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "ENOTFOUND" || code === "ENODATA" || code === "NXDOMAIN") {
      mxCache.set(normalized, { mxValid: false, expiresAt: Date.now() + MX_CACHE_TTL_MS });
      return false;
    }
    // Timeout / transient DNS error -> unknown (null) rather than falsely marking invalid
    return null;
  }
}

export async function verifyEmailAddress(
  email?: string | null,
  options?: { skipMx?: boolean }
): Promise<EmailVerificationResult> {
  const checkedAt = new Date().toISOString();
  const normalized = (email || "").trim().toLowerCase();
  const syntaxValid = isValidEmailSyntax(normalized);

  if (!syntaxValid) {
    return {
      syntaxValid: false,
      mxValid: false,
      isRoleAddress: false,
      isDisposable: false,
      status: "invalid",
      checkedAt,
    };
  }

  const domain = normalized.split("@")[1] || "";
  const isRoleAddress = isRoleEmailAddress(normalized);
  const isDisposable = isDisposableEmailDomain(normalized);

  if (isDisposable) {
    return {
      syntaxValid: true,
      mxValid: false,
      isRoleAddress,
      isDisposable: true,
      status: "invalid",
      checkedAt,
    };
  }

  const mxValid = options?.skipMx ? null : await checkDomainMx(domain);

  let status: EmailVerificationResult["status"] = "unverified";
  if (mxValid === false) {
    status = "invalid";
  } else if (mxValid === true) {
    status = isRoleAddress ? "risky" : "verified";
  } else if (isRoleAddress) {
    status = "risky";
  }

  return {
    syntaxValid: true,
    mxValid,
    isRoleAddress,
    isDisposable: false,
    status,
    checkedAt,
  };
}
