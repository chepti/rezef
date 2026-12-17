import { jwtVerify, SignJWT } from "jose";

export const SESSION_COOKIE = "rezef_session";
export const STATE_COOKIE = "rezef_state";
export const NEXT_COOKIE = "rezef_next";

// יעד חזרה אחרי כניסה: רק נתיב פנימי באתר עצמו, כדי שלא יהפוך להפניה לכתובת זרה.
export function safeNext(raw: string | null | undefined): string | null {
  if (!raw || raw.length > 1500 || !/^\/(?![/\\])/.test(raw)) return null;
  return raw;
}
const SESSION_DAYS = 30;

function secretKey(name: "REZEF_BRIDGE_SECRET" | "SESSION_SECRET"): Uint8Array {
  const value = process.env[name];
  if (!value || value.length < 32) {
    throw new Error(`${name} חסר או קצר מדי (נדרשים 32 תווים לפחות)`);
  }
  return new TextEncoder().encode(value);
}

export const cookieBase = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

export function appUrl(req: Request): string {
  return (process.env.APP_URL ?? new URL(req.url).origin).replace(/\/$/, "");
}

export async function createSessionToken(teacherId: number): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(teacherId))
    .setAudience("rezef-session")
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secretKey("SESSION_SECRET"));
}

// קישורי פעולה במייל מוצאי השבת ("עוד לא סיימנו", "כבר עברנו", הסרה). חתומים, תקפים לשבועיים.
export type DigestAction = { t: number; a: "back" | "ahead" | "optout"; s?: number; l?: number; w?: string };

export async function signDigestAction(action: DigestAction): Promise<string> {
  return new SignJWT({ ...action })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience("rezef-digest")
    .setIssuedAt()
    .setExpirationTime("14d")
    .sign(secretKey("SESSION_SECRET"));
}

export async function readDigestAction(token: string): Promise<DigestAction | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey("SESSION_SECRET"), { algorithms: ["HS256"], audience: "rezef-digest" });
    const a = payload.a;
    if (typeof payload.t !== "number" || (a !== "back" && a !== "ahead" && a !== "optout")) return null;
    return {
      t: payload.t,
      a,
      s: typeof payload.s === "number" ? payload.s : undefined,
      l: typeof payload.l === "number" ? payload.l : undefined,
      w: typeof payload.w === "string" ? payload.w : undefined,
    };
  } catch {
    return null;
  }
}

export async function readSessionToken(token: string): Promise<number | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey("SESSION_SECRET"), {
      algorithms: ["HS256"],
      audience: "rezef-session",
    });
    const id = Number(payload.sub);
    return Number.isInteger(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}

export type BridgeClaims = { wpUserId: number; name: string; state: string; email: string; admin: boolean; editor: boolean };

export async function verifyBridgeToken(token: string): Promise<BridgeClaims | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey("REZEF_BRIDGE_SECRET"), {
      algorithms: ["HS256"],
      audience: "rezef",
      issuer: process.env.WP_URL ?? "https://openstuff.co.il",
    });
    const wpUserId = Number(payload.sub);
    if (!Number.isInteger(wpUserId) || wpUserId < 1 || typeof payload.state !== "string") return null;
    return {
      wpUserId,
      name: String(payload.name ?? "מורה"),
      state: payload.state,
      email: typeof payload.email === "string" ? payload.email.toLowerCase() : "",
      admin: payload.admin === true,
      // עורכת פריסות: יכולת rezef_edit_plans בחומר פתוח (או מנהלת שם).
      editor: payload.editor === true,
    };
  } catch {
    return null;
  }
}

// פיילוט: PILOT_WP_USER_IDS="12,34" מגביל כניסה למורים מסוימים. ריק = פתוח לכל מורה מחובר.
export function isPilotAllowed(wpUserId: number): boolean {
  const raw = process.env.PILOT_WP_USER_IDS?.trim();
  if (!raw) return true;
  return raw
    .split(",")
    .map((s) => Number(s.trim()))
    .includes(wpUserId);
}

// מנהלת: גם הרשאת מנהלת באתר חומר פתוח וגם מייל מהרשימה. ברירת המחדל chepti@gmail.com, ואפשר לשנות ב-ADMIN_EMAILS (מופרד בפסיקים).
export function isAdminClaims(claims: BridgeClaims): boolean {
  const allowed = (process.env.ADMIN_EMAILS ?? "chepti@gmail.com")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return claims.admin && claims.email !== "" && allowed.includes(claims.email);
}
