// server/vercel.ts
import express2 from "express";

// server/p1/index.ts
import express, { Router as Router11 } from "express";

// server/db.ts
import postgres from "postgres";

// server/env.ts
import dotenv from "dotenv";
dotenv.config({ path: ".env.local", quiet: true });
dotenv.config({ path: ".env", quiet: true });
function required(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `Missing environment variable ${name}. Copy .env.example to .env and fill it in.`
    );
  }
  return value;
}
var env = {
  port: Number(process.env.PORT || 8080),
  databaseUrl: required("DATABASE_URL"),
  supabaseUrl: required("VITE_SUPABASE_URL").replace(/\/+$/, ""),
  supabaseAnonKey: required("VITE_SUPABASE_ANON_KEY"),
  // Only needed for projects still signing tokens with the legacy HS256 secret.
  supabaseJwtSecret: process.env.SUPABASE_JWT_SECRET?.trim() || "",
  // Legacy modules only (pre-Phase-1 `profiles.role`). Comma-separated verified Google
  // accounts that are always legacy admins. No default: nothing is hard-coded.
  bootstrapAdminEmails: (process.env.BOOTSTRAP_ADMIN_EMAIL || "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean),
  // Phase 1: verified emails on these domains may sign in and wait for an invitation/link.
  // Everyone else needs an invitation. Comma-separated, e.g. "kkumail.com,kku.ac.th".
  allowedEmailDomains: (process.env.ALLOWED_EMAIL_DOMAINS || "").split(",").map((d) => d.trim().toLowerCase()).filter((d) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)),
  // Public origin used to build invitation links (no trailing slash).
  publicOrigin: (process.env.PUBLIC_ORIGIN || "").replace(/\/+$/, ""),
  // Profile photos: "local" (dev/test, files under STORAGE_LOCAL_DIR) or "supabase"
  // (private bucket, needs SUPABASE_SERVICE_ROLE_KEY on the server only).
  storageDriver: process.env.STORAGE_DRIVER || "local",
  storageLocalDir: process.env.STORAGE_LOCAL_DIR || ".local/storage",
  storageBucket: process.env.STORAGE_BUCKET || "member-avatars",
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "",
  // LOCAL ONLY: enables /api/v1/dev/login for synthetic demo identities. Refused unless the
  // database is on localhost and the server is not in production (see server/p1/dev.ts).
  localAuth: process.env.KKU_LOCAL_AUTH === "1",
  // Web Push (VAPID). Both keys unset → push is off; the in-app inbox still works.
  // Generate once with `npm run push:keys`. The private key stays on the server only.
  vapidPublicKey: process.env.VAPID_PUBLIC_KEY?.trim() || "",
  vapidPrivateKey: process.env.VAPID_PRIVATE_KEY?.trim() || "",
  // Contact for push services: "mailto:…" or an https URL you control.
  vapidSubject: process.env.VAPID_SUBJECT?.trim() || (/^https:\/\//.test(process.env.PUBLIC_ORIGIN || "") ? (process.env.PUBLIC_ORIGIN || "").replace(/\/+$/, "") : "mailto:webpush@kku-startup.local")
};

// server/db.ts
var usesTransactionPooler = /:6543(\/|$)/.test(env.databaseUrl);
var sql = postgres(env.databaseUrl, {
  ssl: /localhost|127\.0\.0\.1/.test(env.databaseUrl) ? false : "require",
  max: 10,
  idle_timeout: 30,
  connect_timeout: 15,
  // Supabase's transaction pooler (port 6543) does not support prepared statements.
  prepare: !usesTransactionPooler,
  transform: postgres.camel,
  // Calendar dates stay 'YYYY-MM-DD' strings (never shifted through a JS Date/time zone).
  types: {
    // bigint (versions, counts) as JS numbers; every value we store is far below 2^53.
    int8: {
      to: 20,
      from: [20],
      serialize: (x) => String(x),
      parse: (x) => Number(x)
    },
    date: {
      to: 1082,
      from: [1082],
      serialize: (x) => x instanceof Date ? x.toISOString().slice(0, 10) : String(x),
      parse: (x) => x
    }
  },
  onnotice: () => {
  }
});

// server/p1/core.ts
import { randomUUID } from "node:crypto";

// server/auth.ts
import {
  createRemoteJWKSet,
  decodeProtectedHeader,
  jwtVerify
} from "jose";
var HttpError = class extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
};
var issuer = `${env.supabaseUrl}/auth/v1`;
var jwks = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));
var hsSecret = env.supabaseJwtSecret ? new TextEncoder().encode(env.supabaseJwtSecret) : null;
function displayNameFrom(meta) {
  const name = meta?.full_name ?? meta?.name;
  return typeof name === "string" && name.trim() ? name.trim() : null;
}
function fromClaims(claims) {
  if (!claims.sub || claims.role !== "authenticated" || claims.is_anonymous) {
    throw new HttpError(401, "Not an authenticated user token");
  }
  return {
    id: claims.sub,
    email: claims.email?.toLowerCase() ?? null,
    displayName: displayNameFrom(claims.user_metadata),
    // Google OAuth sets user_metadata.email_verified = true.
    emailVerified: claims.user_metadata?.email_verified === true
  };
}
async function fromAuthServer(token) {
  const res = await fetch(`${issuer}/user`, {
    headers: { apikey: env.supabaseAnonKey, Authorization: `Bearer ${token}` }
  });
  if (!res.ok) throw new HttpError(401, "Invalid or expired session");
  const user = await res.json();
  if (user.is_anonymous) throw new HttpError(401, "Anonymous sessions not allowed");
  return {
    id: user.id,
    email: user.email?.toLowerCase() ?? null,
    displayName: displayNameFrom(user.user_metadata),
    emailVerified: Boolean(user.email_confirmed_at) || user.user_metadata?.email_verified === true
  };
}
async function verifyToken(token) {
  let alg;
  try {
    alg = decodeProtectedHeader(token).alg;
  } catch {
    throw new HttpError(401, "Malformed token");
  }
  try {
    if (alg === "HS256") {
      if (!hsSecret) return await fromAuthServer(token);
      const { payload: payload2 } = await jwtVerify(token, hsSecret, {
        issuer,
        audience: "authenticated"
      });
      return fromClaims(payload2);
    }
    const { payload } = await jwtVerify(token, jwks, {
      issuer,
      audience: "authenticated"
    });
    return fromClaims(payload);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(401, "Invalid or expired session");
  }
}

// server/p1/core.ts
var ApiError = class extends HttpError {
  constructor(status, code, message, fieldErrors) {
    super(status, message);
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
};
function requestContext(req, res, next) {
  req.requestId = randomUUID();
  res.setHeader("X-Request-Id", req.requestId);
  res.setHeader("Cache-Control", "no-store");
  next();
}
async function identify(req, _res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    req.identity = null;
    return next();
  }
  try {
    req.identity = await verifyToken(header.slice(7).trim());
    next();
  } catch {
    next(new ApiError(401, "UNAUTHENTICATED", "\u0E40\u0E0B\u0E2A\u0E0A\u0E31\u0E19\u0E2B\u0E21\u0E14\u0E2D\u0E32\u0E22\u0E38\u0E2B\u0E23\u0E37\u0E2D\u0E44\u0E21\u0E48\u0E16\u0E39\u0E01\u0E15\u0E49\u0E2D\u0E07 \u0E01\u0E23\u0E38\u0E13\u0E32\u0E40\u0E02\u0E49\u0E32\u0E2A\u0E39\u0E48\u0E23\u0E30\u0E1A\u0E1A\u0E43\u0E2B\u0E21\u0E48"));
  }
}
function requireIdentity(req) {
  if (!req.identity) throw new ApiError(401, "UNAUTHENTICATED", "\u0E01\u0E23\u0E38\u0E13\u0E32\u0E40\u0E02\u0E49\u0E32\u0E2A\u0E39\u0E48\u0E23\u0E30\u0E1A\u0E1A\u0E01\u0E48\u0E2D\u0E19");
  return req.identity;
}
async function withActor(req, fn) {
  const id = requireIdentity(req);
  const claims = {
    sub: id.id,
    role: "authenticated",
    email: id.email,
    email_verified: id.emailVerified,
    user_metadata: { email_verified: id.emailVerified }
  };
  return await sql.begin(async (tx) => {
    await tx`select set_config('request.jwt.claims', ${JSON.stringify(claims)}, true),
                    set_config('app.request_id', ${req.requestId ?? randomUUID()}, true)`;
    await tx.unsafe("set local role authenticated");
    return fn(tx);
  });
}
async function withAnon(req, fn) {
  return await sql.begin(async (tx) => {
    await tx`select set_config('request.jwt.claims', '{"role":"anon"}', true),
                    set_config('app.request_id', ${req.requestId ?? randomUUID()}, true)`;
    await tx.unsafe("set local role anon");
    return fn(tx);
  });
}
var h = (fn) => (req, res, next) => {
  fn(req, res).catch(next);
};
function ok(res, data, extra = {}) {
  res.json({ data, requestId: res.getHeader("X-Request-Id"), ...extra });
}
var PG_MAP = {
  "42501": [403, "FORBIDDEN", null],
  KK404: [404, "NOT_FOUND", null],
  KK409: [409, "CONFLICT", null],
  KK422: [422, "DOMAIN_RULE", null],
  KK400: [400, "VALIDATION", null],
  "23505": [409, "DUPLICATE", "\u0E02\u0E49\u0E2D\u0E21\u0E39\u0E25\u0E0B\u0E49\u0E33\u0E01\u0E31\u0E1A\u0E23\u0E32\u0E22\u0E01\u0E32\u0E23\u0E17\u0E35\u0E48\u0E21\u0E35\u0E2D\u0E22\u0E39\u0E48\u0E41\u0E25\u0E49\u0E27"],
  "23P01": [409, "CONFLICT", "\u0E0A\u0E48\u0E27\u0E07\u0E40\u0E27\u0E25\u0E32\u0E0B\u0E49\u0E2D\u0E19\u0E17\u0E31\u0E1A\u0E01\u0E31\u0E1A\u0E23\u0E32\u0E22\u0E01\u0E32\u0E23\u0E17\u0E35\u0E48\u0E21\u0E35\u0E2D\u0E22\u0E39\u0E48 (\u0E15\u0E33\u0E41\u0E2B\u0E19\u0E48\u0E07\u0E40\u0E14\u0E35\u0E22\u0E27\u0E01\u0E31\u0E19\u0E2B\u0E23\u0E37\u0E2D\u0E15\u0E33\u0E41\u0E2B\u0E19\u0E48\u0E07\u0E2B\u0E25\u0E31\u0E01\u0E0B\u0E49\u0E33)"],
  "23514": [422, "VALIDATION", "\u0E02\u0E49\u0E2D\u0E21\u0E39\u0E25\u0E44\u0E21\u0E48\u0E1C\u0E48\u0E32\u0E19\u0E40\u0E07\u0E37\u0E48\u0E2D\u0E19\u0E44\u0E02\u0E02\u0E2D\u0E07\u0E23\u0E30\u0E1A\u0E1A"],
  "23502": [422, "VALIDATION", "\u0E02\u0E49\u0E2D\u0E21\u0E39\u0E25\u0E17\u0E35\u0E48\u0E08\u0E33\u0E40\u0E1B\u0E47\u0E19\u0E44\u0E21\u0E48\u0E04\u0E23\u0E1A"],
  "23503": [422, "VALIDATION", "\u0E02\u0E49\u0E2D\u0E21\u0E39\u0E25\u0E2D\u0E49\u0E32\u0E07\u0E2D\u0E34\u0E07\u0E44\u0E21\u0E48\u0E16\u0E39\u0E01\u0E15\u0E49\u0E2D\u0E07"],
  "22001": [422, "VALIDATION", "\u0E02\u0E49\u0E2D\u0E04\u0E27\u0E32\u0E21\u0E22\u0E32\u0E27\u0E40\u0E01\u0E34\u0E19\u0E01\u0E33\u0E2B\u0E19\u0E14"],
  "22P02": [400, "VALIDATION", "\u0E23\u0E39\u0E1B\u0E41\u0E1A\u0E1A\u0E02\u0E49\u0E2D\u0E21\u0E39\u0E25\u0E44\u0E21\u0E48\u0E16\u0E39\u0E01\u0E15\u0E49\u0E2D\u0E07"],
  "22007": [400, "VALIDATION", "\u0E23\u0E39\u0E1B\u0E41\u0E1A\u0E1A\u0E27\u0E31\u0E19\u0E17\u0E35\u0E48\u0E44\u0E21\u0E48\u0E16\u0E39\u0E01\u0E15\u0E49\u0E2D\u0E07"],
  "22008": [400, "VALIDATION", "\u0E27\u0E31\u0E19\u0E17\u0E35\u0E48\u0E44\u0E21\u0E48\u0E16\u0E39\u0E01\u0E15\u0E49\u0E2D\u0E07"],
  "40001": [409, "CONFLICT", "\u0E21\u0E35\u0E01\u0E32\u0E23\u0E41\u0E01\u0E49\u0E44\u0E02\u0E1E\u0E23\u0E49\u0E2D\u0E21\u0E01\u0E31\u0E19 \u0E01\u0E23\u0E38\u0E13\u0E32\u0E25\u0E2D\u0E07\u0E43\u0E2B\u0E21\u0E48"],
  "40P01": [409, "CONFLICT", "\u0E21\u0E35\u0E01\u0E32\u0E23\u0E41\u0E01\u0E49\u0E44\u0E02\u0E1E\u0E23\u0E49\u0E2D\u0E21\u0E01\u0E31\u0E19 \u0E01\u0E23\u0E38\u0E13\u0E32\u0E25\u0E2D\u0E07\u0E43\u0E2B\u0E21\u0E48"]
};
var CONSTRAINT_HINT = {
  fk_member_academic_major_faculty: "\u0E2A\u0E32\u0E02\u0E32\u0E17\u0E35\u0E48\u0E40\u0E25\u0E37\u0E2D\u0E01\u0E44\u0E21\u0E48\u0E44\u0E14\u0E49\u0E2D\u0E22\u0E39\u0E48\u0E43\u0E19\u0E04\u0E13\u0E30\u0E17\u0E35\u0E48\u0E40\u0E25\u0E37\u0E2D\u0E01",
  chk_major_requires_faculty: "\u0E15\u0E49\u0E2D\u0E07\u0E40\u0E25\u0E37\u0E2D\u0E01\u0E04\u0E13\u0E30\u0E01\u0E48\u0E2D\u0E19\u0E40\u0E25\u0E37\u0E2D\u0E01\u0E2A\u0E32\u0E02\u0E32",
  chk_contact_format: "\u0E23\u0E39\u0E1B\u0E41\u0E1A\u0E1A\u0E0A\u0E48\u0E2D\u0E07\u0E17\u0E32\u0E07\u0E15\u0E34\u0E14\u0E15\u0E48\u0E2D\u0E44\u0E21\u0E48\u0E16\u0E39\u0E01\u0E15\u0E49\u0E2D\u0E07",
  uq_member_private_student_id: "\u0E23\u0E2B\u0E31\u0E2A\u0E19\u0E31\u0E01\u0E28\u0E36\u0E01\u0E29\u0E32\u0E19\u0E35\u0E49\u0E21\u0E35\u0E43\u0E19\u0E17\u0E30\u0E40\u0E1A\u0E35\u0E22\u0E19\u0E41\u0E25\u0E49\u0E27",
  uq_member_contact_kind: "\u0E21\u0E35\u0E0A\u0E48\u0E2D\u0E07\u0E17\u0E32\u0E07\u0E15\u0E34\u0E14\u0E15\u0E48\u0E2D\u0E1B\u0E23\u0E30\u0E40\u0E20\u0E17\u0E19\u0E35\u0E49\u0E41\u0E25\u0E49\u0E27",
  ex_member_position_period: "\u0E2A\u0E21\u0E32\u0E0A\u0E34\u0E01\u0E04\u0E19\u0E19\u0E35\u0E49\u0E21\u0E35\u0E15\u0E33\u0E41\u0E2B\u0E19\u0E48\u0E07\u0E19\u0E35\u0E49\u0E43\u0E19\u0E0A\u0E48\u0E27\u0E07\u0E40\u0E27\u0E25\u0E32\u0E14\u0E31\u0E07\u0E01\u0E25\u0E48\u0E32\u0E27\u0E41\u0E25\u0E49\u0E27",
  ex_member_primary_period: "\u0E2A\u0E21\u0E32\u0E0A\u0E34\u0E01\u0E04\u0E19\u0E19\u0E35\u0E49\u0E21\u0E35\u0E15\u0E33\u0E41\u0E2B\u0E19\u0E48\u0E07\u0E2B\u0E25\u0E31\u0E01\u0E43\u0E19\u0E0A\u0E48\u0E27\u0E07\u0E40\u0E27\u0E25\u0E32\u0E14\u0E31\u0E07\u0E01\u0E25\u0E48\u0E32\u0E27\u0E41\u0E25\u0E49\u0E27 \u2014 \u0E15\u0E31\u0E49\u0E07\u0E40\u0E1B\u0E47\u0E19\u0E15\u0E33\u0E41\u0E2B\u0E19\u0E48\u0E07\u0E23\u0E2D\u0E07\u0E41\u0E17\u0E19",
  ex_term_overlap: "\u0E0A\u0E48\u0E27\u0E07\u0E27\u0E31\u0E19\u0E17\u0E35\u0E48\u0E17\u0E31\u0E1A\u0E01\u0E31\u0E1A\u0E27\u0E32\u0E23\u0E30\u0E2D\u0E37\u0E48\u0E19",
  uq_academic_terms_current: "\u0E21\u0E35\u0E27\u0E32\u0E23\u0E30\u0E1B\u0E31\u0E08\u0E08\u0E38\u0E1A\u0E31\u0E19\u0E44\u0E14\u0E49\u0E40\u0E1E\u0E35\u0E22\u0E07\u0E27\u0E32\u0E23\u0E30\u0E40\u0E14\u0E35\u0E22\u0E27",
  uq_user_role_grants_live: "\u0E21\u0E35\u0E2A\u0E34\u0E17\u0E18\u0E34\u0E4C\u0E19\u0E35\u0E49\u0E43\u0E19\u0E02\u0E2D\u0E1A\u0E40\u0E02\u0E15\u0E40\u0E14\u0E35\u0E22\u0E27\u0E01\u0E31\u0E19\u0E2D\u0E22\u0E39\u0E48\u0E41\u0E25\u0E49\u0E27",
  uq_invitations_live: "\u0E2A\u0E21\u0E32\u0E0A\u0E34\u0E01\u0E19\u0E35\u0E49\u0E21\u0E35\u0E04\u0E33\u0E40\u0E0A\u0E34\u0E0D\u0E17\u0E35\u0E48\u0E23\u0E2D\u0E15\u0E2D\u0E1A\u0E23\u0E31\u0E1A\u0E2D\u0E22\u0E39\u0E48\u0E41\u0E25\u0E49\u0E27",
  chk_appointment_dates: "\u0E27\u0E31\u0E19\u0E2A\u0E34\u0E49\u0E19\u0E2A\u0E38\u0E14\u0E15\u0E49\u0E2D\u0E07\u0E2D\u0E22\u0E39\u0E48\u0E2B\u0E25\u0E31\u0E07\u0E27\u0E31\u0E19\u0E40\u0E23\u0E34\u0E48\u0E21",
  chk_term_dates: "\u0E27\u0E31\u0E19\u0E2A\u0E34\u0E49\u0E19\u0E2A\u0E38\u0E14\u0E15\u0E49\u0E2D\u0E07\u0E2D\u0E22\u0E39\u0E48\u0E2B\u0E25\u0E31\u0E07\u0E27\u0E31\u0E19\u0E40\u0E23\u0E34\u0E48\u0E21",
  chk_position_department: "\u0E15\u0E33\u0E41\u0E2B\u0E19\u0E48\u0E07\u0E23\u0E30\u0E14\u0E31\u0E1A\u0E17\u0E35\u0E48\u0E1B\u0E23\u0E36\u0E01\u0E29\u0E32/\u0E1A\u0E23\u0E34\u0E2B\u0E32\u0E23\u0E15\u0E49\u0E2D\u0E07\u0E44\u0E21\u0E48\u0E21\u0E35\u0E1D\u0E48\u0E32\u0E22 \u0E41\u0E25\u0E30\u0E15\u0E33\u0E41\u0E2B\u0E19\u0E48\u0E07\u0E2D\u0E37\u0E48\u0E19\u0E15\u0E49\u0E2D\u0E07\u0E21\u0E35\u0E1D\u0E48\u0E32\u0E22",
  faculties_code_key: "\u0E23\u0E2B\u0E31\u0E2A\u0E04\u0E13\u0E30\u0E19\u0E35\u0E49\u0E21\u0E35\u0E41\u0E25\u0E49\u0E27",
  departments_code_key: "\u0E23\u0E2B\u0E31\u0E2A\u0E1D\u0E48\u0E32\u0E22\u0E19\u0E35\u0E49\u0E21\u0E35\u0E41\u0E25\u0E49\u0E27",
  positions_code_key: "\u0E23\u0E2B\u0E31\u0E2A\u0E15\u0E33\u0E41\u0E2B\u0E19\u0E48\u0E07\u0E19\u0E35\u0E49\u0E21\u0E35\u0E41\u0E25\u0E49\u0E27",
  skills_code_key: "\u0E23\u0E2B\u0E31\u0E2A\u0E17\u0E31\u0E01\u0E29\u0E30\u0E19\u0E35\u0E49\u0E21\u0E35\u0E41\u0E25\u0E49\u0E27",
  uq_skill_category_name: "\u0E21\u0E35\u0E17\u0E31\u0E01\u0E29\u0E30\u0E0A\u0E37\u0E48\u0E2D\u0E19\u0E35\u0E49\u0E43\u0E19\u0E2B\u0E21\u0E27\u0E14\u0E19\u0E35\u0E49\u0E41\u0E25\u0E49\u0E27",
  academic_terms_code_key: "\u0E23\u0E2B\u0E31\u0E2A\u0E27\u0E32\u0E23\u0E30\u0E19\u0E35\u0E49\u0E21\u0E35\u0E41\u0E25\u0E49\u0E27"
};
function toApiError(err) {
  if (err instanceof ApiError) return err;
  if (err instanceof HttpError) {
    const code = err.status === 401 ? "UNAUTHENTICATED" : err.status === 403 ? "FORBIDDEN" : err.status === 404 ? "NOT_FOUND" : "ERROR";
    return new ApiError(err.status, code, err.message);
  }
  const pg = err;
  const mapped = pg?.code ? PG_MAP[pg.code] : void 0;
  if (mapped) {
    const [status, code, generic] = mapped;
    const constraint = pg.constraint_name ?? pg.constraint;
    const own = generic === null && pg.message && !/^(permission denied|new row violates)/i.test(pg.message);
    const message = constraint && CONSTRAINT_HINT[constraint] || (own ? pg.message : generic) || (status === 403 ? "\u0E04\u0E38\u0E13\u0E44\u0E21\u0E48\u0E21\u0E35\u0E2A\u0E34\u0E17\u0E18\u0E34\u0E4C\u0E17\u0E33\u0E23\u0E32\u0E22\u0E01\u0E32\u0E23\u0E19\u0E35\u0E49" : "\u0E40\u0E01\u0E34\u0E14\u0E02\u0E49\u0E2D\u0E1C\u0E34\u0E14\u0E1E\u0E25\u0E32\u0E14");
    return new ApiError(status, code, message);
  }
  return new ApiError(500, "INTERNAL", "\u0E40\u0E01\u0E34\u0E14\u0E02\u0E49\u0E2D\u0E1C\u0E34\u0E14\u0E1E\u0E25\u0E32\u0E14\u0E20\u0E32\u0E22\u0E43\u0E19\u0E23\u0E30\u0E1A\u0E1A \u0E01\u0E23\u0E38\u0E13\u0E32\u0E25\u0E2D\u0E07\u0E43\u0E2B\u0E21\u0E48\u0E20\u0E32\u0E22\u0E2B\u0E25\u0E31\u0E07");
}
async function recordDenied(req, code) {
  try {
    const actor = req.identity?.id ?? null;
    const exists = actor ? (await sql`select 1 from auth.users where id = ${actor}`).length > 0 : false;
    await sql`
      insert into public.audit_logs (actor_user_id, action, entity_type, outcome, request_id, metadata)
      values (${exists ? actor : null}, 'access.denied', 'route', 'DENIED', ${req.requestId ?? "unknown"},
              ${sql.json({ method: req.method, route: (req.baseUrl + (req.route?.path ?? "")).slice(0, 120), code })})`;
  } catch {
  }
}
function errorHandler(err, req, res, _next) {
  const apiError = toApiError(err);
  if (apiError.status >= 500) {
    console.error(`[${req.requestId}] ${req.method} ${req.baseUrl}${req.route?.path ?? ""}:`, err?.message);
  }
  if (apiError.status === 403) void recordDenied(req, apiError.code);
  res.status(apiError.status).json({
    error: { code: apiError.code, message: apiError.message, fieldErrors: apiError.fieldErrors },
    requestId: req.requestId
  });
}
var buckets = /* @__PURE__ */ new Map();
function rateLimit(bucket, max, windowMs) {
  return (req, _res, next) => {
    const key = `${bucket}:${req.identity?.id ? `u:${req.identity.id}` : `ip:${req.ip}`}`;
    const now = Date.now();
    const entry = buckets.get(key);
    if (!entry || entry.reset < now) {
      buckets.set(key, { count: 1, reset: now + windowMs });
      return next();
    }
    entry.count++;
    if (entry.count > max) return next(new ApiError(429, "RATE_LIMITED", "\u0E2A\u0E48\u0E07\u0E04\u0E33\u0E02\u0E2D\u0E1A\u0E48\u0E2D\u0E22\u0E40\u0E01\u0E34\u0E19\u0E44\u0E1B \u0E01\u0E23\u0E38\u0E13\u0E32\u0E23\u0E2D\u0E2A\u0E31\u0E01\u0E04\u0E23\u0E39\u0E48"));
    next();
  };
}
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
}, 6e4).unref();
var jb = (value) => sql.json(value);

// server/p1/dev.ts
import { Router } from "express";
import { SignJWT } from "jose";
function localAuthAllowed(isProduction) {
  return env.localAuth && !isProduction && process.env.NODE_ENV !== "production" && /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(env.databaseUrl) && env.supabaseJwtSecret.length >= 32;
}
var devAuth = Router();
devAuth.get(
  "/dev/users",
  h(async (_req, res) => {
    const rows = await sql`
      select u.id, u.email, ua.status, m.first_name_th, m.last_name_th, m.nickname
      from auth.users u
      left join public.user_accounts ua on ua.user_id = u.id
      left join public.members m on m.id = ua.member_id
      order by u.email`;
    ok(res, rows);
  })
);
devAuth.post(
  "/dev/login",
  h(async (req, res) => {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    let [user] = await sql`select id, email from auth.users where lower(email) = ${email}`;
    if (!user && req.body?.create === true && /^[a-z0-9._+-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.test$/.test(email)) {
      [user] = await sql`insert into auth.users (id, email, email_confirmed_at) values (gen_random_uuid(), ${email}, now()) returning id, email`;
    }
    if (!user) throw new ApiError(404, "NOT_FOUND", "\u0E44\u0E21\u0E48\u0E1E\u0E1A\u0E1C\u0E39\u0E49\u0E43\u0E0A\u0E49\u0E17\u0E14\u0E2A\u0E2D\u0E1A\u0E19\u0E35\u0E49");
    const now = Math.floor(Date.now() / 1e3);
    const expiresIn = 12 * 3600;
    const userMetadata = { email_verified: true, full_name: user.email.split("@")[0] };
    const token = await new SignJWT({
      email: user.email,
      role: "authenticated",
      aal: "aal1",
      is_anonymous: false,
      user_metadata: userMetadata,
      app_metadata: { provider: "local", providers: ["local"] }
    }).setProtectedHeader({ alg: "HS256", typ: "JWT" }).setSubject(user.id).setIssuer(`${env.supabaseUrl}/auth/v1`).setAudience("authenticated").setIssuedAt(now).setExpirationTime(now + expiresIn).sign(new TextEncoder().encode(env.supabaseJwtSecret));
    ok(res, {
      access_token: token,
      token_type: "bearer",
      expires_in: expiresIn,
      expires_at: now + expiresIn,
      refresh_token: "local-dev-no-refresh",
      user: {
        id: user.id,
        aud: "authenticated",
        role: "authenticated",
        email: user.email,
        email_confirmed_at: (/* @__PURE__ */ new Date()).toISOString(),
        app_metadata: { provider: "local", providers: ["local"] },
        user_metadata: userMetadata,
        identities: [],
        created_at: (/* @__PURE__ */ new Date()).toISOString()
      }
    });
  })
);

// server/p1/routes/admin.ts
import { Router as Router2 } from "express";

// src/shared/p1.ts
var MEMBER_TYPES = ["STUDENT", "FACULTY_ADVISOR", "ALUMNI_ADVISOR", "ALUMNI", "OTHER"];
var MEMBER_STATUSES = ["ACTIVE", "INACTIVE", "ALUMNI", "RESIGNED", "ARCHIVED"];
var ACCOUNT_STATUSES = ["PENDING", "ACTIVE", "BLOCKED", "REVOKED"];
var TIERS = ["ADVISOR", "EXECUTIVE", "HEAD", "DEPUTY_HEAD", "SENIOR_ASSOCIATE", "ASSOCIATE"];
var DEGREE_LEVELS = ["BACHELOR", "MASTER", "DOCTORATE", "OTHER"];
var VISIBILITIES = ["PRIVATE", "DIRECTORY"];
var CONTACT_VISIBILITIES = ["PRIVATE", "DEPARTMENT", "DIRECTORY"];
var CONTACT_KINDS = [
  "KKU_EMAIL",
  "PERSONAL_EMAIL",
  "PHONE",
  "LINE",
  "INSTAGRAM",
  "FACEBOOK",
  "DISCORD",
  "LINKEDIN",
  "GITHUB",
  "PORTFOLIO"
];
var ROLE_CODES = [
  "SUPER_ADMIN",
  "EXECUTIVE",
  "MEMBER_ADMIN",
  "DEPARTMENT_HEAD",
  "CORE_MEMBER",
  "ADVISOR",
  "ALUMNI"
];
var SCOPE_TYPES = ["ORGANIZATION", "TERM", "DEPARTMENT"];
var PROFILE_TEXT_FIELDS = {
  about_me: 2e3,
  personal_motto: 300,
  personal_vision: 2e3,
  club_vision: 2e3,
  interests: 2e3,
  experience: 3e3,
  achievements: 3e3,
  development_goals: 2e3,
  working_preferences: 1e3
};
var LABEL = {
  memberType: {
    STUDENT: "\u0E19\u0E31\u0E01\u0E28\u0E36\u0E01\u0E29\u0E32",
    FACULTY_ADVISOR: "\u0E2D\u0E32\u0E08\u0E32\u0E23\u0E22\u0E4C\u0E17\u0E35\u0E48\u0E1B\u0E23\u0E36\u0E01\u0E29\u0E32",
    ALUMNI_ADVISOR: "\u0E23\u0E38\u0E48\u0E19\u0E1E\u0E35\u0E48\u0E17\u0E35\u0E48\u0E1B\u0E23\u0E36\u0E01\u0E29\u0E32",
    ALUMNI: "\u0E28\u0E34\u0E29\u0E22\u0E4C\u0E40\u0E01\u0E48\u0E32",
    OTHER: "\u0E2D\u0E37\u0E48\u0E19 \u0E46"
  },
  memberStatus: {
    ACTIVE: "\u0E1B\u0E0F\u0E34\u0E1A\u0E31\u0E15\u0E34\u0E07\u0E32\u0E19",
    INACTIVE: "\u0E1E\u0E31\u0E01\u0E01\u0E32\u0E23\u0E1B\u0E0F\u0E34\u0E1A\u0E31\u0E15\u0E34\u0E07\u0E32\u0E19",
    ALUMNI: "\u0E28\u0E34\u0E29\u0E22\u0E4C\u0E40\u0E01\u0E48\u0E32",
    RESIGNED: "\u0E25\u0E32\u0E2D\u0E2D\u0E01",
    ARCHIVED: "\u0E40\u0E01\u0E47\u0E1A\u0E1B\u0E23\u0E30\u0E27\u0E31\u0E15\u0E34"
  },
  accountStatus: {
    PENDING: "\u0E23\u0E2D\u0E2D\u0E19\u0E38\u0E21\u0E31\u0E15\u0E34/\u0E40\u0E0A\u0E37\u0E48\u0E2D\u0E21\u0E1A\u0E31\u0E0D\u0E0A\u0E35",
    ACTIVE: "\u0E43\u0E0A\u0E49\u0E07\u0E32\u0E19\u0E44\u0E14\u0E49",
    BLOCKED: "\u0E23\u0E30\u0E07\u0E31\u0E1A\u0E0A\u0E31\u0E48\u0E27\u0E04\u0E23\u0E32\u0E27",
    REVOKED: "\u0E40\u0E1E\u0E34\u0E01\u0E16\u0E2D\u0E19\u0E41\u0E25\u0E49\u0E27"
  },
  termStatus: { DRAFT: "\u0E23\u0E48\u0E32\u0E07", CURRENT: "\u0E27\u0E32\u0E23\u0E30\u0E1B\u0E31\u0E08\u0E08\u0E38\u0E1A\u0E31\u0E19", CLOSED: "\u0E1B\u0E34\u0E14\u0E41\u0E25\u0E49\u0E27" },
  appointmentStatus: {
    PLANNED: "\u0E23\u0E2D\u0E2D\u0E19\u0E38\u0E21\u0E31\u0E15\u0E34",
    ACTIVE: "\u0E21\u0E35\u0E1C\u0E25",
    CLOSED: "\u0E2A\u0E34\u0E49\u0E19\u0E2A\u0E38\u0E14\u0E41\u0E25\u0E49\u0E27",
    CANCELLED: "\u0E22\u0E01\u0E40\u0E25\u0E34\u0E01"
  },
  tier: {
    ADVISOR: "\u0E17\u0E35\u0E48\u0E1B\u0E23\u0E36\u0E01\u0E29\u0E32",
    EXECUTIVE: "\u0E04\u0E13\u0E30\u0E01\u0E23\u0E23\u0E21\u0E01\u0E32\u0E23\u0E1A\u0E23\u0E34\u0E2B\u0E32\u0E23",
    HEAD: "\u0E2B\u0E31\u0E27\u0E2B\u0E19\u0E49\u0E32\u0E1D\u0E48\u0E32\u0E22",
    DEPUTY_HEAD: "\u0E23\u0E2D\u0E07\u0E2B\u0E31\u0E27\u0E2B\u0E19\u0E49\u0E32\u0E1D\u0E48\u0E32\u0E22",
    SENIOR_ASSOCIATE: "\u0E2A\u0E21\u0E32\u0E0A\u0E34\u0E01\u0E2D\u0E32\u0E27\u0E38\u0E42\u0E2A",
    ASSOCIATE: "\u0E2A\u0E21\u0E32\u0E0A\u0E34\u0E01"
  },
  degree: { BACHELOR: "\u0E1B\u0E23\u0E34\u0E0D\u0E0D\u0E32\u0E15\u0E23\u0E35", MASTER: "\u0E1B\u0E23\u0E34\u0E0D\u0E0D\u0E32\u0E42\u0E17", DOCTORATE: "\u0E1B\u0E23\u0E34\u0E0D\u0E0D\u0E32\u0E40\u0E2D\u0E01", OTHER: "\u0E2D\u0E37\u0E48\u0E19 \u0E46" },
  visibility: { PRIVATE: "\u0E40\u0E09\u0E1E\u0E32\u0E30\u0E09\u0E31\u0E19\u0E41\u0E25\u0E30\u0E1C\u0E39\u0E49\u0E14\u0E39\u0E41\u0E25", DIRECTORY: "\u0E2A\u0E21\u0E32\u0E0A\u0E34\u0E01\u0E20\u0E32\u0E22\u0E43\u0E19\u0E40\u0E2B\u0E47\u0E19\u0E44\u0E14\u0E49" },
  contactVisibility: {
    PRIVATE: "\u0E2A\u0E48\u0E27\u0E19\u0E15\u0E31\u0E27 (\u0E09\u0E31\u0E19\u0E41\u0E25\u0E30\u0E1C\u0E39\u0E49\u0E14\u0E39\u0E41\u0E25\u0E17\u0E35\u0E48\u0E44\u0E14\u0E49\u0E23\u0E31\u0E1A\u0E2A\u0E34\u0E17\u0E18\u0E34\u0E4C)",
    DEPARTMENT: "\u0E04\u0E19\u0E43\u0E19\u0E1D\u0E48\u0E32\u0E22\u0E40\u0E14\u0E35\u0E22\u0E27\u0E01\u0E31\u0E19",
    DIRECTORY: "\u0E2A\u0E21\u0E32\u0E0A\u0E34\u0E01\u0E20\u0E32\u0E22\u0E43\u0E19\u0E17\u0E31\u0E49\u0E07\u0E2B\u0E21\u0E14"
  },
  contactKind: {
    KKU_EMAIL: "\u0E2D\u0E35\u0E40\u0E21\u0E25 KKU",
    PERSONAL_EMAIL: "\u0E2D\u0E35\u0E40\u0E21\u0E25\u0E2A\u0E48\u0E27\u0E19\u0E15\u0E31\u0E27",
    PHONE: "\u0E42\u0E17\u0E23\u0E28\u0E31\u0E1E\u0E17\u0E4C",
    LINE: "LINE ID",
    INSTAGRAM: "Instagram",
    FACEBOOK: "Facebook",
    DISCORD: "Discord",
    LINKEDIN: "LinkedIn",
    GITHUB: "GitHub",
    PORTFOLIO: "Portfolio"
  },
  role: {
    SUPER_ADMIN: "\u0E1C\u0E39\u0E49\u0E14\u0E39\u0E41\u0E25\u0E23\u0E30\u0E1A\u0E1A\u0E2A\u0E39\u0E07\u0E2A\u0E38\u0E14",
    EXECUTIVE: "\u0E04\u0E13\u0E30\u0E01\u0E23\u0E23\u0E21\u0E01\u0E32\u0E23\u0E1A\u0E23\u0E34\u0E2B\u0E32\u0E23",
    MEMBER_ADMIN: "\u0E1C\u0E39\u0E49\u0E14\u0E39\u0E41\u0E25\u0E17\u0E30\u0E40\u0E1A\u0E35\u0E22\u0E19\u0E2A\u0E21\u0E32\u0E0A\u0E34\u0E01",
    DEPARTMENT_HEAD: "\u0E2B\u0E31\u0E27\u0E2B\u0E19\u0E49\u0E32\u0E1D\u0E48\u0E32\u0E22",
    CORE_MEMBER: "\u0E2A\u0E21\u0E32\u0E0A\u0E34\u0E01\u0E04\u0E13\u0E30\u0E17\u0E33\u0E07\u0E32\u0E19",
    ADVISOR: "\u0E17\u0E35\u0E48\u0E1B\u0E23\u0E36\u0E01\u0E29\u0E32",
    ALUMNI: "\u0E28\u0E34\u0E29\u0E22\u0E4C\u0E40\u0E01\u0E48\u0E32"
  },
  scope: { ORGANIZATION: "\u0E17\u0E31\u0E49\u0E07\u0E2D\u0E07\u0E04\u0E4C\u0E01\u0E23", TERM: "\u0E17\u0E31\u0E49\u0E07\u0E27\u0E32\u0E23\u0E30", DEPARTMENT: "\u0E40\u0E09\u0E1E\u0E32\u0E30\u0E1D\u0E48\u0E32\u0E22" },
  proficiency: ["", "\u0E40\u0E23\u0E34\u0E48\u0E21\u0E15\u0E49\u0E19", "\u0E1E\u0E37\u0E49\u0E19\u0E10\u0E32\u0E19", "\u0E1B\u0E32\u0E19\u0E01\u0E25\u0E32\u0E07", "\u0E02\u0E31\u0E49\u0E19\u0E2A\u0E39\u0E07", "\u0E40\u0E0A\u0E35\u0E48\u0E22\u0E27\u0E0A\u0E32\u0E0D"],
  profileText: {
    about_me: "\u0E40\u0E01\u0E35\u0E48\u0E22\u0E27\u0E01\u0E31\u0E1A\u0E09\u0E31\u0E19",
    personal_motto: "\u0E04\u0E15\u0E34\u0E1B\u0E23\u0E30\u0E08\u0E33\u0E15\u0E31\u0E27",
    personal_vision: "\u0E27\u0E34\u0E2A\u0E31\u0E22\u0E17\u0E31\u0E28\u0E19\u0E4C\u0E2A\u0E48\u0E27\u0E19\u0E15\u0E31\u0E27",
    club_vision: "\u0E27\u0E34\u0E2A\u0E31\u0E22\u0E17\u0E31\u0E28\u0E19\u0E4C\u0E15\u0E48\u0E2D\u0E0A\u0E21\u0E23\u0E21",
    interests: "\u0E04\u0E27\u0E32\u0E21\u0E2A\u0E19\u0E43\u0E08",
    experience: "\u0E1B\u0E23\u0E30\u0E2A\u0E1A\u0E01\u0E32\u0E23\u0E13\u0E4C",
    achievements: "\u0E1C\u0E25\u0E07\u0E32\u0E19",
    development_goals: "\u0E40\u0E1B\u0E49\u0E32\u0E2B\u0E21\u0E32\u0E22\u0E01\u0E32\u0E23\u0E1E\u0E31\u0E12\u0E19\u0E32",
    working_preferences: "\u0E23\u0E39\u0E1B\u0E41\u0E1A\u0E1A\u0E01\u0E32\u0E23\u0E17\u0E33\u0E07\u0E32\u0E19\u0E17\u0E35\u0E48\u0E16\u0E19\u0E31\u0E14"
  },
  missing: {
    photo: "\u0E23\u0E39\u0E1B\u0E42\u0E1B\u0E23\u0E44\u0E1F\u0E25\u0E4C",
    nickname: "\u0E0A\u0E37\u0E48\u0E2D\u0E40\u0E25\u0E48\u0E19",
    faculty: "\u0E04\u0E13\u0E30",
    major: "\u0E2A\u0E32\u0E02\u0E32",
    year_of_study: "\u0E0A\u0E31\u0E49\u0E19\u0E1B\u0E35",
    personal_motto: "\u0E04\u0E15\u0E34\u0E1B\u0E23\u0E30\u0E08\u0E33\u0E15\u0E31\u0E27",
    personal_vision: "\u0E27\u0E34\u0E2A\u0E31\u0E22\u0E17\u0E31\u0E28\u0E19\u0E4C\u0E2A\u0E48\u0E27\u0E19\u0E15\u0E31\u0E27",
    club_vision: "\u0E27\u0E34\u0E2A\u0E31\u0E22\u0E17\u0E31\u0E28\u0E19\u0E4C\u0E15\u0E48\u0E2D\u0E0A\u0E21\u0E23\u0E21",
    about_me: "\u0E40\u0E01\u0E35\u0E48\u0E22\u0E27\u0E01\u0E31\u0E1A\u0E09\u0E31\u0E19",
    contacts: "\u0E0A\u0E48\u0E2D\u0E07\u0E17\u0E32\u0E07\u0E15\u0E34\u0E14\u0E15\u0E48\u0E2D",
    skills: "\u0E04\u0E27\u0E32\u0E21\u0E16\u0E19\u0E31\u0E14"
  }
};
var CONTACT_RULES = {
  KKU_EMAIL: [/^[a-z0-9._%+_-]+@([a-z0-9-]+\.)*(kku\.ac\.th|kkumail\.com)$/i],
  PERSONAL_EMAIL: [/^[a-z0-9._%+_-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i],
  PHONE: [/^\+?[0-9][0-9-]{5,19}$/],
  LINE: [/^@?[A-Za-z0-9._-]{1,50}$/, /^https:\/\/line\.me\/[A-Za-z0-9/._~?=%-]+$/],
  INSTAGRAM: [/^@?[A-Za-z0-9._]{1,30}$/, /^https:\/\/(www\.)?instagram\.com\/[A-Za-z0-9._]{1,30}\/?$/],
  FACEBOOK: [/^[A-Za-z0-9.]{3,50}$/, /^https:\/\/(www\.|m\.)?facebook\.com\/[A-Za-z0-9./?=_%-]+$/],
  DISCORD: [/^[A-Za-z0-9_.]{2,32}(#[0-9]{4})?$/],
  LINKEDIN: [/^https:\/\/([a-z]{2,3}\.)?linkedin\.com\/(in|company)\/[A-Za-z0-9_%-]+\/?$/],
  GITHUB: [/^[A-Za-z0-9-]{1,39}$/, /^https:\/\/github\.com\/[A-Za-z0-9-]{1,39}\/?$/],
  PORTFOLIO: [/^https:\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}(\/[A-Za-z0-9/._~?#=&%+-]*)?$/]
};
function isValidContact(kind, value) {
  if (value !== value.trim() || value.length < 1 || value.length > 500 || /\s/.test(value)) return false;
  return CONTACT_RULES[kind].some((re) => re.test(value));
}
function escapeCell(value) {
  if (value === null || value === void 0) return "";
  const s = String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}
var AUDIT_ENTITY_TYPES = [
  { value: "user_account", label: "\u0E1A\u0E31\u0E0D\u0E0A\u0E35\u0E1C\u0E39\u0E49\u0E43\u0E0A\u0E49" },
  { value: "invitation", label: "\u0E04\u0E33\u0E40\u0E0A\u0E34\u0E0D" },
  { value: "user_role_grant", label: "\u0E01\u0E32\u0E23\u0E21\u0E2D\u0E1A\u0E1A\u0E17\u0E1A\u0E32\u0E17" },
  { value: "member", label: "\u0E2A\u0E21\u0E32\u0E0A\u0E34\u0E01" },
  { value: "member_appointment", label: "\u0E01\u0E32\u0E23\u0E41\u0E15\u0E48\u0E07\u0E15\u0E31\u0E49\u0E07" },
  { value: "academic_term", label: "\u0E27\u0E32\u0E23\u0E30" },
  { value: "department", label: "\u0E1D\u0E48\u0E32\u0E22" },
  { value: "position", label: "\u0E15\u0E33\u0E41\u0E2B\u0E19\u0E48\u0E07" },
  { value: "faculty", label: "\u0E04\u0E13\u0E30" },
  { value: "major", label: "\u0E2A\u0E32\u0E02\u0E32" },
  { value: "skill", label: "\u0E17\u0E31\u0E01\u0E29\u0E30" },
  { value: "skill_category", label: "\u0E2B\u0E21\u0E27\u0E14\u0E17\u0E31\u0E01\u0E29\u0E30" },
  { value: "import_job", label: "\u0E07\u0E32\u0E19\u0E19\u0E33\u0E40\u0E02\u0E49\u0E32" },
  { value: "notification_broadcast", label: "\u0E1B\u0E23\u0E30\u0E01\u0E32\u0E28\u0E41\u0E08\u0E49\u0E07\u0E40\u0E15\u0E37\u0E2D\u0E19" },
  { value: "push_subscription", label: "\u0E2D\u0E38\u0E1B\u0E01\u0E23\u0E13\u0E4C\u0E23\u0E31\u0E1A\u0E41\u0E08\u0E49\u0E07\u0E40\u0E15\u0E37\u0E2D\u0E19" },
  { value: "route", label: "\u0E40\u0E2A\u0E49\u0E19\u0E17\u0E32\u0E07 API" }
];
var AUDIT_ENTITY_LABEL = Object.fromEntries(AUDIT_ENTITY_TYPES.map((e) => [e.value, e.label]));

// server/p1/input.ts
var UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
function isCalendarDate(v) {
  if (!DATE_RE.test(v)) return false;
  const d = /* @__PURE__ */ new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}
var CONTROL_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
function isUuid(v) {
  return typeof v === "string" && UUID_RE.test(v);
}
function uuidParam(v) {
  if (!isUuid(v)) throw new ApiError(404, "NOT_FOUND", "\u0E44\u0E21\u0E48\u0E1E\u0E1A\u0E23\u0E32\u0E22\u0E01\u0E32\u0E23");
  return v;
}
var Input = class _Input {
  constructor(body) {
    this.body = body;
    this.errors = {};
    this.out = {};
  }
  static from(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw new ApiError(400, "VALIDATION", "\u0E23\u0E39\u0E1B\u0E41\u0E1A\u0E1A\u0E04\u0E33\u0E02\u0E2D\u0E44\u0E21\u0E48\u0E16\u0E39\u0E01\u0E15\u0E49\u0E2D\u0E07");
    }
    return new _Input(raw);
  }
  has(key) {
    return Object.prototype.hasOwnProperty.call(this.body, key);
  }
  raw(key) {
    return this.body[key];
  }
  fail(key, message) {
    if (!this.errors[key]) this.errors[key] = message;
  }
  str(key) {
    const v = this.body[key];
    if (v === void 0) return void 0;
    if (v === null) return null;
    if (typeof v !== "string" && typeof v !== "number") {
      this.fail(key, "\u0E23\u0E39\u0E1B\u0E41\u0E1A\u0E1A\u0E44\u0E21\u0E48\u0E16\u0E39\u0E01\u0E15\u0E49\u0E2D\u0E07");
      return void 0;
    }
    const s = String(v).trim();
    if (CONTROL_RE.test(s)) {
      this.fail(key, "\u0E21\u0E35\u0E2D\u0E31\u0E01\u0E02\u0E23\u0E30\u0E17\u0E35\u0E48\u0E44\u0E21\u0E48\u0E2D\u0E19\u0E38\u0E0D\u0E32\u0E15");
      return void 0;
    }
    return s === "" ? null : s;
  }
  /** Text field. `outKey` defaults to the snake_case of key. */
  text(key, opts) {
    const out = opts.out ?? snake(key);
    const v = this.str(key);
    if (v === void 0) {
      if (opts.required && !this.errors[key]) this.fail(key, "\u0E08\u0E33\u0E40\u0E1B\u0E47\u0E19\u0E15\u0E49\u0E2D\u0E07\u0E01\u0E23\u0E2D\u0E01");
      return;
    }
    if (v === null) {
      if (opts.required) this.fail(key, "\u0E08\u0E33\u0E40\u0E1B\u0E47\u0E19\u0E15\u0E49\u0E2D\u0E07\u0E01\u0E23\u0E2D\u0E01");
      else this.out[out] = null;
      return;
    }
    if (v.length > opts.max) return this.fail(key, `\u0E22\u0E32\u0E27\u0E44\u0E14\u0E49\u0E44\u0E21\u0E48\u0E40\u0E01\u0E34\u0E19 ${opts.max} \u0E15\u0E31\u0E27\u0E2D\u0E31\u0E01\u0E29\u0E23`);
    if (opts.pattern && !opts.pattern.test(v)) return this.fail(key, opts.patternMessage ?? "\u0E23\u0E39\u0E1B\u0E41\u0E1A\u0E1A\u0E44\u0E21\u0E48\u0E16\u0E39\u0E01\u0E15\u0E49\u0E2D\u0E07");
    this.out[out] = v;
  }
  oneOf(key, allowed, opts = {}) {
    const out = opts.out ?? snake(key);
    const v = this.str(key);
    if (v === void 0 || v === null) {
      if (opts.required) this.fail(key, "\u0E01\u0E23\u0E38\u0E13\u0E32\u0E40\u0E25\u0E37\u0E2D\u0E01");
      else if (v === null) this.out[out] = null;
      return;
    }
    if (!allowed.includes(v)) return this.fail(key, "\u0E04\u0E48\u0E32\u0E17\u0E35\u0E48\u0E40\u0E25\u0E37\u0E2D\u0E01\u0E44\u0E21\u0E48\u0E16\u0E39\u0E01\u0E15\u0E49\u0E2D\u0E07");
    this.out[out] = v;
  }
  uuid(key, opts = {}) {
    const out = opts.out ?? snake(key);
    const v = this.str(key);
    if (v === void 0 || v === null) {
      if (opts.required) this.fail(key, "\u0E01\u0E23\u0E38\u0E13\u0E32\u0E40\u0E25\u0E37\u0E2D\u0E01");
      else if (v === null) this.out[out] = null;
      return;
    }
    if (!UUID_RE.test(v)) return this.fail(key, "\u0E04\u0E48\u0E32\u0E17\u0E35\u0E48\u0E40\u0E25\u0E37\u0E2D\u0E01\u0E44\u0E21\u0E48\u0E16\u0E39\u0E01\u0E15\u0E49\u0E2D\u0E07");
    this.out[out] = v;
  }
  date(key, opts = {}) {
    const out = opts.out ?? snake(key);
    const v = this.str(key);
    if (v === void 0 || v === null) {
      if (opts.required) this.fail(key, "\u0E01\u0E23\u0E38\u0E13\u0E32\u0E23\u0E30\u0E1A\u0E38\u0E27\u0E31\u0E19\u0E17\u0E35\u0E48");
      else if (v === null) this.out[out] = null;
      return;
    }
    if (!isCalendarDate(v)) return this.fail(key, "\u0E27\u0E31\u0E19\u0E17\u0E35\u0E48\u0E44\u0E21\u0E48\u0E16\u0E39\u0E01\u0E15\u0E49\u0E2D\u0E07");
    this.out[out] = v;
  }
  int(key, opts) {
    const out = opts.out ?? snake(key);
    const raw = this.body[key];
    if (raw === void 0 || raw === null || raw === "") {
      if (opts.required) this.fail(key, "\u0E08\u0E33\u0E40\u0E1B\u0E47\u0E19\u0E15\u0E49\u0E2D\u0E07\u0E01\u0E23\u0E2D\u0E01");
      else if (raw !== void 0) this.out[out] = null;
      return;
    }
    const n = Number(raw);
    if (!Number.isInteger(n) || n < opts.min || n > opts.max) return this.fail(key, `\u0E15\u0E49\u0E2D\u0E07\u0E40\u0E1B\u0E47\u0E19\u0E08\u0E33\u0E19\u0E27\u0E19\u0E40\u0E15\u0E47\u0E21 ${opts.min}\u2013${opts.max}`);
    this.out[out] = n;
  }
  num(key, opts) {
    const out = opts.out ?? snake(key);
    const raw = this.body[key];
    if (raw === void 0) return;
    if (raw === null || raw === "") {
      this.out[out] = null;
      return;
    }
    const n = Number(raw);
    if (!Number.isFinite(n) || n < opts.min || n > opts.max) return this.fail(key, `\u0E15\u0E49\u0E2D\u0E07\u0E40\u0E1B\u0E47\u0E19\u0E15\u0E31\u0E27\u0E40\u0E25\u0E02 ${opts.min}\u2013${opts.max}`);
    this.out[out] = Math.round(n * 10) / 10;
  }
  bool(key, out = snake(key)) {
    const v = this.body[key];
    if (v === void 0) return;
    if (typeof v !== "boolean") return this.fail(key, "\u0E23\u0E39\u0E1B\u0E41\u0E1A\u0E1A\u0E44\u0E21\u0E48\u0E16\u0E39\u0E01\u0E15\u0E49\u0E2D\u0E07");
    this.out[out] = v;
  }
  httpsUrl(key, opts) {
    this.text(key, { max: opts.max, out: opts.out, pattern: /^https:\/\/[^\s]{4,}$/, patternMessage: "\u0E15\u0E49\u0E2D\u0E07\u0E40\u0E1B\u0E47\u0E19\u0E25\u0E34\u0E07\u0E01\u0E4C\u0E17\u0E35\u0E48\u0E02\u0E36\u0E49\u0E19\u0E15\u0E49\u0E19\u0E14\u0E49\u0E27\u0E22 https://" });
  }
  version(key = "version") {
    const n = Number(this.body[key]);
    if (!Number.isInteger(n) || n < 1) {
      this.fail(key, "\u0E44\u0E21\u0E48\u0E1E\u0E1A\u0E40\u0E27\u0E2D\u0E23\u0E4C\u0E0A\u0E31\u0E19\u0E02\u0E2D\u0E07\u0E02\u0E49\u0E2D\u0E21\u0E39\u0E25 \u0E01\u0E23\u0E38\u0E13\u0E32\u0E42\u0E2B\u0E25\u0E14\u0E2B\u0E19\u0E49\u0E32\u0E43\u0E2B\u0E21\u0E48");
      return 0;
    }
    return n;
  }
  /** Throws 400 with every field error collected so far. */
  done() {
    if (Object.keys(this.errors).length) {
      throw new ApiError(400, "VALIDATION", "\u0E01\u0E23\u0E38\u0E13\u0E32\u0E15\u0E23\u0E27\u0E08\u0E2A\u0E2D\u0E1A\u0E02\u0E49\u0E2D\u0E21\u0E39\u0E25\u0E17\u0E35\u0E48\u0E01\u0E23\u0E2D\u0E01", this.errors);
    }
    return this.out;
  }
};
function snake(key) {
  return key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
}
function q(query, key, max = 100) {
  const v = query[key];
  if (typeof v !== "string") return null;
  const s = v.trim();
  return s && s.length <= max && !CONTROL_RE.test(s) ? s : null;
}
function qInt(query, key, min, max, fallback) {
  const n = Number(q(query, key, 12));
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}
function qUuid(query, key) {
  const v = q(query, key, 40);
  return v && UUID_RE.test(v) ? v : null;
}
function qDate(query, key) {
  const v = q(query, key, 10);
  return v && isCalendarDate(v) ? v : null;
}

// server/p1/routes/admin.ts
var admin = Router2();
async function need(tx, code) {
  const [{ allowed }] = await tx`select app.has_perm(${code}) as allowed`;
  if (!allowed) throw new ApiError(403, "FORBIDDEN", "\u0E04\u0E38\u0E13\u0E44\u0E21\u0E48\u0E21\u0E35\u0E2A\u0E34\u0E17\u0E18\u0E34\u0E4C\u0E14\u0E39\u0E02\u0E49\u0E2D\u0E21\u0E39\u0E25\u0E19\u0E35\u0E49");
}
admin.get(
  "/admin/accounts",
  h(async (req, res) => {
    const query = req.query;
    const status = q(query, "status", 10);
    const search = q(query, "q", 100)?.toLowerCase() ?? null;
    const data = await withActor(req, async (tx) => {
      await need(tx, "accounts.manage");
      const rows = await tx`
        select ua.user_id, ua.email_normalized as email, ua.status, ua.member_id, ua.is_bootstrap_operator, ua.status_reason,
               ua.verified_at, ua.last_seen_at, ua.created_at, ua.version,
               m.member_code, m.first_name_th, m.last_name_th, m.nickname,
               (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'role_code', r.code, 'role_th', r.name_th,
                         'scope_type', g.scope_type, 'term_id', g.term_id, 'department_id', g.department_id,
                         'department_code', d.code, 'expires_at', g.expires_at, 'version', g.version) order by r.code), '[]'::jsonb)
                  from public.user_role_grants g join public.roles r on r.id = g.role_id
                  left join public.departments d on d.id = g.department_id
                  where g.user_id = ua.user_id and g.revoked_at is null) as grants
        from public.user_accounts ua
        left join public.members m on m.id = ua.member_id
        where true
          ${status && ACCOUNT_STATUSES.includes(status) ? tx`and ua.status = ${status}` : tx``}
          ${search ? tx`and (ua.email_normalized like ${"%" + search.replace(/[\\%_]/g, (c) => "\\" + c) + "%"}
                            or m.search_text like ${"%" + search.replace(/[\\%_]/g, (c) => "\\" + c) + "%"})` : tx``}
        order by (ua.status = 'PENDING') desc, ua.created_at desc
        limit 500`;
      return rows;
    });
    ok(res, data);
  })
);
admin.post(
  "/admin/accounts/:userId/:action",
  h(async (req, res) => {
    const userId = uuidParam(req.params.userId);
    const input = Input.from(req.body);
    input.text("reason", { max: 500, required: true });
    switch (req.params.action) {
      case "status": {
        input.oneOf("status", ["ACTIVE", "BLOCKED", "REVOKED"], { required: true });
        const b = input.done();
        await withActor(req, (tx) => tx`select app.set_account_status(${userId}, ${b.status}, ${b.reason})`);
        break;
      }
      case "link": {
        input.uuid("memberId", { required: true });
        const b = input.done();
        await withActor(req, (tx) => tx`select app.link_account(${userId}, ${b.member_id}, ${b.reason})`);
        break;
      }
      case "unlink": {
        const b = input.done();
        await withActor(req, (tx) => tx`select app.unlink_account(${userId}, ${b.reason})`);
        break;
      }
      default:
        throw new ApiError(404, "NOT_FOUND", "\u0E44\u0E21\u0E48\u0E1E\u0E1A\u0E04\u0E33\u0E2A\u0E31\u0E48\u0E07");
    }
    ok(res, { saved: true });
  })
);
admin.get(
  "/admin/invitations",
  h(async (req, res) => {
    const data = await withActor(req, async (tx) => {
      await need(tx, "invitations.manage");
      return tx`
        select i.id, i.member_id, i.invited_email_normalized as email,
               case when i.status = 'PENDING' and i.expires_at <= now() then 'EXPIRED' else i.status end as status,
               i.expires_at, i.accepted_at, i.revoked_at, i.created_at,
               m.member_code, m.first_name_th, m.last_name_th, m.nickname
        from public.invitations i left join public.members m on m.id = i.member_id
        order by i.created_at desc limit 300`;
    });
    ok(res, data);
  })
);
admin.post(
  "/admin/invitations",
  rateLimit("invite", 30, 6e4),
  h(async (req, res) => {
    const input = Input.from(req.body);
    input.uuid("memberId", { required: true });
    input.text("email", { max: 320, required: true, pattern: /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/, patternMessage: "\u0E2D\u0E35\u0E40\u0E21\u0E25\u0E44\u0E21\u0E48\u0E16\u0E39\u0E01\u0E15\u0E49\u0E2D\u0E07" });
    const b = input.done();
    const result = await withActor(req, async (tx) => {
      const [{ r }] = await tx`select app.create_invitation(${b.member_id}, ${b.email}) as r`;
      return r;
    });
    const origin = env.publicOrigin || `${req.protocol}://${req.get("host")}`;
    res.status(201);
    ok(res, { id: result.id, expiresAt: result.expiresAt, link: `${origin}/accept-invite?token=${result.token}` });
  })
);
admin.post(
  "/admin/invitations/:id/revoke",
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    const input = Input.from(req.body);
    input.text("reason", { max: 500, required: true });
    const b = input.done();
    await withActor(req, (tx) => tx`select app.revoke_invitation(${id}, ${b.reason})`);
    ok(res, { revoked: true });
  })
);
admin.get(
  "/admin/roles",
  h(async (req, res) => {
    const data = await withActor(req, async (tx) => {
      await need(tx, "roles.read");
      const roles = await tx`
        select r.id, r.code, r.name_th, r.name_en, r.description, r.is_active,
               coalesce(jsonb_agg(jsonb_build_object('code', p.code, 'scope_rule', rp.scope_rule) order by p.code)
                        filter (where p.id is not null), '[]'::jsonb) as permissions
        from public.roles r
        left join public.role_permissions rp on rp.role_id = r.id
        left join public.permissions p on p.id = rp.permission_id
        group by r.id order by r.code`;
      const permissions = await tx`select code, description from public.permissions order by code`;
      const [{ canGrant }] = await tx`select app.has_org_perm('roles.grant') as can_grant`;
      return { roles, permissions, canGrant };
    });
    ok(res, data);
  })
);
admin.get(
  "/admin/grants",
  h(async (req, res) => {
    const query = req.query;
    const userId = qUuid(query, "userId");
    const includeRevoked = query.includeRevoked === "1";
    const data = await withActor(req, async (tx) => {
      await need(tx, "roles.read");
      return tx`
        select g.id, g.user_id, ua.email_normalized as email, r.code as role_code, r.name_th as role_th,
               g.scope_type, g.term_id, t.code as term_code, g.department_id, d.code as department_code,
               g.appointment_id, g.starts_at, g.expires_at, g.revoked_at, g.reason, g.revoke_reason, g.version,
               m.first_name_th, m.last_name_th, m.nickname
        from public.user_role_grants g
        join public.roles r on r.id = g.role_id
        left join public.user_accounts ua on ua.user_id = g.user_id
        left join public.members m on m.id = ua.member_id
        left join public.academic_terms t on t.id = g.term_id
        left join public.departments d on d.id = g.department_id
        where (${includeRevoked} or g.revoked_at is null)
          ${userId ? tx`and g.user_id = ${userId}` : tx``}
        order by g.revoked_at is not null, g.created_at desc
        limit 500`;
    });
    ok(res, data);
  })
);
admin.post(
  "/admin/grants",
  h(async (req, res) => {
    const input = Input.from(req.body);
    input.uuid("userId", { required: true });
    input.oneOf("roleCode", ROLE_CODES, { required: true });
    input.oneOf("scopeType", SCOPE_TYPES, { required: true });
    input.uuid("termId");
    input.uuid("departmentId");
    input.uuid("appointmentId");
    input.text("expiresAt", { max: 40, pattern: /^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:?\d{2})?)?$/, patternMessage: "\u0E27\u0E31\u0E19\u0E40\u0E27\u0E25\u0E32\u0E44\u0E21\u0E48\u0E16\u0E39\u0E01\u0E15\u0E49\u0E2D\u0E07" });
    input.text("reason", { max: 500, required: true });
    const o = input.out;
    if (o.scope_type === "TERM" && !o.term_id) input.fail("termId", "\u0E01\u0E23\u0E38\u0E13\u0E32\u0E40\u0E25\u0E37\u0E2D\u0E01\u0E27\u0E32\u0E23\u0E30");
    if (o.scope_type === "DEPARTMENT" && (!o.term_id || !o.department_id)) input.fail("departmentId", "\u0E01\u0E23\u0E38\u0E13\u0E32\u0E40\u0E25\u0E37\u0E2D\u0E01\u0E27\u0E32\u0E23\u0E30\u0E41\u0E25\u0E30\u0E1D\u0E48\u0E32\u0E22");
    if (o.scope_type === "ORGANIZATION") {
      delete o.term_id;
      delete o.department_id;
    }
    if (o.scope_type === "TERM") delete o.department_id;
    if (typeof o.expires_at === "string") {
      const at = Date.parse(o.expires_at);
      if (Number.isNaN(at)) input.fail("expiresAt", "\u0E27\u0E31\u0E19\u0E40\u0E27\u0E25\u0E32\u0E44\u0E21\u0E48\u0E16\u0E39\u0E01\u0E15\u0E49\u0E2D\u0E07");
      else if (at <= Date.now()) input.fail("expiresAt", "\u0E27\u0E31\u0E19\u0E2B\u0E21\u0E14\u0E2D\u0E32\u0E22\u0E38\u0E15\u0E49\u0E2D\u0E07\u0E2D\u0E22\u0E39\u0E48\u0E43\u0E19\u0E2D\u0E19\u0E32\u0E04\u0E15");
    }
    const p = input.done();
    const id = await withActor(req, async (tx) => (await tx`select app.grant_role(${jb(p)}::jsonb) as id`)[0].id);
    res.status(201);
    ok(res, { id });
  })
);
admin.post(
  "/admin/grants/:id/revoke",
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    const input = Input.from(req.body);
    const v = input.version();
    input.text("reason", { max: 500, required: true });
    const b = input.done();
    await withActor(req, (tx) => tx`select app.revoke_role(${id}, ${v}, ${b.reason})`);
    ok(res, { revoked: true });
  })
);
admin.get(
  "/admin/audit-logs",
  h(async (req, res) => {
    const query = req.query;
    const action = q(query, "action", 60);
    const entityType = q(query, "entityType", 40);
    const entityId = qUuid(query, "entityId");
    const actor = qUuid(query, "actorId");
    const outcome = q(query, "outcome", 10);
    const from = qDate(query, "from");
    const to = qDate(query, "to");
    const page = qInt(query, "page", 1, 1e5, 1);
    const pageSize = qInt(query, "pageSize", 1, 100, 50);
    const rows = await withActor(req, async (tx) => {
      await need(tx, "audit.read");
      return tx`
        select l.id, l.event_at, l.actor_user_id, ua.email_normalized as actor_email, l.action, l.entity_type, l.entity_id,
               l.term_id, l.department_id, l.outcome, l.request_id, l.reason, l.metadata,
               count(*) over () as total
        from public.audit_logs l
        left join public.user_accounts ua on ua.user_id = l.actor_user_id
        where true
          ${action ? tx`and l.action like ${action.replace(/[\\%_]/g, (c) => "\\" + c) + "%"}` : tx``}
          ${entityType ? tx`and l.entity_type = ${entityType}` : tx``}
          ${entityId ? tx`and l.entity_id = ${entityId}` : tx``}
          ${actor ? tx`and l.actor_user_id = ${actor}` : tx``}
          ${outcome && ["SUCCESS", "DENIED", "FAILED"].includes(outcome) ? tx`and l.outcome = ${outcome}` : tx``}
          ${from ? tx`and l.event_at >= (${from}::date)::timestamp at time zone 'Asia/Bangkok'` : tx``}
          ${to ? tx`and l.event_at < ((${to}::date + 1)::timestamp at time zone 'Asia/Bangkok')` : tx``}
        order by l.event_at desc, l.id
        limit ${pageSize} offset ${(page - 1) * pageSize}`;
    });
    ok(
      res,
      rows.map(({ total: _t, ...r }) => r),
      { pagination: { total: Number(rows[0]?.total ?? 0), page, pageSize } }
    );
  })
);

// server/p1/routes/cards.ts
import { Router as Router3 } from "express";

// server/p1/storage.ts
import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
var PHOTO_MAX_BYTES = 2 * 1024 * 1024;
var MAX_INPUT_PIXELS = 4e7;
var OUTPUT_SIZE = 640;
function sniffImage(buf) {
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "png";
  if (buf.length >= 3 && buf[0] === 255 && buf[1] === 216 && buf[2] === 255) return "jpeg";
  if (buf.length >= 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "webp";
  return null;
}
async function normalizePhoto(buf) {
  if (buf.length === 0 || buf.length > PHOTO_MAX_BYTES) {
    throw new ApiError(400, "VALIDATION", "\u0E44\u0E1F\u0E25\u0E4C\u0E23\u0E39\u0E1B\u0E15\u0E49\u0E2D\u0E07\u0E21\u0E35\u0E02\u0E19\u0E32\u0E14\u0E44\u0E21\u0E48\u0E40\u0E01\u0E34\u0E19 2 MB");
  }
  if (!sniffImage(buf)) {
    throw new ApiError(400, "VALIDATION", "\u0E23\u0E2D\u0E07\u0E23\u0E31\u0E1A\u0E40\u0E09\u0E1E\u0E32\u0E30\u0E44\u0E1F\u0E25\u0E4C PNG, JPEG \u0E2B\u0E23\u0E37\u0E2D WebP");
  }
  const { default: sharp } = await import("sharp");
  try {
    const img = sharp(buf, { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error" });
    const meta = await img.metadata();
    if (!meta.width || !meta.height || meta.width < 64 || meta.height < 64) {
      throw new ApiError(400, "VALIDATION", "\u0E23\u0E39\u0E1B\u0E15\u0E49\u0E2D\u0E07\u0E21\u0E35\u0E02\u0E19\u0E32\u0E14\u0E2D\u0E22\u0E48\u0E32\u0E07\u0E19\u0E49\u0E2D\u0E22 64\xD764 \u0E1E\u0E34\u0E01\u0E40\u0E0B\u0E25");
    }
    return await img.rotate().resize(OUTPUT_SIZE, OUTPUT_SIZE, { fit: "cover" }).webp({ quality: 82 }).toBuffer();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, "VALIDATION", "\u0E44\u0E1F\u0E25\u0E4C\u0E23\u0E39\u0E1B\u0E40\u0E2A\u0E35\u0E22\u0E2B\u0E32\u0E22\u0E2B\u0E23\u0E37\u0E2D\u0E2D\u0E48\u0E32\u0E19\u0E44\u0E21\u0E48\u0E44\u0E14\u0E49");
  }
}
function newPhotoKey(memberId) {
  return `member-avatars/${memberId}/${randomBytes(16).toString("hex")}.webp`;
}
var KEY_RE = /^member-avatars\/[0-9a-f-]{36}\/[0-9a-f]{32}\.webp$/;
var LocalStore = class {
  constructor() {
    this.root = path.resolve(env.storageLocalDir);
  }
  file(key) {
    if (!KEY_RE.test(key)) throw new Error("bad key");
    return path.join(this.root, ...key.split("/"));
  }
  async put(key, data) {
    const f = this.file(key);
    await fs.mkdir(path.dirname(f), { recursive: true });
    await fs.writeFile(f, data, { flag: "wx" });
  }
  async get(key) {
    try {
      return await fs.readFile(this.file(key));
    } catch {
      return null;
    }
  }
  async remove(key) {
    await fs.rm(this.file(key), { force: true });
  }
};
var SupabaseStore = class {
  constructor() {
    this.base = `${env.supabaseUrl}/storage/v1/object/${env.storageBucket}`;
  }
  headers() {
    return { Authorization: `Bearer ${env.supabaseServiceRoleKey}`, apikey: env.supabaseServiceRoleKey };
  }
  objectPath(key) {
    if (!KEY_RE.test(key)) throw new Error("bad key");
    return key.replace(/^member-avatars\//, "");
  }
  async put(key, data) {
    const res = await fetch(`${this.base}/${this.objectPath(key)}`, {
      method: "POST",
      headers: { ...this.headers(), "Content-Type": "image/webp", "x-upsert": "false" },
      body: new Uint8Array(data)
    });
    if (!res.ok) throw new Error(`storage put ${res.status}`);
  }
  async get(key) {
    const res = await fetch(`${this.base}/${this.objectPath(key)}`, { headers: this.headers() });
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  }
  async remove(key) {
    await fetch(`${env.supabaseUrl}/storage/v1/object/${env.storageBucket}`, {
      method: "DELETE",
      headers: { ...this.headers(), "Content-Type": "application/json" },
      body: JSON.stringify({ prefixes: [this.objectPath(key)] })
    });
  }
};
var photoStore = env.storageDriver === "supabase" && env.supabaseServiceRoleKey ? new SupabaseStore() : new LocalStore();

// server/p1/routes/cards.ts
var cards = Router3();
var TOKEN_RE = /^[A-Za-z0-9_-]{24}$/;
var CARD_CDN_CACHE = "max-age=30, stale-while-revalidate=60";
var PHOTO_CDN_CACHE = "max-age=300, stale-while-revalidate=60";
function tokenParam(req) {
  const token = String(req.params.token ?? "");
  if (!TOKEN_RE.test(token)) throw new ApiError(404, "NOT_FOUND", "\u0E44\u0E21\u0E48\u0E1E\u0E1A\u0E1A\u0E31\u0E15\u0E23\u0E19\u0E35\u0E49 \u0E2B\u0E23\u0E37\u0E2D\u0E1A\u0E31\u0E15\u0E23\u0E16\u0E39\u0E01\u0E2D\u0E2D\u0E01\u0E43\u0E2B\u0E21\u0E48\u0E41\u0E25\u0E49\u0E27");
  return token;
}
cards.get(
  "/public/cards/:token",
  rateLimit("public-card", 600, 6e4),
  h(async (req, res) => {
    const token = tokenParam(req);
    const card = await withAnon(req, async (tx) => (await tx`select app_public.card(${token}) as c`)[0].c);
    if (!card) throw new ApiError(404, "NOT_FOUND", "\u0E44\u0E21\u0E48\u0E1E\u0E1A\u0E1A\u0E31\u0E15\u0E23\u0E19\u0E35\u0E49 \u0E2B\u0E23\u0E37\u0E2D\u0E1A\u0E31\u0E15\u0E23\u0E16\u0E39\u0E01\u0E2D\u0E2D\u0E01\u0E43\u0E2B\u0E21\u0E48\u0E41\u0E25\u0E49\u0E27");
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    res.setHeader("Vercel-CDN-Cache-Control", CARD_CDN_CACHE);
    ok(res, card);
  })
);
cards.get(
  "/public/cards/:token/photo",
  rateLimit("public-card-photo", 600, 6e4),
  h(async (req, res) => {
    const token = tokenParam(req);
    const key = await withAnon(req, async (tx) => (await tx`select app_public.card_photo(${token}) as k`)[0].k);
    const data = key ? await photoStore.get(key) : null;
    if (!data) throw new ApiError(404, "NOT_FOUND", "\u0E44\u0E21\u0E48\u0E1E\u0E1A\u0E23\u0E39\u0E1B");
    res.setHeader("Content-Type", "image/webp");
    res.setHeader("Cache-Control", "private, max-age=300");
    res.setHeader("Vercel-CDN-Cache-Control", PHOTO_CDN_CACHE);
    res.setHeader("Content-Security-Policy", "default-src 'none'");
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    res.send(data);
  })
);
cards.get(
  "/members/:id/card",
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    ok(res, await withActor(req, async (tx) => (await tx`select app.card_token(${id}::uuid, false) as c`)[0].c));
  })
);
cards.post(
  "/members/:id/card/rotate",
  rateLimit("card-rotate", 10, 10 * 6e4),
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    ok(res, await withActor(req, async (tx) => (await tx`select app.card_token(${id}::uuid, true) as c`)[0].c));
  })
);

// server/p1/routes/orgShare.ts
import { Router as Router4 } from "express";
var orgShare = Router4();
var TOKEN_RE2 = /^[A-Za-z0-9_-]{24}$/;
var GONE = "\u0E25\u0E34\u0E07\u0E01\u0E4C\u0E19\u0E35\u0E49\u0E2B\u0E21\u0E14\u0E2D\u0E32\u0E22\u0E38\u0E2B\u0E23\u0E37\u0E2D\u0E16\u0E39\u0E01\u0E22\u0E01\u0E40\u0E25\u0E34\u0E01\u0E41\u0E25\u0E49\u0E27";
function tokenParam2(req) {
  const token = String(req.params.token ?? "");
  if (!TOKEN_RE2.test(token)) throw new ApiError(404, "NOT_FOUND", GONE);
  return token;
}
orgShare.get(
  "/public/org/:token",
  rateLimit("public-org", 60, 6e4),
  h(async (req, res) => {
    const token = tokenParam2(req);
    const chart = await withAnon(req, async (tx) => (await tx`select app_public.org_chart(${token}) as c`)[0].c);
    if (!chart) throw new ApiError(404, "NOT_FOUND", GONE);
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    res.setHeader("Cache-Control", "no-store");
    ok(res, chart);
  })
);
orgShare.get(
  "/public/org/:token/photo/:appointmentId",
  rateLimit("public-org-photo", 240, 6e4),
  h(async (req, res) => {
    const token = tokenParam2(req);
    const appointment = uuidParam(req.params.appointmentId);
    const key = await withAnon(req, async (tx) => (await tx`select app_public.org_photo(${token}, ${appointment}::uuid) as k`)[0].k);
    const data = key ? await photoStore.get(key) : null;
    if (!data) throw new ApiError(404, "NOT_FOUND", "\u0E44\u0E21\u0E48\u0E1E\u0E1A\u0E23\u0E39\u0E1B");
    res.setHeader("Content-Type", "image/webp");
    res.setHeader("Cache-Control", "private, max-age=300");
    res.setHeader("Content-Security-Policy", "default-src 'none'");
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    res.send(data);
  })
);

// server/p1/routes/directory.ts
import { Router as Router5 } from "express";
var directory = Router5();
directory.get(
  "/directory",
  rateLimit("search", 240, 6e4),
  h(async (req, res) => {
    const query = req.query;
    const group = q(query, "group", 10);
    const payload = {
      q: q(query, "q", 100),
      department_code: q(query, "department", 10),
      faculty_id: qUuid(query, "facultyId"),
      major_id: qUuid(query, "majorId"),
      year_of_study: qInt(query, "year", 1, 10, 0) || null,
      skill_id: qUuid(query, "skillId"),
      category_code: q(query, "category", 30),
      min_proficiency: qInt(query, "minProficiency", 1, 5, 1),
      group: group === "CORE" || group === "ADVISOR" || group === "ALUMNI" ? group : null,
      page: qInt(query, "page", 1, 1e5, 1),
      page_size: qInt(query, "pageSize", 1, 100, 24)
    };
    const result = await withActor(req, async (tx) => {
      const [{ r }] = await tx`select app.directory_search(${jb(payload)}::jsonb) as r`;
      return r;
    });
    ok(res, result.items, { pagination: { total: result.total, page: result.page, pageSize: result.pageSize } });
  })
);
directory.get(
  "/directory/:id",
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    const data = await withActor(req, async (tx) => {
      const [row] = await tx`select app.directory_profile(${id}) as p, app.member_in_scope('members.read', ${id}::uuid) as can_open`;
      return { ...row.p, canOpenRecord: Boolean(row.canOpen) };
    });
    ok(res, data);
  })
);
directory.get(
  "/skills",
  h(async (req, res) => {
    const all = req.query.all === "1";
    const data = await withActor(req, async (tx) => {
      const categories = await tx`
        select id, code, name_th, name_en, sort_order, is_active from public.skill_categories
        where ${all} or is_active order by sort_order, code`;
      const skills = await tx`
        select s.id, s.category_id, s.code, s.name_th, s.name_en, s.description, s.is_active,
               (select count(*)::int from public.member_skills ms join public.member_profiles mp on mp.member_id = ms.member_id
                  join public.members m on m.id = ms.member_id
                  where ms.skill_id = s.id and m.status = 'ACTIVE' and mp.skills_visibility = 'DIRECTORY') as listed_count
        from public.skills s where ${all} or s.is_active order by s.name_th`;
      const [{ manage }] = await tx`select app.has_org_perm('skills.catalog.manage') as manage`;
      return { categories, skills, canManage: manage };
    });
    ok(res, data);
  })
);
function categoryInput(body, create) {
  const input = Input.from(body);
  if (create) input.text("code", { max: 30, required: true, pattern: /^[A-Z_]{2,30}$/, patternMessage: "\u0E43\u0E0A\u0E49 A\u2013Z \u0E41\u0E25\u0E30 _ 2\u201330 \u0E15\u0E31\u0E27" });
  input.text("nameTh", { max: 200, required: true });
  input.text("nameEn", { max: 200, required: true });
  input.int("sortOrder", { min: 0, max: 1e4 });
  input.bool("isActive");
  return input.done();
}
function skillInput(body, create) {
  const input = Input.from(body);
  if (create) input.text("code", { max: 40, required: true, pattern: /^[A-Z0-9_]{2,40}$/, patternMessage: "\u0E43\u0E0A\u0E49 A\u2013Z, 0\u20139 \u0E41\u0E25\u0E30 _ 2\u201340 \u0E15\u0E31\u0E27" });
  input.uuid("categoryId", { required: create });
  input.text("nameTh", { max: 200, required: true });
  input.text("nameEn", { max: 200, required: true });
  input.text("description", { max: 1e3 });
  input.bool("isActive");
  return input.done();
}
directory.post(
  "/skill-categories",
  h(async (req, res) => {
    const p = categoryInput(req.body, true);
    const id = await withActor(req, async (tx) => (await tx`select app.save_skill_category(${jb(p)}::jsonb) as id`)[0].id);
    res.status(201);
    ok(res, { id });
  })
);
directory.patch(
  "/skill-categories/:id",
  h(async (req, res) => {
    const p = { ...categoryInput(req.body, false), id: uuidParam(req.params.id) };
    await withActor(req, (tx) => tx`select app.save_skill_category(${jb(p)}::jsonb)`);
    ok(res, { saved: true });
  })
);
directory.post(
  "/skills",
  h(async (req, res) => {
    const p = skillInput(req.body, true);
    const id = await withActor(req, async (tx) => (await tx`select app.save_skill(${jb(p)}::jsonb) as id`)[0].id);
    res.status(201);
    ok(res, { id });
  })
);
directory.patch(
  "/skills/:id",
  h(async (req, res) => {
    const p = { ...skillInput(req.body, false), id: uuidParam(req.params.id) };
    await withActor(req, (tx) => tx`select app.save_skill(${jb(p)}::jsonb)`);
    ok(res, { saved: true });
  })
);
directory.get(
  "/academics",
  h(async (req, res) => {
    const all = req.query.all === "1";
    const data = await withActor(req, async (tx) => {
      const faculties = await tx`
        select id, code, name_th, name_en, sort_order, is_active from public.faculties
        where ${all} or is_active order by sort_order, name_th`;
      const majors = await tx`
        select id, faculty_id, code, name_th, name_en, degree_level, sort_order, is_active from public.majors
        where ${all} or is_active order by sort_order, name_th`;
      const [{ manage }] = await tx`select app.has_org_perm('academics.manage') as manage`;
      return { faculties, majors, canManage: manage };
    });
    ok(res, data);
  })
);
function facultyInput(body, create) {
  const input = Input.from(body);
  if (create) input.text("code", { max: 20, required: true, pattern: /^[A-Z0-9_]{2,20}$/, patternMessage: "\u0E43\u0E0A\u0E49 A\u2013Z, 0\u20139 \u0E41\u0E25\u0E30 _ 2\u201320 \u0E15\u0E31\u0E27" });
  input.text("nameTh", { max: 200, required: true });
  input.text("nameEn", { max: 200, required: true });
  input.int("sortOrder", { min: 0, max: 1e4 });
  input.bool("isActive");
  return input.done();
}
function majorInput(body, create) {
  const input = Input.from(body);
  if (create) {
    input.text("code", { max: 30, required: true, pattern: /^[A-Z0-9_]{2,30}$/, patternMessage: "\u0E43\u0E0A\u0E49 A\u2013Z, 0\u20139 \u0E41\u0E25\u0E30 _ 2\u201330 \u0E15\u0E31\u0E27" });
    input.uuid("facultyId", { required: true });
  }
  input.text("nameTh", { max: 200, required: true });
  input.text("nameEn", { max: 200, required: true });
  input.oneOf("degreeLevel", DEGREE_LEVELS);
  input.int("sortOrder", { min: 0, max: 1e4 });
  input.bool("isActive");
  return input.done();
}
directory.post(
  "/faculties",
  h(async (req, res) => {
    const p = facultyInput(req.body, true);
    const id = await withActor(req, async (tx) => (await tx`select app.save_faculty(${jb(p)}::jsonb) as id`)[0].id);
    res.status(201);
    ok(res, { id });
  })
);
directory.patch(
  "/faculties/:id",
  h(async (req, res) => {
    const p = { ...facultyInput(req.body, false), id: uuidParam(req.params.id) };
    await withActor(req, (tx) => tx`select app.save_faculty(${jb(p)}::jsonb)`);
    ok(res, { saved: true });
  })
);
directory.post(
  "/majors",
  h(async (req, res) => {
    const p = majorInput(req.body, true);
    const id = await withActor(req, async (tx) => (await tx`select app.save_major(${jb(p)}::jsonb) as id`)[0].id);
    res.status(201);
    ok(res, { id });
  })
);
directory.patch(
  "/majors/:id",
  h(async (req, res) => {
    const p = { ...majorInput(req.body, false), id: uuidParam(req.params.id) };
    await withActor(req, (tx) => tx`select app.save_major(${jb(p)}::jsonb)`);
    ok(res, { saved: true });
  })
);
directory.get(
  "/dashboard",
  h(async (req, res) => {
    const termId = qUuid(req.query, "termId");
    const data = await withActor(req, async (tx) => (await tx`select app.dashboard(${termId}::uuid) as d`)[0].d);
    ok(res, data);
  })
);

// server/p1/routes/imports.ts
import { createHash } from "node:crypto";
import { Router as Router7 } from "express";
import multer from "multer";
import * as XLSX2 from "xlsx";

// server/p1/import-parse.ts
import * as XLSX from "xlsx";

// server/p1/member-input.ts
var STUDENT_ID_RE = /^[0-9A-Za-z-]{1,50}$/;
function nested(input, key) {
  if (!input.has(key)) return null;
  const v = input.raw(key);
  if (v === null || typeof v !== "object" || Array.isArray(v)) {
    input.fail(key, "\u0E23\u0E39\u0E1B\u0E41\u0E1A\u0E1A\u0E44\u0E21\u0E48\u0E16\u0E39\u0E01\u0E15\u0E49\u0E2D\u0E07");
    return null;
  }
  return new Input(v);
}
function merge(parent, prefix, child) {
  for (const [k, msg] of Object.entries(child.errors)) parent.fail(`${prefix}.${k}`, msg);
}
function parseProfile(input, key = "profile") {
  const p = nested(input, key);
  if (!p) return void 0;
  for (const [field, max] of Object.entries(PROFILE_TEXT_FIELDS)) {
    p.text(camel(field), { max, out: field });
  }
  for (const v of ["identityVisibility", "photoVisibility", "skillsVisibility", "academicVisibility"]) {
    p.oneOf(v, VISIBILITIES);
  }
  merge(input, key, p);
  return p.out;
}
function parseAcademic(input) {
  const a = nested(input, "academic");
  if (!a) return void 0;
  a.uuid("facultyId");
  a.uuid("majorId");
  a.oneOf("degreeLevel", DEGREE_LEVELS);
  a.int("yearOfStudy", { min: 1, max: 10 });
  const rawYear = Number(a.raw("admissionYear"));
  if (Number.isInteger(rawYear) && rawYear > 2400 && rawYear < 2700) a.fail("admissionYear", "\u0E43\u0E0A\u0E49\u0E1B\u0E35 \u0E04.\u0E28. (\u0E40\u0E0A\u0E48\u0E19 2025) \u0E44\u0E21\u0E48\u0E43\u0E0A\u0E48 \u0E1E.\u0E28.");
  a.int("admissionYear", { min: 1950, max: 2100 });
  if (a.out.major_id && !a.out.faculty_id) a.fail("majorId", "\u0E15\u0E49\u0E2D\u0E07\u0E40\u0E25\u0E37\u0E2D\u0E01\u0E04\u0E13\u0E30\u0E01\u0E48\u0E2D\u0E19\u0E40\u0E25\u0E37\u0E2D\u0E01\u0E2A\u0E32\u0E02\u0E32");
  merge(input, "academic", a);
  return a.out;
}
function parsePrivate(input) {
  const p = nested(input, "private");
  if (!p) return void 0;
  p.text("studentId", { max: 50, pattern: STUDENT_ID_RE, patternMessage: "\u0E23\u0E2B\u0E31\u0E2A\u0E19\u0E31\u0E01\u0E28\u0E36\u0E01\u0E29\u0E32\u0E43\u0E0A\u0E49\u0E44\u0E14\u0E49\u0E40\u0E09\u0E1E\u0E32\u0E30\u0E15\u0E31\u0E27\u0E40\u0E25\u0E02 \u0E15\u0E31\u0E27\u0E2D\u0E31\u0E01\u0E29\u0E23 \u0E41\u0E25\u0E30 -" });
  p.text("internalNote", { max: 2e3 });
  merge(input, "private", p);
  return p.out;
}
function parseContacts(raw, errors, prefix = "contacts") {
  if (!Array.isArray(raw)) {
    errors(prefix, "\u0E23\u0E39\u0E1B\u0E41\u0E1A\u0E1A\u0E44\u0E21\u0E48\u0E16\u0E39\u0E01\u0E15\u0E49\u0E2D\u0E07");
    return [];
  }
  if (raw.length > CONTACT_KINDS.length) {
    errors(prefix, "\u0E0A\u0E48\u0E2D\u0E07\u0E17\u0E32\u0E07\u0E15\u0E34\u0E14\u0E15\u0E48\u0E2D\u0E21\u0E32\u0E01\u0E40\u0E01\u0E34\u0E19\u0E44\u0E1B");
    return [];
  }
  const seen = /* @__PURE__ */ new Set();
  let primaries = 0;
  const out = [];
  raw.forEach((item, i) => {
    const c = Input.from(item);
    c.oneOf("kind", CONTACT_KINDS, { required: true });
    c.text("value", { max: 500, required: true });
    c.oneOf("visibility", CONTACT_VISIBILITIES);
    c.bool("isPrimary");
    const kind = c.out.kind;
    const value = c.out.value;
    if (kind && value && !isValidContact(kind, value)) c.fail("value", "\u0E23\u0E39\u0E1B\u0E41\u0E1A\u0E1A\u0E0A\u0E48\u0E2D\u0E07\u0E17\u0E32\u0E07\u0E15\u0E34\u0E14\u0E15\u0E48\u0E2D\u0E44\u0E21\u0E48\u0E16\u0E39\u0E01\u0E15\u0E49\u0E2D\u0E07");
    if (kind && seen.has(kind)) c.fail("kind", "\u0E1B\u0E23\u0E30\u0E40\u0E20\u0E17\u0E0A\u0E48\u0E2D\u0E07\u0E17\u0E32\u0E07\u0E0B\u0E49\u0E33");
    if (kind) seen.add(kind);
    if (c.out.is_primary) primaries++;
    for (const [k, m] of Object.entries(c.errors)) errors(`${prefix}.${i}.${k}`, m);
    out.push({ visibility: "PRIVATE", is_primary: false, ...c.out });
  });
  if (primaries > 1) errors(prefix, "\u0E40\u0E25\u0E37\u0E2D\u0E01\u0E0A\u0E48\u0E2D\u0E07\u0E17\u0E32\u0E07\u0E2B\u0E25\u0E31\u0E01\u0E44\u0E14\u0E49\u0E40\u0E1E\u0E35\u0E22\u0E07\u0E0A\u0E48\u0E2D\u0E07\u0E17\u0E32\u0E07\u0E40\u0E14\u0E35\u0E22\u0E27");
  return out;
}
function parseSkill(raw, errors, prefix = "skill") {
  const s = Input.from(raw);
  s.uuid("skillId", { required: true });
  s.int("proficiency", { min: 1, max: 5, required: true });
  s.num("yearsExperience", { min: 0, max: 80 });
  s.httpsUrl("evidenceUrl", { max: 500 });
  s.text("note", { max: 1e3 });
  for (const [k, m] of Object.entries(s.errors)) errors(`${prefix}.${k}`, m);
  return s.out;
}
function parseMember(body, mode) {
  const input = Input.from(body);
  const create = mode === "create";
  input.text("firstNameTh", { max: 100, required: create });
  input.text("lastNameTh", { max: 100, required: create });
  input.text("firstNameEn", { max: 100 });
  input.text("lastNameEn", { max: 100 });
  input.text("nickname", { max: 100 });
  input.text("honorific", { max: 50 });
  input.oneOf("memberType", MEMBER_TYPES, { required: create });
  if (create) input.oneOf("status", MEMBER_STATUSES.filter((s) => ["ACTIVE", "INACTIVE", "ALUMNI"].includes(s)));
  input.date("joinedOn");
  if (!create && (input.has("status") || input.has("memberCode"))) {
    input.fail("status", '\u0E40\u0E1B\u0E25\u0E35\u0E48\u0E22\u0E19\u0E2A\u0E16\u0E32\u0E19\u0E30\u0E1C\u0E48\u0E32\u0E19\u0E40\u0E21\u0E19\u0E39 "\u0E40\u0E1B\u0E25\u0E35\u0E48\u0E22\u0E19\u0E2A\u0E16\u0E32\u0E19\u0E30" \u0E40\u0E17\u0E48\u0E32\u0E19\u0E31\u0E49\u0E19 \u0E41\u0E25\u0E30\u0E23\u0E2B\u0E31\u0E2A\u0E2A\u0E21\u0E32\u0E0A\u0E34\u0E01\u0E41\u0E01\u0E49\u0E44\u0E02\u0E44\u0E21\u0E48\u0E44\u0E14\u0E49');
  }
  const payload = { ...input.out };
  const profile = parseProfile(input);
  const academic = parseAcademic(input);
  const priv = parsePrivate(input);
  if (profile) payload.profile = profile;
  if (academic) payload.academic = academic;
  if (priv) payload.private = priv;
  if (input.has("contacts")) payload.contacts = parseContacts(input.raw("contacts"), (k, m) => input.fail(k, m));
  if (create && input.has("skills")) {
    const raw = input.raw("skills");
    if (!Array.isArray(raw) || raw.length > 50) input.fail("skills", "\u0E23\u0E39\u0E1B\u0E41\u0E1A\u0E1A\u0E44\u0E21\u0E48\u0E16\u0E39\u0E01\u0E15\u0E49\u0E2D\u0E07");
    else payload.skills = raw.map((s, i) => parseSkill(s, (k, m) => input.fail(k, m), `skills.${i}`));
  }
  if (input.out.member_type === "STUDENT" && create && !academic?.faculty_id) {
  }
  input.done();
  if (!create && Object.keys(payload).length === 0) {
    throw new ApiError(400, "VALIDATION", "\u0E44\u0E21\u0E48\u0E21\u0E35\u0E02\u0E49\u0E2D\u0E21\u0E39\u0E25\u0E17\u0E35\u0E48\u0E40\u0E1B\u0E25\u0E35\u0E48\u0E22\u0E19\u0E41\u0E1B\u0E25\u0E07");
  }
  return payload;
}
function camel(snakeKey) {
  return snakeKey.replace(/_([a-z])/g, (_m, c) => c.toUpperCase());
}

// server/p1/import-parse.ts
var IMPORT_MAX_BYTES = 5 * 1024 * 1024;
var IMPORT_MAX_ROWS = 1e3;
var IMPORT_COLUMNS = [
  { key: "member_code", th: "\u0E23\u0E2B\u0E31\u0E2A\u0E2A\u0E21\u0E32\u0E0A\u0E34\u0E01", note: "\u0E40\u0E09\u0E1E\u0E32\u0E30\u0E42\u0E2B\u0E21\u0E14\u0E1B\u0E23\u0E31\u0E1A\u0E1B\u0E23\u0E38\u0E07" },
  { key: "expected_version", th: "\u0E40\u0E27\u0E2D\u0E23\u0E4C\u0E0A\u0E31\u0E19", note: "\u0E40\u0E09\u0E1E\u0E32\u0E30\u0E42\u0E2B\u0E21\u0E14\u0E1B\u0E23\u0E31\u0E1A\u0E1B\u0E23\u0E38\u0E07 (\u0E08\u0E32\u0E01\u0E44\u0E1F\u0E25\u0E4C\u0E2A\u0E48\u0E07\u0E2D\u0E2D\u0E01)" },
  { key: "honorific", th: "\u0E04\u0E33\u0E19\u0E33\u0E2B\u0E19\u0E49\u0E32" },
  { key: "first_name_th", th: "\u0E0A\u0E37\u0E48\u0E2D (\u0E44\u0E17\u0E22)", note: "\u0E08\u0E33\u0E40\u0E1B\u0E47\u0E19\u0E40\u0E21\u0E37\u0E48\u0E2D\u0E40\u0E1E\u0E34\u0E48\u0E21\u0E43\u0E2B\u0E21\u0E48" },
  { key: "last_name_th", th: "\u0E19\u0E32\u0E21\u0E2A\u0E01\u0E38\u0E25 (\u0E44\u0E17\u0E22)", note: "\u0E08\u0E33\u0E40\u0E1B\u0E47\u0E19\u0E40\u0E21\u0E37\u0E48\u0E2D\u0E40\u0E1E\u0E34\u0E48\u0E21\u0E43\u0E2B\u0E21\u0E48" },
  { key: "first_name_en", th: "\u0E0A\u0E37\u0E48\u0E2D (\u0E2D\u0E31\u0E07\u0E01\u0E24\u0E29)" },
  { key: "last_name_en", th: "\u0E19\u0E32\u0E21\u0E2A\u0E01\u0E38\u0E25 (\u0E2D\u0E31\u0E07\u0E01\u0E24\u0E29)" },
  { key: "nickname", th: "\u0E0A\u0E37\u0E48\u0E2D\u0E40\u0E25\u0E48\u0E19" },
  { key: "member_type", th: "\u0E1B\u0E23\u0E30\u0E40\u0E20\u0E17\u0E2A\u0E21\u0E32\u0E0A\u0E34\u0E01", note: "STUDENT / FACULTY_ADVISOR / ALUMNI_ADVISOR / ALUMNI / OTHER" },
  { key: "status", th: "\u0E2A\u0E16\u0E32\u0E19\u0E30", note: "ACTIVE / INACTIVE / ALUMNI (\u0E40\u0E09\u0E1E\u0E32\u0E30\u0E40\u0E1E\u0E34\u0E48\u0E21\u0E43\u0E2B\u0E21\u0E48)" },
  { key: "joined_on", th: "\u0E27\u0E31\u0E19\u0E17\u0E35\u0E48\u0E40\u0E02\u0E49\u0E32\u0E23\u0E48\u0E27\u0E21", note: "YYYY-MM-DD (\u0E04.\u0E28.)" },
  { key: "faculty_code", th: "\u0E23\u0E2B\u0E31\u0E2A\u0E04\u0E13\u0E30" },
  { key: "major_code", th: "\u0E23\u0E2B\u0E31\u0E2A\u0E2A\u0E32\u0E02\u0E32" },
  { key: "degree_level", th: "\u0E23\u0E30\u0E14\u0E31\u0E1A\u0E01\u0E32\u0E23\u0E28\u0E36\u0E01\u0E29\u0E32", note: "BACHELOR / MASTER / DOCTORATE / OTHER" },
  { key: "year_of_study", th: "\u0E0A\u0E31\u0E49\u0E19\u0E1B\u0E35" },
  { key: "admission_year", th: "\u0E1B\u0E35\u0E17\u0E35\u0E48\u0E40\u0E02\u0E49\u0E32\u0E28\u0E36\u0E01\u0E29\u0E32 (\u0E04.\u0E28.)" },
  { key: "student_id", th: "\u0E23\u0E2B\u0E31\u0E2A\u0E19\u0E31\u0E01\u0E28\u0E36\u0E01\u0E29\u0E32", note: "\u0E02\u0E49\u0E2D\u0E21\u0E39\u0E25\u0E2A\u0E48\u0E27\u0E19\u0E1A\u0E38\u0E04\u0E04\u0E25 \u2014 \u0E15\u0E49\u0E2D\u0E07\u0E21\u0E35\u0E2A\u0E34\u0E17\u0E18\u0E34\u0E4C\u0E14\u0E39\u0E02\u0E49\u0E2D\u0E21\u0E39\u0E25\u0E2A\u0E48\u0E27\u0E19\u0E1A\u0E38\u0E04\u0E04\u0E25" },
  { key: "kku_email", th: "\u0E2D\u0E35\u0E40\u0E21\u0E25 KKU" },
  { key: "personal_email", th: "\u0E2D\u0E35\u0E40\u0E21\u0E25\u0E2A\u0E48\u0E27\u0E19\u0E15\u0E31\u0E27" },
  { key: "phone", th: "\u0E40\u0E1A\u0E2D\u0E23\u0E4C\u0E42\u0E17\u0E23" },
  { key: "line", th: "LINE ID" }
];
var CONTACT_COLUMNS = {
  kku_email: "KKU_EMAIL",
  personal_email: "PERSONAL_EMAIL",
  phone: "PHONE",
  line: "LINE"
};
function readSheet(buf, filename) {
  const lower = filename.toLowerCase();
  const isCsv = lower.endsWith(".csv");
  const isXlsx = lower.endsWith(".xlsx");
  if (!isCsv && !isXlsx) throw new ApiError(400, "VALIDATION", "\u0E23\u0E2D\u0E07\u0E23\u0E31\u0E1A\u0E40\u0E09\u0E1E\u0E32\u0E30\u0E44\u0E1F\u0E25\u0E4C .csv \u0E2B\u0E23\u0E37\u0E2D .xlsx");
  if (isXlsx && !(buf[0] === 80 && buf[1] === 75)) throw new ApiError(400, "VALIDATION", "\u0E44\u0E1F\u0E25\u0E4C .xlsx \u0E44\u0E21\u0E48\u0E16\u0E39\u0E01\u0E15\u0E49\u0E2D\u0E07");
  let wb;
  try {
    wb = isCsv ? XLSX.read(buf.toString("utf8").replace(/^﻿/, ""), { type: "string", raw: true, dense: true }) : XLSX.read(buf, { type: "buffer", dense: true, cellFormula: false, cellHTML: false, sheetRows: IMPORT_MAX_ROWS + 2 });
  } catch {
    throw new ApiError(400, "VALIDATION", "\u0E2D\u0E48\u0E32\u0E19\u0E44\u0E1F\u0E25\u0E4C\u0E44\u0E21\u0E48\u0E2A\u0E33\u0E40\u0E23\u0E47\u0E08 \u0E01\u0E23\u0E38\u0E13\u0E32\u0E43\u0E0A\u0E49\u0E44\u0E1F\u0E25\u0E4C\u0E08\u0E32\u0E01\u0E41\u0E21\u0E48\u0E41\u0E1A\u0E1A");
  }
  const ws = wb.Sheets[wb.SheetNames[0]];
  if (!ws) throw new ApiError(400, "VALIDATION", "\u0E44\u0E21\u0E48\u0E1E\u0E1A\u0E02\u0E49\u0E2D\u0E21\u0E39\u0E25\u0E43\u0E19\u0E44\u0E1F\u0E25\u0E4C");
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: "", blankrows: false });
  return rows.map((r) => r.map((c) => String(c ?? "").trim()));
}
function mapHeaders(header) {
  const lookup = /* @__PURE__ */ new Map();
  for (const c of IMPORT_COLUMNS) {
    lookup.set(c.key, c.key);
    lookup.set(c.th.toLowerCase(), c.key);
  }
  const seen = /* @__PURE__ */ new Set();
  const unknown = [];
  const map = header.map((h2) => {
    const k = lookup.get(h2.trim().toLowerCase()) ?? null;
    if (!k) {
      if (h2.trim()) unknown.push(h2.trim().slice(0, 40));
      return null;
    }
    if (seen.has(k)) throw new ApiError(400, "VALIDATION", `\u0E2B\u0E31\u0E27\u0E04\u0E2D\u0E25\u0E31\u0E21\u0E19\u0E4C "${h2.slice(0, 40)}" \u0E0B\u0E49\u0E33`);
    seen.add(k);
    return k;
  });
  return { map, unknown };
}
function buildRow(cells, rowNo, mode, lookups) {
  const errors = [];
  const err = (field, message) => errors.push({ row: rowNo, field, message });
  const v = (k) => (cells[k] ?? "").trim() || void 0;
  const body = {};
  const put = (target, key, value) => {
    if (value !== void 0) target[key] = value;
  };
  put(body, "honorific", v("honorific"));
  put(body, "firstNameTh", v("first_name_th"));
  put(body, "lastNameTh", v("last_name_th"));
  put(body, "firstNameEn", v("first_name_en"));
  put(body, "lastNameEn", v("last_name_en"));
  put(body, "nickname", v("nickname"));
  put(body, "memberType", v("member_type")?.toUpperCase());
  put(body, "joinedOn", v("joined_on"));
  if (mode === "CREATE_ONLY") put(body, "status", v("status")?.toUpperCase());
  else if (v("status")) err("status", "\u0E40\u0E1B\u0E25\u0E35\u0E48\u0E22\u0E19\u0E2A\u0E16\u0E32\u0E19\u0E30\u0E1C\u0E48\u0E32\u0E19\u0E2B\u0E19\u0E49\u0E32\u0E2A\u0E21\u0E32\u0E0A\u0E34\u0E01\u0E40\u0E17\u0E48\u0E32\u0E19\u0E31\u0E49\u0E19");
  const academic = {};
  const facultyCode = v("faculty_code")?.toUpperCase();
  const majorCode = v("major_code")?.toUpperCase();
  if (facultyCode) {
    const id = lookups.faculties.get(facultyCode);
    if (!id) err("faculty_code", "\u0E44\u0E21\u0E48\u0E1E\u0E1A\u0E23\u0E2B\u0E31\u0E2A\u0E04\u0E13\u0E30\u0E19\u0E35\u0E49");
    else academic.facultyId = id;
  }
  if (majorCode) {
    if (!facultyCode) err("major_code", "\u0E15\u0E49\u0E2D\u0E07\u0E23\u0E30\u0E1A\u0E38\u0E23\u0E2B\u0E31\u0E2A\u0E04\u0E13\u0E30\u0E01\u0E48\u0E2D\u0E19\u0E23\u0E2B\u0E31\u0E2A\u0E2A\u0E32\u0E02\u0E32");
    else {
      const m = lookups.majors.get(`${facultyCode}/${majorCode}`);
      if (!m) err("major_code", "\u0E44\u0E21\u0E48\u0E1E\u0E1A\u0E23\u0E2B\u0E31\u0E2A\u0E2A\u0E32\u0E02\u0E32\u0E19\u0E35\u0E49\u0E43\u0E19\u0E04\u0E13\u0E30\u0E17\u0E35\u0E48\u0E23\u0E30\u0E1A\u0E38");
      else academic.majorId = m.id;
    }
  }
  put(academic, "degreeLevel", v("degree_level")?.toUpperCase());
  put(academic, "yearOfStudy", v("year_of_study"));
  put(academic, "admissionYear", v("admission_year"));
  if (Object.keys(academic).length) body.academic = academic;
  if (v("student_id")) body.private = { studentId: v("student_id") };
  const contacts = [];
  const contactCols = [];
  for (const [col, kind] of Object.entries(CONTACT_COLUMNS)) {
    const value = v(col);
    if (!value) continue;
    if (mode === "UPDATE") err(col, "\u0E42\u0E2B\u0E21\u0E14\u0E1B\u0E23\u0E31\u0E1A\u0E1B\u0E23\u0E38\u0E07\u0E44\u0E21\u0E48\u0E41\u0E01\u0E49\u0E0A\u0E48\u0E2D\u0E07\u0E17\u0E32\u0E07\u0E15\u0E34\u0E14\u0E15\u0E48\u0E2D \u2014 \u0E43\u0E2B\u0E49\u0E41\u0E01\u0E49\u0E17\u0E35\u0E48\u0E2B\u0E19\u0E49\u0E32\u0E2A\u0E21\u0E32\u0E0A\u0E34\u0E01");
    else {
      contacts.push({ kind, value, visibility: "PRIVATE", isPrimary: contacts.length === 0 });
      contactCols.push(col);
    }
  }
  if (contacts.length) body.contacts = contacts;
  let payload = null;
  try {
    payload = parseMember(body, mode === "CREATE_ONLY" ? "create" : "update");
  } catch (e) {
    if (e instanceof ApiError && e.fieldErrors) {
      for (const [k, m] of Object.entries(e.fieldErrors)) err(columnOf(k, contactCols), m);
    } else if (e instanceof ApiError) {
      err("row", e.message);
    } else throw e;
  }
  if (mode === "UPDATE") {
    const code = v("member_code");
    const version = Number(v("expected_version"));
    if (!code || !/^KKUS-\d{6}$/.test(code)) err("member_code", "\u0E15\u0E49\u0E2D\u0E07\u0E23\u0E30\u0E1A\u0E38\u0E23\u0E2B\u0E31\u0E2A\u0E2A\u0E21\u0E32\u0E0A\u0E34\u0E01\u0E23\u0E39\u0E1B\u0E41\u0E1A\u0E1A KKUS-000000");
    if (!Number.isInteger(version) || version < 1) err("expected_version", "\u0E15\u0E49\u0E2D\u0E07\u0E23\u0E30\u0E1A\u0E38\u0E40\u0E27\u0E2D\u0E23\u0E4C\u0E0A\u0E31\u0E19\u0E08\u0E32\u0E01\u0E44\u0E1F\u0E25\u0E4C\u0E2A\u0E48\u0E07\u0E2D\u0E2D\u0E01");
    if (payload) payload = { ...payload, member_code: code, expected_version: version };
  }
  return { payload: errors.length ? null : payload, errors };
}
function columnOf(path2, contactCols = []) {
  const parts = path2.split(".");
  if (parts[0] === "contacts" && parts.length > 1) return contactCols[Number(parts[1])] ?? "contacts";
  if (parts[0] === "private") return "student_id";
  if (parts[0] === "academic" && parts[1]) {
    if (parts[1] === "facultyId") return "faculty_code";
    if (parts[1] === "majorId") return "major_code";
    return snake(parts[1]);
  }
  return snake(parts[0]);
}

// server/p1/routes/members.ts
import { Router as Router6 } from "express";
var members = Router6();
var SORTS = {
  name: "m.first_name_th asc, m.last_name_th asc, m.id asc",
  code: "m.member_code asc",
  newest: "m.created_at desc, m.id desc",
  year: "ma.year_of_study asc nulls last, m.first_name_th asc, m.id asc"
};
function readFilters(query) {
  const status = q(query, "status", 20);
  const type = q(query, "type", 20);
  const year = qInt(query, "year", 1, 10, 0);
  return {
    q: q(query, "q", 100)?.toLowerCase() ?? null,
    status: status && MEMBER_STATUSES.includes(status) ? status : null,
    type: type && MEMBER_TYPES.includes(type) ? type : null,
    department: q(query, "department", 10),
    position: q(query, "position", 30),
    facultyId: qUuid(query, "facultyId"),
    majorId: qUuid(query, "majorId"),
    year: year || null,
    skillId: qUuid(query, "skillId"),
    termId: qUuid(query, "termId")
  };
}
function like(s) {
  return `%${s.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}
function memberRows(tx, f) {
  const term = tx`coalesce(${f.termId}::uuid, app.current_term_id())`;
  return tx`
    from public.members m
    left join public.member_profiles mp on mp.member_id = m.id
    left join public.member_academic ma on ma.member_id = m.id
    left join public.faculties fa on fa.id = ma.faculty_id
    left join public.majors mj on mj.id = ma.major_id
    left join lateral (
      select a.id as appointment_id, a.status as appointment_status, a.is_primary, p.code as position_code,
             p.name_th as position_th, p.tier, d.code as department_code, d.name_th as department_th
      from public.member_appointments a
      join public.positions p on p.id = a.position_id
      left join public.departments d on d.id = p.department_id
      where a.member_id = m.id and a.term_id = ${term} and a.status <> 'CANCELLED'
      order by (a.status = 'ACTIVE') desc, a.is_primary desc, a.starts_on desc
      limit 1
    ) pa on true
    where true
      ${f.q ? tx`and m.search_text like ${like(f.q)}` : tx``}
      ${f.status ? tx`and m.status = ${f.status}` : tx``}
      ${f.type ? tx`and m.member_type = ${f.type}` : tx``}
      ${f.facultyId ? tx`and ma.faculty_id = ${f.facultyId}` : tx``}
      ${f.majorId ? tx`and ma.major_id = ${f.majorId}` : tx``}
      ${f.year ? tx`and ma.year_of_study = ${f.year}` : tx``}
      ${f.skillId ? tx`and exists (select 1 from public.member_skills s where s.member_id = m.id and s.skill_id = ${f.skillId})` : tx``}
      ${f.department ? tx`and exists (select 1 from public.member_appointments a2 join public.positions p2 on p2.id = a2.position_id
                                      join public.departments d2 on d2.id = p2.department_id
                                      where a2.member_id = m.id and a2.term_id = ${term} and a2.status <> 'CANCELLED' and d2.code = ${f.department})` : tx``}
      ${f.position ? tx`and exists (select 1 from public.member_appointments a3 join public.positions p3 on p3.id = a3.position_id
                                    where a3.member_id = m.id and a3.term_id = ${term} and a3.status <> 'CANCELLED' and p3.code = ${f.position})` : tx``}
  `;
}
members.get(
  "/members",
  rateLimit("search", 240, 6e4),
  h(async (req, res) => {
    const f = readFilters(req.query);
    const page = qInt(req.query, "page", 1, 1e5, 1);
    const pageSize = qInt(req.query, "pageSize", 1, 100, 20);
    const sortKey = q(req.query, "sort", 10) ?? "name";
    const order = SORTS[sortKey] ?? SORTS.name;
    const data = await withActor(req, async (tx) => {
      const [{ hasPerm }] = await tx`select app.has_perm('members.read')`;
      if (!hasPerm) throw new ApiError(403, "FORBIDDEN", "\u0E04\u0E38\u0E13\u0E44\u0E21\u0E48\u0E21\u0E35\u0E2A\u0E34\u0E17\u0E18\u0E34\u0E4C\u0E14\u0E39\u0E17\u0E30\u0E40\u0E1A\u0E35\u0E22\u0E19\u0E2A\u0E21\u0E32\u0E0A\u0E34\u0E01");
      const rows = await tx`
        select p.*, (app.completion_for(p.id) ->> 'percent')::int as completion
        from (
          select m.id, m.member_code, m.first_name_th, m.last_name_th, m.first_name_en, m.last_name_en, m.nickname,
                 m.honorific, m.member_type, m.status, m.version,
                 (mp.photo_object_path is not null) as has_photo,
                 fa.name_th as faculty_th, mj.name_th as major_th, ma.year_of_study,
                 pa.position_code, pa.position_th, pa.tier, pa.department_code, pa.department_th, pa.appointment_status,
                 count(*) over () as total,
                 row_number() over (order by ${tx.unsafe(order)}) as ord
          ${memberRows(tx, f)}
          order by ${tx.unsafe(order)}
          limit ${pageSize} offset ${(page - 1) * pageSize}
        ) p
        order by p.ord`;
      return { items: rows.map(({ total: _t, ord: _o, ...r }) => r), total: Number(rows[0]?.total ?? 0), page, pageSize };
    });
    ok(res, data.items, { pagination: { total: data.total, page: data.page, pageSize: data.pageSize } });
  })
);
members.post(
  "/members",
  h(async (req, res) => {
    const payload = parseMember(req.body, "create");
    const input = Input.from(req.body);
    let appointment = null;
    if (input.has("appointment") && input.raw("appointment")) {
      const a = Input.from(input.raw("appointment"));
      a.uuid("termId", { required: true });
      a.uuid("positionId", { required: true });
      a.date("startsOn", { required: true });
      a.date("endsOn", { required: true });
      a.bool("isPrimary");
      a.bool("activate");
      appointment = a.done();
    }
    const id = await withActor(req, async (tx) => {
      const [{ createMember }] = await tx`select app.create_member(${jb(payload)}::jsonb)`;
      if (appointment) {
        await tx`select app.create_appointment(${jb({ ...appointment, member_id: createMember })}::jsonb)`;
      }
      return createMember;
    });
    res.status(201);
    ok(res, { id });
  })
);
async function loadMemberDetail(tx, id, opts = {}) {
  const [member] = await tx`
    select m.id, m.member_code, m.first_name_th, m.last_name_th, m.first_name_en, m.last_name_en, m.nickname, m.honorific,
           m.member_type, m.status, m.joined_on, m.archived_at, m.version, m.created_at, m.updated_at
    from public.members m where m.id = ${id}`;
  if (!member) return null;
  const [profile] = await tx`
    select (photo_object_path is not null) as has_photo, about_me, personal_motto, personal_vision, club_vision, interests,
           experience, achievements, development_goals, working_preferences, identity_visibility, photo_visibility,
           skills_visibility, academic_visibility, version
    from public.member_profiles where member_id = ${id}`;
  const [academic] = await tx`
    select ma.faculty_id, ma.major_id, ma.degree_level, ma.year_of_study, ma.admission_year,
           f.name_th as faculty_th, f.name_en as faculty_en, mj.name_th as major_th, mj.name_en as major_en
    from public.member_academic ma
    left join public.faculties f on f.id = ma.faculty_id
    left join public.majors mj on mj.id = ma.major_id
    where ma.member_id = ${id}`;
  const [priv] = await tx`select student_id, internal_note from public.member_private where member_id = ${id}`;
  const contacts = await tx`
    select id, kind, value, visibility, is_primary, version from public.member_contacts where member_id = ${id} order by kind`;
  const skills = await tx`
    select ms.skill_id, s.code, s.name_th, s.name_en, c.code as category_code, c.name_th as category_th,
           ms.proficiency, ms.years_experience, ms.evidence_url, ms.note, ms.verification_status, ms.verified_at, ms.updated_at
    from public.member_skills ms join public.skills s on s.id = ms.skill_id
    join public.skill_categories c on c.id = s.category_id
    where ms.member_id = ${id} order by ms.proficiency desc, s.name_en`;
  const appointments = await tx`
    select a.id, a.term_id, t.code as term_code, t.name_th as term_th, t.status as term_status,
           p.code as position_code, p.name_th as position_th, p.name_en as position_en, p.tier,
           d.code as department_code, d.name_th as department_th,
           a.starts_on, a.ends_on, a.status, a.is_primary, a.reports_to_appointment_id, a.ended_reason, a.version
    from public.member_appointments a
    join public.academic_terms t on t.id = a.term_id
    join public.positions p on p.id = a.position_id
    left join public.departments d on d.id = p.department_id
    where a.member_id = ${id}
    order by t.starts_on desc, a.is_primary desc, a.starts_on desc`;
  const [account] = await tx`select status, email_normalized, verified_at, last_seen_at from public.user_accounts where member_id = ${id}`;
  const [{ completionFor }] = await tx`select app.completion_for(${id})`;
  const [{ myMemberId: myMemberId2 }] = await tx`select app.my_member_id()`;
  const [perm] = await tx`
    select app.member_in_scope('members.update', ${id}) as can_update,
           app.member_in_scope('members.archive', ${id}) as can_archive,
           app.member_in_scope('skills.verify', ${id}) as can_verify,
           app.member_in_scope('members.private.read', ${id}) as can_private,
           app.has_org_perm('audit.read') as can_audit`;
  const isSelf = myMemberId2 === id;
  if (priv && !isSelf && !opts.self) {
    await tx`select app.log_access('member.private.view', 'member', ${id}, '{}'::jsonb)`;
  }
  return {
    member,
    profile: profile ?? null,
    academic: academic ?? null,
    private: priv ?? null,
    contacts,
    skills,
    appointments,
    account: account ?? null,
    completion: completionFor,
    isSelf,
    can: {
      update: perm.canUpdate || false,
      archive: perm.canArchive || false,
      verifySkills: perm.canVerify && !isSelf || false,
      editPrivate: perm.canPrivate || false,
      audit: perm.canAudit || false
    }
  };
}
members.get(
  "/members/:id",
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    const data = await withActor(req, (tx) => loadMemberDetail(tx, id));
    if (!data) throw new ApiError(404, "NOT_FOUND", "\u0E44\u0E21\u0E48\u0E1E\u0E1A\u0E2A\u0E21\u0E32\u0E0A\u0E34\u0E01 \u0E2B\u0E23\u0E37\u0E2D\u0E04\u0E38\u0E13\u0E44\u0E21\u0E48\u0E21\u0E35\u0E2A\u0E34\u0E17\u0E18\u0E34\u0E4C\u0E14\u0E39\u0E02\u0E49\u0E2D\u0E21\u0E39\u0E25\u0E19\u0E35\u0E49");
    ok(res, data);
  })
);
members.patch(
  "/members/:id",
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    const input = Input.from(req.body);
    const version = input.version();
    input.done();
    const { version: _v, ...rest } = req.body;
    const payload = parseMember(rest, "update");
    const result = await withActor(req, async (tx) => {
      const [{ updateMember }] = await tx`select app.update_member(${id}, ${version}, ${jb(payload)}::jsonb)`;
      return { version: updateMember };
    });
    ok(res, result);
  })
);
members.put(
  "/members/:id/contacts",
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    const input = Input.from(req.body);
    const contacts = parseContacts(input.raw("contacts"), (k, m) => input.fail(k, m));
    input.done();
    await withActor(req, (tx) => tx`select app.set_member_contacts(${id}, ${jb(contacts)}::jsonb)`);
    ok(res, { saved: contacts.length });
  })
);
members.post(
  "/members/:id/status",
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    const input = Input.from(req.body);
    const version = input.version();
    input.oneOf("status", MEMBER_STATUSES, { required: true });
    input.text("reason", { max: 500, required: true });
    input.date("effectiveOn");
    const b = input.done();
    const result = await withActor(req, async (tx) => {
      const [{ changeMemberStatus }] = await tx`
        select app.change_member_status(${id}, ${version}, ${b.status}, ${b.reason}, ${b.effective_on ?? null}::date)`;
      return { version: changeMemberStatus };
    });
    ok(res, result);
  })
);
members.post(
  "/members/:id/skills/:skillId/verify",
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    const skillId = uuidParam(req.params.skillId);
    const input = Input.from(req.body);
    input.text("expectedUpdatedAt", { max: 40, required: true });
    input.bool("verified");
    const b = input.done();
    const result = await withActor(req, async (tx) => {
      const [{ verifyMemberSkill }] = await tx`
        select app.verify_member_skill(${id}, ${skillId}, ${b.expected_updated_at}::timestamptz, ${b.verified !== false})`;
      return { updatedAt: verifyMemberSkill };
    });
    ok(res, result);
  })
);
members.get(
  "/members/:id/audit",
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    const rows = await withActor(req, async (tx) => {
      const [{ hasOrgPerm }] = await tx`select app.has_org_perm('audit.read')`;
      if (!hasOrgPerm) throw new ApiError(403, "FORBIDDEN", "\u0E04\u0E38\u0E13\u0E44\u0E21\u0E48\u0E21\u0E35\u0E2A\u0E34\u0E17\u0E18\u0E34\u0E4C\u0E14\u0E39\u0E1A\u0E31\u0E19\u0E17\u0E36\u0E01\u0E01\u0E32\u0E23\u0E15\u0E23\u0E27\u0E08\u0E2A\u0E2D\u0E1A");
      return tx`
        select l.id, l.event_at, l.action, l.entity_type, l.outcome, l.reason, l.metadata, l.request_id,
               ua.email_normalized as actor_email
        from public.audit_logs l left join public.user_accounts ua on ua.user_id = l.actor_user_id
        where l.entity_id = ${id} or l.metadata ->> 'member_id' = ${id}::text
        order by l.event_at desc limit 100`;
    });
    ok(res, rows);
  })
);

// server/p1/routes/imports.ts
var COLUMN_LABELS = {
  ...Object.fromEntries(IMPORT_COLUMNS.map((c) => [c.key, c.th])),
  row: "\u0E17\u0E31\u0E49\u0E07\u0E41\u0E16\u0E27",
  contacts: "\u0E0A\u0E48\u0E2D\u0E07\u0E17\u0E32\u0E07\u0E15\u0E34\u0E14\u0E15\u0E48\u0E2D"
};
var imports = Router7();
var upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: IMPORT_MAX_BYTES, files: 1, fields: 4 } });
async function need2(tx, code) {
  const [{ allowed }] = await tx`select app.has_perm(${code}) as allowed`;
  if (!allowed) throw new ApiError(403, "FORBIDDEN", "\u0E04\u0E38\u0E13\u0E44\u0E21\u0E48\u0E21\u0E35\u0E2A\u0E34\u0E17\u0E18\u0E34\u0E4C\u0E17\u0E33\u0E23\u0E32\u0E22\u0E01\u0E32\u0E23\u0E19\u0E35\u0E49");
}
function sendSheet(res, rows, name, format) {
  const safe = rows.map((r) => r.map(escapeCell));
  if (format === "xlsx") {
    const ws = XLSX2.utils.aoa_to_sheet(safe);
    const wb = XLSX2.utils.book_new();
    XLSX2.utils.book_append_sheet(wb, ws, "data");
    const buf = XLSX2.write(wb, { type: "buffer", bookType: "xlsx" });
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${name}.xlsx"`);
    res.send(buf);
    return;
  }
  const csv = safe.map((r) => r.map((c) => /[",\r\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c).join(",")).join("\r\n");
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${name}.csv"`);
  res.send("\uFEFF" + csv);
}
imports.get(
  "/imports/template",
  h(async (req, res) => {
    await withActor(req, (tx) => need2(tx, "imports.manage"));
    const format = req.query.format === "xlsx" ? "xlsx" : "csv";
    sendSheet(
      res,
      [
        IMPORT_COLUMNS.map((c) => c.key),
        IMPORT_COLUMNS.map((c) => "note" in c ? `${c.th} \u2014 ${c.note}` : c.th)
      ],
      "kku-startup-member-import-template",
      format
    );
  })
);
imports.get(
  "/imports",
  h(async (req, res) => {
    const rows = await withActor(req, async (tx) => {
      await need2(tx, "imports.manage");
      return tx`
        select id, mode, status, row_count, valid_count, error_count, summary, created_at, committed_at, expires_at
        from public.import_jobs order by created_at desc limit 50`;
    });
    ok(res, rows);
  })
);
imports.post(
  "/imports/preview",
  rateLimit("import", 20, 6e4),
  upload.single("file"),
  h(async (req, res) => {
    const file = req.file;
    if (!file) throw new ApiError(400, "VALIDATION", "\u0E01\u0E23\u0E38\u0E13\u0E32\u0E40\u0E25\u0E37\u0E2D\u0E01\u0E44\u0E1F\u0E25\u0E4C", { file: "\u0E01\u0E23\u0E38\u0E13\u0E32\u0E40\u0E25\u0E37\u0E2D\u0E01\u0E44\u0E1F\u0E25\u0E4C" });
    const mode = req.body?.mode === "UPDATE" ? "UPDATE" : "CREATE_ONLY";
    const key = String(req.body?.idempotencyKey ?? "");
    if (!isUuid(key)) throw new ApiError(400, "VALIDATION", "idempotencyKey \u0E44\u0E21\u0E48\u0E16\u0E39\u0E01\u0E15\u0E49\u0E2D\u0E07");
    const sha = createHash("sha256").update(file.buffer).digest("hex");
    const sheet = readSheet(file.buffer, file.originalname || "upload");
    if (sheet.length < 2) throw new ApiError(400, "VALIDATION", "\u0E44\u0E21\u0E48\u0E1E\u0E1A\u0E41\u0E16\u0E27\u0E02\u0E49\u0E2D\u0E21\u0E39\u0E25 (\u0E41\u0E16\u0E27\u0E41\u0E23\u0E01\u0E15\u0E49\u0E2D\u0E07\u0E40\u0E1B\u0E47\u0E19\u0E2B\u0E31\u0E27\u0E04\u0E2D\u0E25\u0E31\u0E21\u0E19\u0E4C)");
    const { map, unknown } = mapHeaders(sheet[0]);
    let body = sheet.slice(1);
    if (body[0] && body[0].some((c, i) => map[i] && IMPORT_COLUMNS.some((col) => "note" in col && c.startsWith(`${col.th} \u2014 `)))) {
      body = body.slice(1);
    }
    if (body.length === 0) throw new ApiError(400, "VALIDATION", "\u0E44\u0E21\u0E48\u0E1E\u0E1A\u0E41\u0E16\u0E27\u0E02\u0E49\u0E2D\u0E21\u0E39\u0E25");
    if (body.length > IMPORT_MAX_ROWS) throw new ApiError(400, "VALIDATION", `\u0E19\u0E33\u0E40\u0E02\u0E49\u0E32\u0E44\u0E14\u0E49\u0E04\u0E23\u0E31\u0E49\u0E07\u0E25\u0E30\u0E44\u0E21\u0E48\u0E40\u0E01\u0E34\u0E19 ${IMPORT_MAX_ROWS} \u0E41\u0E16\u0E27`);
    const result = await withActor(req, async (tx) => {
      await need2(tx, "imports.manage");
      const faculties = await tx`select id, code from public.faculties where is_active`;
      const majors = await tx`select m.id, m.code, f.code as faculty_code, m.faculty_id from public.majors m
                              join public.faculties f on f.id = m.faculty_id where m.is_active`;
      const lookups = {
        faculties: new Map(faculties.map((f) => [f.code, f.id])),
        majors: new Map(majors.map((m) => [`${m.facultyCode}/${m.code}`, { id: m.id, facultyId: m.facultyId }]))
      };
      const errors = [];
      const payloads = [];
      const studentIds = /* @__PURE__ */ new Map();
      const memberCodes = /* @__PURE__ */ new Map();
      const names = /* @__PURE__ */ new Map();
      const warnings = [];
      body.forEach((cells, i) => {
        const rowNo = i + 2;
        const record = {};
        map.forEach((k, idx) => {
          if (k) record[k] = cells[idx] ?? "";
        });
        const built = buildRow(record, rowNo, mode, lookups);
        errors.push(...built.errors);
        const sid = record.student_id?.trim().toUpperCase();
        if (sid) {
          if (studentIds.has(sid)) errors.push({ row: rowNo, field: "student_id", message: `\u0E23\u0E2B\u0E31\u0E2A\u0E19\u0E31\u0E01\u0E28\u0E36\u0E01\u0E29\u0E32\u0E0B\u0E49\u0E33\u0E01\u0E31\u0E1A\u0E41\u0E16\u0E27 ${studentIds.get(sid)}` });
          else studentIds.set(sid, rowNo);
        }
        const code = record.member_code?.trim();
        if (mode === "UPDATE" && code) {
          if (memberCodes.has(code)) errors.push({ row: rowNo, field: "member_code", message: `\u0E23\u0E2B\u0E31\u0E2A\u0E2A\u0E21\u0E32\u0E0A\u0E34\u0E01\u0E0B\u0E49\u0E33\u0E01\u0E31\u0E1A\u0E41\u0E16\u0E27 ${memberCodes.get(code)}` });
          else memberCodes.set(code, rowNo);
        }
        const name = `${record.first_name_th ?? ""} ${record.last_name_th ?? ""}`.trim().toLowerCase();
        if (mode === "CREATE_ONLY" && name) {
          if (names.has(name)) warnings.push({ row: rowNo, field: "first_name_th", message: `\u0E0A\u0E37\u0E48\u0E2D\u0E0B\u0E49\u0E33\u0E01\u0E31\u0E1A\u0E41\u0E16\u0E27 ${names.get(name)} \u2014 \u0E15\u0E23\u0E27\u0E08\u0E2A\u0E2D\u0E1A\u0E27\u0E48\u0E32\u0E44\u0E21\u0E48\u0E43\u0E0A\u0E48\u0E04\u0E19\u0E40\u0E14\u0E35\u0E22\u0E27\u0E01\u0E31\u0E19` });
          else names.set(name, rowNo);
        }
        if (built.payload) payloads.push(built.payload);
      });
      if (studentIds.size) {
        const ids = [...studentIds.keys()];
        const existing = await tx`
          select upper(p.student_id) as sid, m.member_code from public.member_private p join public.members m on m.id = p.member_id
          where upper(p.student_id) = any(${ids})`;
        for (const e of existing) {
          const row = studentIds.get(e.sid);
          const updatingSame = mode === "UPDATE" && body[row - 2] && map.includes("member_code") && body[row - 2][map.indexOf("member_code")] === e.memberCode;
          if (!updatingSame) errors.push({ row, field: "student_id", message: "\u0E23\u0E2B\u0E31\u0E2A\u0E19\u0E31\u0E01\u0E28\u0E36\u0E01\u0E29\u0E32\u0E19\u0E35\u0E49\u0E21\u0E35\u0E43\u0E19\u0E17\u0E30\u0E40\u0E1A\u0E35\u0E22\u0E19\u0E41\u0E25\u0E49\u0E27" });
        }
      }
      if (mode === "CREATE_ONLY" && names.size) {
        const existing = await tx`
          select lower(first_name_th || ' ' || last_name_th) as name from public.members
          where lower(first_name_th || ' ' || last_name_th) = any(${[...names.keys()]})`;
        for (const e of existing) {
          warnings.push({ row: names.get(e.name), field: "first_name_th", message: "\u0E21\u0E35\u0E2A\u0E21\u0E32\u0E0A\u0E34\u0E01\u0E0A\u0E37\u0E48\u0E2D\u0E19\u0E35\u0E49\u0E43\u0E19\u0E17\u0E30\u0E40\u0E1A\u0E35\u0E22\u0E19\u0E41\u0E25\u0E49\u0E27 \u2014 \u0E15\u0E23\u0E27\u0E08\u0E2A\u0E2D\u0E1A\u0E01\u0E48\u0E2D\u0E19\u0E22\u0E37\u0E19\u0E22\u0E31\u0E19" });
        }
      }
      if (mode === "UPDATE" && memberCodes.size) {
        const existing = await tx`select member_code, version from public.members where member_code = any(${[...memberCodes.keys()]})`;
        const found = new Map(existing.map((e) => [e.memberCode, Number(e.version)]));
        for (const [code, row] of memberCodes) {
          const version = Number(body[row - 2][map.indexOf("expected_version")]);
          if (!found.has(code)) errors.push({ row, field: "member_code", message: "\u0E44\u0E21\u0E48\u0E1E\u0E1A\u0E23\u0E2B\u0E31\u0E2A\u0E2A\u0E21\u0E32\u0E0A\u0E34\u0E01\u0E19\u0E35\u0E49 \u0E2B\u0E23\u0E37\u0E2D\u0E44\u0E21\u0E48\u0E21\u0E35\u0E2A\u0E34\u0E17\u0E18\u0E34\u0E4C\u0E41\u0E01\u0E49\u0E44\u0E02" });
          else if (found.get(code) !== version) errors.push({ row, field: "expected_version", message: "\u0E02\u0E49\u0E2D\u0E21\u0E39\u0E25\u0E16\u0E39\u0E01\u0E41\u0E01\u0E49\u0E44\u0E02\u0E2B\u0E25\u0E31\u0E07\u0E2A\u0E48\u0E07\u0E2D\u0E2D\u0E01 \u0E01\u0E23\u0E38\u0E13\u0E32\u0E2A\u0E48\u0E07\u0E2D\u0E2D\u0E01\u0E44\u0E1F\u0E25\u0E4C\u0E43\u0E2B\u0E21\u0E48" });
        }
      }
      errors.sort((a, b) => a.row - b.row);
      const errorRows = new Set(errors.map((e) => e.row)).size;
      const summary = {
        unknown_columns: unknown.slice(0, 20),
        errors: errors.slice(0, 300),
        warnings: warnings.slice(0, 100)
      };
      const [{ staged }] = await tx`
        select app.stage_import(${jb({
        idempotency_key: key,
        file_sha256: sha,
        mode,
        row_count: body.length,
        valid_count: body.length - errorRows,
        error_count: errors.length,
        summary,
        rows: errors.length ? [] : payloads
      })}::jsonb) as staged`;
      return {
        job: staged,
        mode,
        rowCount: body.length,
        validCount: body.length - errorRows,
        errorCount: errors.length,
        errors: summary.errors,
        warnings: summary.warnings,
        unknownColumns: summary.unknown_columns,
        columnLabels: COLUMN_LABELS,
        sample: errors.length ? [] : payloads.slice(0, 5)
      };
    });
    ok(res, result);
  })
);
imports.post(
  "/imports/:id/commit",
  rateLimit("import", 20, 6e4),
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    try {
      const result = await withActor(req, async (tx) => (await tx`select app.commit_import(${id}) as r`)[0].r);
      ok(res, result);
    } catch (err) {
      const code = err?.code ?? "UNKNOWN";
      if (!["KK404", "42501"].includes(code)) {
        try {
          await withActor(req, (tx) => tx`select app.fail_import(${id}, ${code})`);
        } catch {
        }
      }
      throw err;
    }
  })
);
var BASIC_FIELDS = {
  member_code: "\u0E23\u0E2B\u0E31\u0E2A\u0E2A\u0E21\u0E32\u0E0A\u0E34\u0E01",
  version: "\u0E40\u0E27\u0E2D\u0E23\u0E4C\u0E0A\u0E31\u0E19",
  honorific: "\u0E04\u0E33\u0E19\u0E33\u0E2B\u0E19\u0E49\u0E32",
  first_name_th: "\u0E0A\u0E37\u0E48\u0E2D (\u0E44\u0E17\u0E22)",
  last_name_th: "\u0E19\u0E32\u0E21\u0E2A\u0E01\u0E38\u0E25 (\u0E44\u0E17\u0E22)",
  first_name_en: "\u0E0A\u0E37\u0E48\u0E2D (\u0E2D\u0E31\u0E07\u0E01\u0E24\u0E29)",
  last_name_en: "\u0E19\u0E32\u0E21\u0E2A\u0E01\u0E38\u0E25 (\u0E2D\u0E31\u0E07\u0E01\u0E24\u0E29)",
  nickname: "\u0E0A\u0E37\u0E48\u0E2D\u0E40\u0E25\u0E48\u0E19",
  member_type: "\u0E1B\u0E23\u0E30\u0E40\u0E20\u0E17\u0E2A\u0E21\u0E32\u0E0A\u0E34\u0E01",
  status: "\u0E2A\u0E16\u0E32\u0E19\u0E30",
  joined_on: "\u0E27\u0E31\u0E19\u0E17\u0E35\u0E48\u0E40\u0E02\u0E49\u0E32\u0E23\u0E48\u0E27\u0E21",
  faculty: "\u0E04\u0E13\u0E30",
  major: "\u0E2A\u0E32\u0E02\u0E32",
  year_of_study: "\u0E0A\u0E31\u0E49\u0E19\u0E1B\u0E35",
  department: "\u0E1D\u0E48\u0E32\u0E22",
  position: "\u0E15\u0E33\u0E41\u0E2B\u0E19\u0E48\u0E07"
};
var SENSITIVE_FIELDS = {
  student_id: { label: "\u0E23\u0E2B\u0E31\u0E2A\u0E19\u0E31\u0E01\u0E28\u0E36\u0E01\u0E29\u0E32", perm: "members.private.read" },
  kku_email: { label: "\u0E2D\u0E35\u0E40\u0E21\u0E25 KKU", perm: "contacts.private.read" },
  personal_email: { label: "\u0E2D\u0E35\u0E40\u0E21\u0E25\u0E2A\u0E48\u0E27\u0E19\u0E15\u0E31\u0E27", perm: "contacts.private.read" },
  phone: { label: "\u0E40\u0E1A\u0E2D\u0E23\u0E4C\u0E42\u0E17\u0E23", perm: "contacts.private.read" },
  line: { label: "LINE ID", perm: "contacts.private.read" }
};
imports.post(
  "/members/export",
  rateLimit("export", 10, 6e4),
  h(async (req, res) => {
    const body = req.body ?? {};
    const format = body.format === "xlsx" ? "xlsx" : "csv";
    const requested = Array.isArray(body.fields) ? body.fields.filter((f) => typeof f === "string") : [];
    const fields = requested.filter((f) => f in BASIC_FIELDS || f in SENSITIVE_FIELDS);
    if (!fields.length || fields.length !== requested.length) {
      throw new ApiError(400, "VALIDATION", "\u0E40\u0E25\u0E37\u0E2D\u0E01\u0E04\u0E2D\u0E25\u0E31\u0E21\u0E19\u0E4C\u0E17\u0E35\u0E48\u0E15\u0E49\u0E2D\u0E07\u0E01\u0E32\u0E23\u0E2A\u0E48\u0E07\u0E2D\u0E2D\u0E01", { fields: "\u0E21\u0E35\u0E04\u0E2D\u0E25\u0E31\u0E21\u0E19\u0E4C\u0E17\u0E35\u0E48\u0E44\u0E21\u0E48\u0E2D\u0E19\u0E38\u0E0D\u0E32\u0E15 \u0E2B\u0E23\u0E37\u0E2D\u0E22\u0E31\u0E07\u0E44\u0E21\u0E48\u0E44\u0E14\u0E49\u0E40\u0E25\u0E37\u0E2D\u0E01" });
    }
    const sensitive = fields.filter((f) => f in SENSITIVE_FIELDS);
    const filters = readFilters(body.filters && typeof body.filters === "object" ? body.filters : {});
    const rows = await withActor(req, async (tx) => {
      await need2(tx, "exports.basic");
      if (sensitive.length) {
        await need2(tx, "exports.sensitive");
        for (const f of sensitive) await need2(tx, SENSITIVE_FIELDS[f].perm);
      }
      const data = await tx`
        select m.member_code, m.version, m.honorific, m.first_name_th, m.last_name_th, m.first_name_en, m.last_name_en,
               m.nickname, m.member_type, m.status, m.joined_on, fa.name_th as faculty, mj.name_th as major, ma.year_of_study,
               pa.department_th as department, pa.position_th as position
               ${sensitive.includes("student_id") ? tx`, (select student_id from public.member_private x where x.member_id = m.id) as student_id` : tx``}
               ${sensitive.includes("kku_email") ? tx`, (select value from public.member_contacts c where c.member_id = m.id and c.kind = 'KKU_EMAIL') as kku_email` : tx``}
               ${sensitive.includes("personal_email") ? tx`, (select value from public.member_contacts c where c.member_id = m.id and c.kind = 'PERSONAL_EMAIL') as personal_email` : tx``}
               ${sensitive.includes("phone") ? tx`, (select value from public.member_contacts c where c.member_id = m.id and c.kind = 'PHONE') as phone` : tx``}
               ${sensitive.includes("line") ? tx`, (select value from public.member_contacts c where c.member_id = m.id and c.kind = 'LINE') as line` : tx``}
        ${memberRows(tx, filters)}
        order by m.member_code
        limit 5000`;
      await tx`select app.log_access(${sensitive.length ? "export.sensitive" : "export.basic"}, 'member', null,
                                     ${jb({ fields, count: data.length, format })}::jsonb)`;
      return data;
    });
    const header = fields.map((f) => f in BASIC_FIELDS ? BASIC_FIELDS[f] : SENSITIVE_FIELDS[f].label);
    const out = rows.map(
      (r) => fields.map((f) => {
        const camelKey = f.replace(/_([a-z])/g, (_m, c) => c.toUpperCase());
        const value = r[camelKey];
        if (f === "member_type") return LABEL.memberType[value] ?? value;
        if (f === "status") return LABEL.memberStatus[value] ?? value;
        return value ?? "";
      })
    );
    const stamp = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(/* @__PURE__ */ new Date());
    sendSheet(res, [header, ...out], `kku-startup-members-${stamp}`, format);
  })
);

// server/p1/routes/me.ts
import { Router as Router8 } from "express";
import multer2 from "multer";
var me = Router8();
var upload2 = multer2({ storage: multer2.memoryStorage(), limits: { fileSize: PHOTO_MAX_BYTES, files: 1, fields: 0 } });
me.get(
  "/session",
  rateLimit("session", 120, 6e4),
  h(async (req, res) => {
    const data = await withActor(req, async (tx) => {
      const [{ ensureUserAccount: account }] = await tx`select app.ensure_user_account()`;
      const [{ myAccess: access }] = await tx`select app.my_access()`;
      const [term] = await tx`
        select id, code, name_th, name_en, starts_on, ends_on, status
        from public.academic_terms where status = 'CURRENT'`;
      let member = null;
      const memberId = access?.account?.memberId;
      if (memberId) {
        [member] = await tx`
          select m.id, m.member_code, m.first_name_th, m.last_name_th, m.nickname, m.honorific, m.status, m.member_type,
                 (mp.photo_object_path is not null) as has_photo
          from public.members m left join public.member_profiles mp on mp.member_id = m.id
          where m.id = ${memberId}`;
      }
      return { account, access, member: member ?? null, currentTerm: term ?? null };
    });
    ok(res, data);
  })
);
me.post(
  "/auth/accept-invitation",
  rateLimit("accept-invitation", 10, 15 * 6e4),
  h(async (req, res) => {
    const input = Input.from(req.body);
    input.text("token", { max: 64, required: true, pattern: /^[0-9a-f]{64}$/, patternMessage: "\u0E25\u0E34\u0E07\u0E01\u0E4C\u0E04\u0E33\u0E40\u0E0A\u0E34\u0E0D\u0E44\u0E21\u0E48\u0E16\u0E39\u0E01\u0E15\u0E49\u0E2D\u0E07" });
    const { token } = input.done();
    const result = await withActor(req, async (tx) => {
      const [{ acceptInvitation }] = await tx`select app.accept_invitation(${token})`;
      return acceptInvitation;
    });
    ok(res, result);
  })
);
async function myMemberId(tx) {
  const [{ myMemberId: id }] = await tx`select app.my_member_id()`;
  if (!id) throw new ApiError(403, "FORBIDDEN", "\u0E1A\u0E31\u0E0D\u0E0A\u0E35\u0E19\u0E35\u0E49\u0E22\u0E31\u0E07\u0E44\u0E21\u0E48\u0E44\u0E14\u0E49\u0E40\u0E0A\u0E37\u0E48\u0E2D\u0E21\u0E01\u0E31\u0E1A\u0E17\u0E30\u0E40\u0E1A\u0E35\u0E22\u0E19\u0E2A\u0E21\u0E32\u0E0A\u0E34\u0E01");
  return id;
}
me.get(
  "/me/profile",
  h(async (req, res) => {
    const data = await withActor(req, async (tx) => {
      const id = await myMemberId(tx);
      const detail = await loadMemberDetail(tx, id, { self: true });
      if (!detail) throw new ApiError(403, "FORBIDDEN", "\u0E22\u0E31\u0E07\u0E44\u0E21\u0E48\u0E21\u0E35\u0E2A\u0E34\u0E17\u0E18\u0E34\u0E4C\u0E14\u0E39\u0E42\u0E1B\u0E23\u0E44\u0E1F\u0E25\u0E4C \u2014 \u0E23\u0E2D\u0E01\u0E32\u0E23\u0E41\u0E15\u0E48\u0E07\u0E15\u0E31\u0E49\u0E07\u0E2B\u0E23\u0E37\u0E2D\u0E21\u0E2D\u0E1A\u0E2A\u0E34\u0E17\u0E18\u0E34\u0E4C");
      return detail;
    });
    ok(res, data);
  })
);
me.patch(
  "/me/profile",
  h(async (req, res) => {
    const input = Input.from(req.body);
    const version = input.version();
    input.text("nickname", { max: 100 });
    const payload = { ...input.out };
    const profile = parseProfile(input);
    if (profile) payload.profile = profile;
    for (const k of Object.keys(req.body ?? {})) {
      if (!["version", "nickname", "profile"].includes(k)) input.fail(k, "\u0E41\u0E01\u0E49\u0E44\u0E02\u0E0A\u0E48\u0E2D\u0E07\u0E19\u0E35\u0E49\u0E40\u0E2D\u0E07\u0E44\u0E21\u0E48\u0E44\u0E14\u0E49 (\u0E15\u0E34\u0E14\u0E15\u0E48\u0E2D\u0E1C\u0E39\u0E49\u0E14\u0E39\u0E41\u0E25\u0E17\u0E30\u0E40\u0E1A\u0E35\u0E22\u0E19)");
    }
    input.done();
    const result = await withActor(req, async (tx) => {
      const [{ updateOwnProfile }] = await tx`select app.update_own_profile(${version}, ${jb(payload)}::jsonb)`;
      return { version: updateOwnProfile };
    });
    ok(res, result);
  })
);
me.put(
  "/me/contacts",
  h(async (req, res) => {
    const input = Input.from(req.body);
    const contacts = parseContacts(input.raw("contacts"), (k, m) => input.fail(k, m));
    input.done();
    await withActor(req, async (tx) => {
      const id = await myMemberId(tx);
      await tx`select app.set_member_contacts(${id}, ${jb(contacts)}::jsonb)`;
    });
    ok(res, { saved: contacts.length });
  })
);
me.put(
  "/me/skills/:skillId",
  h(async (req, res) => {
    const skillId = uuidParam(req.params.skillId);
    const errors = {};
    const skill = parseSkill({ ...req.body ?? {}, skillId }, (k, m) => errors[k] = m);
    if (Object.keys(errors).length) throw new ApiError(400, "VALIDATION", "\u0E01\u0E23\u0E38\u0E13\u0E32\u0E15\u0E23\u0E27\u0E08\u0E2A\u0E2D\u0E1A\u0E02\u0E49\u0E2D\u0E21\u0E39\u0E25\u0E17\u0E35\u0E48\u0E01\u0E23\u0E2D\u0E01", errors);
    await withActor(req, async (tx) => {
      const id = await myMemberId(tx);
      await tx`select app.set_member_skill(${id}, ${jb(skill)}::jsonb)`;
    });
    ok(res, { saved: true });
  })
);
me.delete(
  "/me/skills/:skillId",
  h(async (req, res) => {
    const skillId = uuidParam(req.params.skillId);
    await withActor(req, async (tx) => {
      const id = await myMemberId(tx);
      await tx`select app.remove_member_skill(${id}, ${skillId})`;
    });
    ok(res, { removed: true });
  })
);
async function replacePhoto(req, memberId, file) {
  const data = file ? await normalizePhoto(file) : null;
  let newKey = null;
  try {
    const oldKey = await withActor(req, async (tx) => {
      const id = memberId ?? await myMemberId(tx);
      if (data) {
        newKey = newPhotoKey(id);
        await photoStore.put(newKey, data);
      }
      const [{ setMemberPhoto }] = await tx`select app.set_member_photo(${id}, ${newKey})`;
      return setMemberPhoto;
    });
    if (oldKey && oldKey !== newKey) await photoStore.remove(oldKey).catch(() => {
    });
    return { hasPhoto: Boolean(newKey) };
  } catch (error) {
    if (newKey) await photoStore.remove(newKey).catch(() => {
    });
    throw error;
  }
}
function singleFile(req, res) {
  return new Promise((resolve, reject) => {
    upload2.single("photo")(req, res, (err) => {
      if (err) {
        const code = err.code;
        return reject(new ApiError(400, "VALIDATION", code === "LIMIT_FILE_SIZE" ? "\u0E44\u0E1F\u0E25\u0E4C\u0E23\u0E39\u0E1B\u0E15\u0E49\u0E2D\u0E07\u0E21\u0E35\u0E02\u0E19\u0E32\u0E14\u0E44\u0E21\u0E48\u0E40\u0E01\u0E34\u0E19 2 MB" : "\u0E2D\u0E31\u0E1B\u0E42\u0E2B\u0E25\u0E14\u0E44\u0E1F\u0E25\u0E4C\u0E44\u0E21\u0E48\u0E2A\u0E33\u0E40\u0E23\u0E47\u0E08"));
      }
      const file = req.file;
      if (!file) return reject(new ApiError(400, "VALIDATION", "\u0E01\u0E23\u0E38\u0E13\u0E32\u0E40\u0E25\u0E37\u0E2D\u0E01\u0E44\u0E1F\u0E25\u0E4C\u0E23\u0E39\u0E1B"));
      resolve(file.buffer);
    });
  });
}
me.post(
  "/me/photo",
  rateLimit("photo", 20, 10 * 6e4),
  h(async (req, res) => ok(res, await replacePhoto(req, null, await singleFile(req, res))))
);
me.delete("/me/photo", h(async (req, res) => ok(res, await replacePhoto(req, null, null))));
me.post(
  "/members/:id/photo",
  rateLimit("photo", 20, 10 * 6e4),
  h(async (req, res) => ok(res, await replacePhoto(req, uuidParam(req.params.id), await singleFile(req, res))))
);
me.delete("/members/:id/photo", h(async (req, res) => ok(res, await replacePhoto(req, uuidParam(req.params.id), null))));
me.get(
  "/members/:id/photo",
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    const key = await withActor(req, async (tx) => {
      const [{ photoPathFor }] = await tx`select app.photo_path_for(${id})`;
      return photoPathFor;
    });
    const data = key ? await photoStore.get(key) : null;
    if (!data) throw new ApiError(404, "NOT_FOUND", "\u0E44\u0E21\u0E48\u0E1E\u0E1A\u0E23\u0E39\u0E1B");
    res.setHeader("Content-Type", "image/webp");
    res.setHeader("Cache-Control", "private, max-age=60");
    res.setHeader("Content-Security-Policy", "default-src 'none'");
    res.send(data);
  })
);

// server/p1/routes/notifications.ts
import { Router as Router9 } from "express";

// server/p1/push.ts
import webpush from "web-push";
var pushEnabled = Boolean(env.vapidPublicKey && env.vapidPrivateKey);
var PUSH_HOST_SUFFIXES = [
  "fcm.googleapis.com",
  // Chrome, Edge (Android), Opera, Samsung Internet
  "push.services.mozilla.com",
  // Firefox
  "notify.windows.com",
  // Edge on Windows
  "push.apple.com"
  // Safari / iOS home-screen apps
];
function isAllowedPushEndpoint(endpoint) {
  let url;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port && url.port !== "443") return false;
  const host = url.hostname.toLowerCase();
  return PUSH_HOST_SUFFIXES.some((s) => host === s || host.endsWith(`.${s}`));
}
var MAX_STREAMS_PER_USER = 6;
var streams = /* @__PURE__ */ new Map();
function addStream(userId, res) {
  let set = streams.get(userId);
  if (!set) streams.set(userId, set = /* @__PURE__ */ new Set());
  if (set.size >= MAX_STREAMS_PER_USER) {
    const oldest = set.values().next().value;
    if (oldest) {
      set.delete(oldest);
      oldest.end();
    }
  }
  set.add(res);
  return () => {
    set.delete(res);
    if (set.size === 0) streams.delete(userId);
  };
}
function writeEvent(res, event, data) {
  res.write(`event: ${event}
data: ${JSON.stringify(data)}

`);
}
function broadcastToUser(userId, event, data) {
  for (const res of streams.get(userId) ?? []) writeEvent(res, event, data);
}
function publishUnread(userId, unread) {
  broadcastToUser(userId, "unread", { unread });
}

// server/p1/routes/notifications.ts
var notifications = Router9();
var SELECT = `id, kind, priority, title, body, link, entity_type, entity_id, broadcast_id, created_at, read_at`;
notifications.get(
  "/notifications",
  h(async (req, res) => {
    const unreadOnly = q(req.query, "filter", 10) === "unread";
    const page = qInt(req.query, "page", 1, 1e3, 1);
    const pageSize = qInt(req.query, "pageSize", 1, 100, 30);
    const result = await withActor(req, async (tx) => {
      const [{ canReceiveNotifications: allowed }] = await tx`select app.can_receive_notifications()`;
      if (!allowed) throw new ApiError(403, "FORBIDDEN", "\u0E1A\u0E31\u0E0D\u0E0A\u0E35\u0E19\u0E35\u0E49\u0E23\u0E31\u0E1A\u0E01\u0E32\u0E23\u0E41\u0E08\u0E49\u0E07\u0E40\u0E15\u0E37\u0E2D\u0E19\u0E44\u0E21\u0E48\u0E44\u0E14\u0E49");
      const rows = await tx.unsafe(
        `select ${SELECT}, count(*) over () as total from public.notifications
         where user_id = auth.uid() ${unreadOnly ? "and read_at is null" : ""}
         order by created_at desc limit $1 offset $2`,
        [pageSize, (page - 1) * pageSize]
      );
      const [{ unread }] = await tx`select count(*)::int as unread from public.notifications where user_id = auth.uid() and read_at is null`;
      const total = rows.length ? Number(rows[0].total) : 0;
      return { rows: rows.map(({ total: _t, ...r }) => r), total, unread };
    });
    res.json({
      data: result.rows,
      pagination: { total: result.total, page, pageSize },
      unread: result.unread,
      requestId: res.getHeader("X-Request-Id")
    });
  })
);
notifications.get(
  "/notifications/summary",
  h(async (req, res) => {
    const data = await withActor(req, async (tx) => {
      const [{ canReceiveNotifications: allowed }] = await tx`select app.can_receive_notifications()`;
      if (!allowed) return { unread: 0, pushDevices: 0, allowed: false };
      const [{ unread }] = await tx`select count(*)::int as unread from public.notifications where user_id = auth.uid() and read_at is null`;
      const [{ myPushDeviceCount: pushDevices }] = await tx`select app.my_push_device_count()`;
      return { unread, pushDevices, allowed: true };
    });
    ok(res, { ...data, push: { enabled: pushEnabled, publicKey: pushEnabled ? env.vapidPublicKey : null } });
  })
);
notifications.post(
  "/notifications/read",
  h(async (req, res) => {
    const body = req.body ?? {};
    let ids = null;
    if (body.ids !== void 0) {
      if (!Array.isArray(body.ids) || body.ids.length > 200 || !body.ids.every((v) => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v))) {
        throw new ApiError(400, "VALIDATION", "\u0E23\u0E32\u0E22\u0E01\u0E32\u0E23\u0E41\u0E08\u0E49\u0E07\u0E40\u0E15\u0E37\u0E2D\u0E19\u0E44\u0E21\u0E48\u0E16\u0E39\u0E01\u0E15\u0E49\u0E2D\u0E07");
      }
      ids = body.ids;
    }
    const id = requireIdentity(req).id;
    const data = await withActor(req, async (tx) => {
      const [{ markNotificationsRead: changed }] = await tx`select app.mark_notifications_read(${ids ? `{${ids.join(",")}}` : null}::uuid[])`;
      const [{ unread }] = await tx`select count(*)::int as unread from public.notifications where user_id = auth.uid() and read_at is null`;
      return { changed, unread };
    });
    publishUnread(id, data.unread);
    ok(res, data);
  })
);
notifications.post(
  "/notifications/test",
  rateLimit("notification-test", 6, 10 * 6e4),
  h(async (req, res) => {
    const data = await withActor(req, async (tx) => {
      const [{ sendTestNotification: id }] = await tx`select app.send_test_notification()`;
      return { id };
    });
    ok(res, { ...data, push: pushEnabled });
  })
);
notifications.get(
  "/notifications/stream",
  rateLimit("notification-stream", 60, 6e4),
  h(async (req, res) => {
    const identity = requireIdentity(req);
    const unread = await withActor(req, async (tx) => {
      const [{ canReceiveNotifications: allowed }] = await tx`select app.can_receive_notifications()`;
      if (!allowed) throw new ApiError(403, "FORBIDDEN", "\u0E1A\u0E31\u0E0D\u0E0A\u0E35\u0E19\u0E35\u0E49\u0E23\u0E31\u0E1A\u0E01\u0E32\u0E23\u0E41\u0E08\u0E49\u0E07\u0E40\u0E15\u0E37\u0E2D\u0E19\u0E44\u0E21\u0E48\u0E44\u0E14\u0E49");
      const [{ unread: n }] = await tx`select count(*)::int as unread from public.notifications where user_id = auth.uid() and read_at is null`;
      return n;
    });
    res.status(200);
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-store, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders();
    res.write("retry: 5000\n\n");
    writeEvent(res, "ready", { unread });
    const remove = addStream(identity.id, res);
    const heartbeat = setInterval(() => res.write(": keep-alive\n\n"), 25e3);
    const lifetime = setTimeout(() => {
      writeEvent(res, "reconnect", {});
      res.end();
    }, 10 * 6e4);
    req.on("close", () => {
      clearInterval(heartbeat);
      clearTimeout(lifetime);
      remove();
    });
  })
);
notifications.post(
  "/push/subscriptions",
  rateLimit("push-subscribe", 30, 15 * 6e4),
  h(async (req, res) => {
    if (!pushEnabled) throw new ApiError(422, "DOMAIN_RULE", "\u0E40\u0E0B\u0E34\u0E23\u0E4C\u0E1F\u0E40\u0E27\u0E2D\u0E23\u0E4C\u0E22\u0E31\u0E07\u0E44\u0E21\u0E48\u0E44\u0E14\u0E49\u0E40\u0E1B\u0E34\u0E14\u0E01\u0E32\u0E23\u0E41\u0E08\u0E49\u0E07\u0E40\u0E15\u0E37\u0E2D\u0E19\u0E41\u0E1A\u0E1A\u0E1E\u0E38\u0E0A (\u0E22\u0E31\u0E07\u0E44\u0E21\u0E48\u0E44\u0E14\u0E49\u0E15\u0E31\u0E49\u0E07\u0E04\u0E48\u0E32 VAPID)");
    const body = req.body ?? {};
    const endpoint = typeof body.endpoint === "string" ? body.endpoint.trim() : "";
    const p256dh = typeof body.keys?.p256dh === "string" ? body.keys.p256dh : "";
    const auth = typeof body.keys?.auth === "string" ? body.keys.auth : "";
    if (!endpoint || endpoint.length > 1e3 || !isAllowedPushEndpoint(endpoint)) {
      throw new ApiError(400, "VALIDATION", "\u0E40\u0E1A\u0E23\u0E32\u0E27\u0E4C\u0E40\u0E0B\u0E2D\u0E23\u0E4C\u0E19\u0E35\u0E49\u0E43\u0E0A\u0E49\u0E1A\u0E23\u0E34\u0E01\u0E32\u0E23\u0E41\u0E08\u0E49\u0E07\u0E40\u0E15\u0E37\u0E2D\u0E19\u0E17\u0E35\u0E48\u0E23\u0E30\u0E1A\u0E1A\u0E44\u0E21\u0E48\u0E23\u0E2D\u0E07\u0E23\u0E31\u0E1A");
    }
    if (!/^[A-Za-z0-9_-]{40,200}={0,2}$/.test(p256dh) || !/^[A-Za-z0-9_-]{10,100}={0,2}$/.test(auth)) {
      throw new ApiError(400, "VALIDATION", "\u0E02\u0E49\u0E2D\u0E21\u0E39\u0E25\u0E01\u0E32\u0E23\u0E25\u0E07\u0E17\u0E30\u0E40\u0E1A\u0E35\u0E22\u0E19\u0E2D\u0E38\u0E1B\u0E01\u0E23\u0E13\u0E4C\u0E44\u0E21\u0E48\u0E16\u0E39\u0E01\u0E15\u0E49\u0E2D\u0E07");
    }
    const agent = String(req.headers["user-agent"] ?? "").replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 300) || null;
    const data = await withActor(req, async (tx) => {
      const [{ savePushSubscription: id }] = await tx`select app.save_push_subscription(${endpoint}, ${p256dh}, ${auth}, ${agent})`;
      const [{ myPushDeviceCount: devices }] = await tx`select app.my_push_device_count()`;
      return { id, devices };
    });
    ok(res, data);
  })
);
notifications.post(
  "/push/unsubscribe",
  h(async (req, res) => {
    const body = req.body ?? {};
    const endpoint = typeof body.endpoint === "string" ? body.endpoint.trim().slice(0, 1e3) : "";
    if (!endpoint) throw new ApiError(400, "VALIDATION", "\u0E44\u0E21\u0E48\u0E1E\u0E1A\u0E2D\u0E38\u0E1B\u0E01\u0E23\u0E13\u0E4C\u0E17\u0E35\u0E48\u0E08\u0E30\u0E22\u0E01\u0E40\u0E25\u0E34\u0E01");
    const data = await withActor(req, async (tx) => {
      const [{ deletePushSubscription: removed }] = await tx`select app.delete_push_subscription(${endpoint})`;
      return { removed };
    });
    ok(res, data);
  })
);
notifications.get(
  "/notifications/broadcast-targets",
  h(async (req, res) => {
    const data = await withActor(req, async (tx) => {
      const [{ broadcastTargets }] = await tx`select app.broadcast_targets()`;
      return broadcastTargets;
    });
    ok(res, data);
  })
);
notifications.get(
  "/notifications/broadcasts",
  h(async (req, res) => {
    const data = await withActor(req, async (tx) => {
      const [{ broadcastHistory }] = await tx`select app.broadcast_history(30)`;
      return broadcastHistory.map(
        (r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k.replace(/_([a-z])/g, (_m, c) => c.toUpperCase()), v]))
      );
    });
    ok(res, data);
  })
);
notifications.post(
  "/notifications/broadcasts",
  rateLimit("broadcast", 10, 10 * 6e4),
  h(async (req, res) => {
    const input = Input.from(req.body);
    input.oneOf("audience", ["ALL", "DEPARTMENT"], { required: true });
    input.uuid("departmentId");
    input.oneOf("priority", ["NORMAL", "HIGH"]);
    input.text("title", { max: 120, required: true });
    input.text("body", { max: 1e3, required: true });
    input.text("link", {
      max: 300,
      pattern: /^\/(?!\/)[A-Za-z0-9/_.?=&%-]*$/,
      patternMessage: "\u0E25\u0E34\u0E07\u0E01\u0E4C\u0E15\u0E49\u0E2D\u0E07\u0E40\u0E1B\u0E47\u0E19\u0E2B\u0E19\u0E49\u0E32\u0E43\u0E19\u0E23\u0E30\u0E1A\u0E1A \u0E40\u0E0A\u0E48\u0E19 /directory"
    });
    const out = input.out;
    if (out.audience === "DEPARTMENT" && !out.department_id) input.fail("departmentId", "\u0E01\u0E23\u0E38\u0E13\u0E32\u0E40\u0E25\u0E37\u0E2D\u0E01\u0E1D\u0E48\u0E32\u0E22");
    const payload = input.done();
    const data = await withActor(req, async (tx) => {
      const [{ sendBroadcast }] = await tx`select app.send_broadcast(${jb(payload)})`;
      return sendBroadcast;
    });
    ok(res, data);
  })
);

// server/p1/routes/organization.ts
import { Router as Router10 } from "express";
var organization = Router10();
async function requirePerm(tx, code) {
  const [{ hasPerm }] = await tx`select app.has_perm(${code})`;
  if (!hasPerm) throw new ApiError(403, "FORBIDDEN", "\u0E04\u0E38\u0E13\u0E44\u0E21\u0E48\u0E21\u0E35\u0E2A\u0E34\u0E17\u0E18\u0E34\u0E4C\u0E14\u0E39\u0E02\u0E49\u0E2D\u0E21\u0E39\u0E25\u0E19\u0E35\u0E49");
}
organization.get(
  "/organization/chart",
  h(async (req, res) => {
    const termId = qUuid(req.query, "termId");
    const asOf = qDate(req.query, "asOf");
    const data = await withActor(req, async (tx) => {
      const [{ orgChart }] = await tx`select app.org_chart(${termId}::uuid, ${asOf}::date)`;
      const term = orgChart.term;
      if (asOf && term && (asOf < term.startsOn || asOf >= term.endsOn)) {
        throw new ApiError(400, "VALIDATION", "\u0E27\u0E31\u0E19\u0E17\u0E35\u0E48\u0E15\u0E49\u0E2D\u0E07\u0E2D\u0E22\u0E39\u0E48\u0E20\u0E32\u0E22\u0E43\u0E19\u0E27\u0E32\u0E23\u0E30\u0E17\u0E35\u0E48\u0E40\u0E25\u0E37\u0E2D\u0E01", { asOf: "\u0E27\u0E31\u0E19\u0E17\u0E35\u0E48\u0E15\u0E49\u0E2D\u0E07\u0E2D\u0E22\u0E39\u0E48\u0E20\u0E32\u0E22\u0E43\u0E19\u0E27\u0E32\u0E23\u0E30\u0E17\u0E35\u0E48\u0E40\u0E25\u0E37\u0E2D\u0E01" });
      }
      return orgChart;
    });
    ok(res, data);
  })
);
organization.get(
  "/organization/departments",
  h(async (req, res) => {
    const data = await withActor(req, async (tx) => {
      await requirePerm(tx, "organization.read");
      const departments = await tx`
        select id, code, name_th, name_en, description_th, description_en, sort_order, is_active
        from public.departments order by sort_order, code`;
      const [{ orgChart }] = await tx`select app.org_chart(null, null)`;
      const [{ manage }] = await tx`select app.has_org_perm('departments.manage') as manage`;
      return { departments, chart: orgChart, canManage: manage };
    });
    ok(res, data);
  })
);
function departmentInput(body, create) {
  const input = Input.from(body);
  if (create) input.text("code", { max: 10, required: true, pattern: /^[A-Z]{2,10}$/, patternMessage: "\u0E43\u0E0A\u0E49\u0E15\u0E31\u0E27\u0E2D\u0E31\u0E01\u0E29\u0E23\u0E20\u0E32\u0E29\u0E32\u0E2D\u0E31\u0E07\u0E01\u0E24\u0E29\u0E1E\u0E34\u0E21\u0E1E\u0E4C\u0E43\u0E2B\u0E0D\u0E48 2\u201310 \u0E15\u0E31\u0E27" });
  input.text("nameTh", { max: 200, required: true });
  input.text("nameEn", { max: 200, required: true });
  input.text("descriptionTh", { max: 2e3 });
  input.text("descriptionEn", { max: 2e3 });
  input.int("sortOrder", { min: 0, max: 1e4 });
  input.bool("isActive");
  return input.done();
}
organization.post(
  "/organization/departments",
  h(async (req, res) => {
    const p = departmentInput(req.body, true);
    const id = await withActor(req, async (tx) => (await tx`select app.save_department(${jb(p)}::jsonb) as id`)[0].id);
    res.status(201);
    ok(res, { id });
  })
);
organization.patch(
  "/organization/departments/:id",
  h(async (req, res) => {
    const p = { ...departmentInput(req.body, false), id: uuidParam(req.params.id) };
    await withActor(req, (tx) => tx`select app.save_department(${jb(p)}::jsonb)`);
    ok(res, { saved: true });
  })
);
organization.get(
  "/organization/positions",
  h(async (req, res) => {
    const tier = q(req.query, "tier", 20);
    const dept = q(req.query, "department", 10);
    const data = await withActor(req, async (tx) => {
      await requirePerm(tx, "organization.read");
      const positions = await tx`
        select p.id, p.code, p.name_th, p.name_en, p.tier, p.department_id, d.code as department_code, d.name_th as department_th,
               p.description_th, p.description_en, p.max_concurrent_holders, p.sort_order, p.is_active
        from public.positions p left join public.departments d on d.id = p.department_id
        where true
          ${tier && TIERS.includes(tier) ? tx`and p.tier = ${tier}` : tx``}
          ${dept ? tx`and d.code = ${dept}` : tx``}
        order by p.sort_order, p.code`;
      const [{ manage }] = await tx`select app.has_org_perm('positions.manage') as manage`;
      return { positions, canManage: manage };
    });
    ok(res, data);
  })
);
function positionInput(body, create) {
  const input = Input.from(body);
  if (create) {
    input.text("code", { max: 30, required: true, pattern: /^[A-Z_]{3,30}$/, patternMessage: "\u0E43\u0E0A\u0E49 A\u2013Z \u0E41\u0E25\u0E30 _ 3\u201330 \u0E15\u0E31\u0E27" });
    input.oneOf("tier", TIERS, { required: true });
  } else if (input.has("tier")) {
    input.oneOf("tier", TIERS);
  }
  input.uuid("departmentId");
  input.text("nameTh", { max: 200, required: true });
  input.text("nameEn", { max: 200, required: true });
  input.text("descriptionTh", { max: 2e3 });
  input.text("descriptionEn", { max: 2e3 });
  input.int("maxConcurrentHolders", { min: 1, max: 100 });
  input.int("sortOrder", { min: 0, max: 1e4 });
  input.bool("isActive");
  return input.done();
}
organization.post(
  "/organization/positions",
  h(async (req, res) => {
    const p = positionInput(req.body, true);
    const id = await withActor(req, async (tx) => (await tx`select app.save_position(${jb(p)}::jsonb) as id`)[0].id);
    res.status(201);
    ok(res, { id });
  })
);
organization.patch(
  "/organization/positions/:id",
  h(async (req, res) => {
    const p = { ...positionInput(req.body, false), id: uuidParam(req.params.id) };
    await withActor(req, (tx) => tx`select app.save_position(${jb(p)}::jsonb)`);
    ok(res, { saved: true });
  })
);
organization.get(
  "/organization/terms",
  h(async (req, res) => {
    const data = await withActor(req, async (tx) => {
      const terms = await tx`
        select t.id, t.code, t.name_th, t.name_en, t.starts_on, t.ends_on, t.status, t.closed_at, t.version
        from public.academic_terms t order by t.starts_on desc`;
      const [{ manage }] = await tx`select app.has_org_perm('terms.manage') as manage`;
      const [{ today }] = await tx`select app.today()::text as today`;
      return { terms, canManage: manage, today };
    });
    ok(res, data);
  })
);
function termInput(body, create) {
  const input = Input.from(body);
  if (create) input.text("code", { max: 30, required: true, pattern: /^[A-Za-z0-9_-]{2,30}$/, patternMessage: "\u0E43\u0E0A\u0E49 A\u2013Z, 0\u20139, _ \u0E2B\u0E23\u0E37\u0E2D - 2\u201330 \u0E15\u0E31\u0E27" });
  input.text("nameTh", { max: 200, required: create });
  input.text("nameEn", { max: 200, required: create });
  input.date("startsOn", { required: create });
  input.date("endsOn", { required: create });
  const out = input.out;
  if (out.starts_on && out.ends_on && out.starts_on >= out.ends_on) input.fail("endsOn", "\u0E27\u0E31\u0E19\u0E2A\u0E34\u0E49\u0E19\u0E2A\u0E38\u0E14\u0E15\u0E49\u0E2D\u0E07\u0E2D\u0E22\u0E39\u0E48\u0E2B\u0E25\u0E31\u0E07\u0E27\u0E31\u0E19\u0E40\u0E23\u0E34\u0E48\u0E21");
  return input.done();
}
organization.post(
  "/organization/terms",
  h(async (req, res) => {
    const p = termInput(req.body, true);
    const id = await withActor(req, async (tx) => (await tx`select app.create_term(${jb(p)}::jsonb) as id`)[0].id);
    res.status(201);
    ok(res, { id });
  })
);
organization.patch(
  "/organization/terms/:id",
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    const v = Input.from(req.body).version();
    const { version: _v, ...rest } = req.body;
    const p = termInput(rest, false);
    const version = await withActor(req, async (tx) => (await tx`select app.update_term(${id}, ${v}, ${jb(p)}::jsonb) as v`)[0].v);
    ok(res, { version });
  })
);
organization.post(
  "/organization/terms/:id/activate",
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    const input = Input.from(req.body);
    const v = input.version();
    input.done();
    const version = await withActor(req, async (tx) => (await tx`select app.activate_term(${id}, ${v}) as v`)[0].v);
    ok(res, { version });
  })
);
organization.post(
  "/organization/terms/:id/close",
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    const input = Input.from(req.body);
    const v = input.version();
    input.text("reason", { max: 500, required: true });
    const { reason } = input.done();
    const result = await withActor(req, async (tx) => (await tx`select app.close_term(${id}, ${v}, ${reason}) as r`)[0].r);
    ok(res, result);
  })
);
organization.delete(
  "/organization/terms/:id",
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    await withActor(req, (tx) => tx`select app.delete_draft_term(${id})`);
    ok(res, { deleted: true });
  })
);
organization.get(
  "/appointments",
  h(async (req, res) => {
    const query = req.query;
    const termId = qUuid(query, "termId");
    const memberId = qUuid(query, "memberId");
    const status = q(query, "status", 12);
    const department = q(query, "department", 10);
    const data = await withActor(req, async (tx) => {
      const rows = await tx`
        select a.id, a.member_id, a.term_id, a.position_id, a.reports_to_appointment_id, a.starts_on, a.ends_on, a.status,
               a.is_primary, a.appointment_note, a.ended_reason, a.version, a.activated_at,
               p.code as position_code, p.name_th as position_th, p.tier, d.code as department_code, d.name_th as department_th,
               m.first_name_th, m.last_name_th, m.nickname, m.member_code,
               t.code as term_code, t.status as term_status
        from public.member_appointments a
        join public.positions p on p.id = a.position_id
        left join public.departments d on d.id = p.department_id
        left join public.members m on m.id = a.member_id
        join public.academic_terms t on t.id = a.term_id
        where a.term_id = coalesce(${termId}::uuid, app.current_term_id())
          ${memberId ? tx`and a.member_id = ${memberId}` : tx``}
          ${status ? tx`and a.status = ${status}` : tx``}
          ${department ? tx`and d.code = ${department.toUpperCase()}` : tx``}
        order by p.sort_order, a.starts_on, m.first_name_th`;
      const [perm] = await tx`select app.has_term_perm('appointments.manage', coalesce(${termId}::uuid, app.current_term_id())) as manage`;
      return { appointments: rows, canManage: perm.manage };
    });
    ok(res, data);
  })
);
organization.post(
  "/appointments",
  h(async (req, res) => {
    const input = Input.from(req.body);
    input.uuid("memberId", { required: true });
    input.uuid("termId", { required: true });
    input.uuid("positionId", { required: true });
    input.uuid("reportsToAppointmentId");
    input.date("startsOn", { required: true });
    input.date("endsOn", { required: true });
    input.bool("isPrimary");
    input.bool("activate");
    input.text("appointmentNote", { max: 1e3 });
    const o = input.out;
    if (o.starts_on && o.ends_on && o.starts_on >= o.ends_on) input.fail("endsOn", "\u0E27\u0E31\u0E19\u0E2A\u0E34\u0E49\u0E19\u0E2A\u0E38\u0E14\u0E15\u0E49\u0E2D\u0E07\u0E2D\u0E22\u0E39\u0E48\u0E2B\u0E25\u0E31\u0E07\u0E27\u0E31\u0E19\u0E40\u0E23\u0E34\u0E48\u0E21");
    const p = input.done();
    const id = await withActor(req, async (tx) => (await tx`select app.create_appointment(${jb(p)}::jsonb) as id`)[0].id);
    res.status(201);
    ok(res, { id });
  })
);
organization.post(
  "/appointments/:id/:action",
  h(async (req, res) => {
    const id = uuidParam(req.params.id);
    const input = Input.from(req.body);
    const v = input.version();
    let result;
    switch (req.params.action) {
      case "activate": {
        input.done();
        result = await withActor(req, async (tx) => ({ version: (await tx`select app.activate_appointment(${id}, ${v}) as v`)[0].v }));
        break;
      }
      case "end": {
        input.date("endsOn", { required: true });
        input.text("reason", { max: 500, required: true });
        const b = input.done();
        result = await withActor(req, async (tx) => (await tx`select app.end_appointment(${id}, ${v}, ${b.ends_on}::date, ${b.reason}) as r`)[0].r);
        break;
      }
      case "cancel": {
        input.text("reason", { max: 500, required: true });
        const b = input.done();
        result = await withActor(req, async (tx) => (await tx`select app.cancel_appointment(${id}, ${v}, ${b.reason}) as r`)[0].r);
        break;
      }
      case "transfer": {
        input.uuid("positionId", { required: true });
        input.date("effectiveOn", { required: true });
        input.text("reason", { max: 500, required: true });
        input.uuid("reportsToAppointmentId");
        const b = input.done();
        result = await withActor(req, async (tx) => (await tx`select app.transfer_appointment(${id}, ${v}, ${jb(b)}::jsonb) as r`)[0].r);
        break;
      }
      case "reports-to": {
        input.uuid("reportsToAppointmentId");
        const b = input.done();
        result = await withActor(req, async (tx) => ({
          version: (await tx`select app.set_reports_to(${id}, ${v}, ${b.reports_to_appointment_id ?? null}::uuid) as v`)[0].v
        }));
        break;
      }
      default:
        throw new ApiError(404, "NOT_FOUND", "\u0E44\u0E21\u0E48\u0E1E\u0E1A\u0E04\u0E33\u0E2A\u0E31\u0E48\u0E07");
    }
    ok(res, result);
  })
);

// server/p1/index.ts
function createV1(isProduction) {
  const v1 = Router11();
  v1.use(requestContext);
  v1.use(express.json({ limit: "256kb" }));
  if (localAuthAllowed(isProduction)) {
    console.warn("\u26A0  KKU_LOCAL_AUTH: /api/v1/dev/login is enabled (local synthetic users only).");
    v1.use(devAuth);
  }
  v1.use(identify);
  v1.use(me, members, organization, directory, admin, imports, notifications, cards, orgShare);
  v1.use((_req, _res, next) => next(new ApiError(404, "NOT_FOUND", "\u0E44\u0E21\u0E48\u0E1E\u0E1A API \u0E19\u0E35\u0E49")));
  v1.use(errorHandler);
  return v1;
}
function securityHeaders(isProduction) {
  return (req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    const card = req.path.startsWith("/c/") || req.path.startsWith("/o/");
    res.setHeader("Referrer-Policy", card ? "no-referrer" : "strict-origin-when-cross-origin");
    if (card) res.setHeader("X-Robots-Tag", "noindex, nofollow");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
    if (isProduction) {
      res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
      res.setHeader(
        "Content-Security-Policy",
        [
          "default-src 'self'",
          "script-src 'self'",
          "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
          "font-src 'self' https://fonts.gstatic.com",
          "img-src 'self' data: blob: https://*.googleusercontent.com",
          // The service worker caches Google Fonts with fetch(), which connect-src governs.
          `connect-src 'self' ${env.supabaseUrl} https://fonts.googleapis.com https://fonts.gstatic.com`,
          "frame-ancestors 'none'",
          "base-uri 'self'",
          "form-action 'self'",
          "object-src 'none'"
        ].join("; ")
      );
    }
    next();
  };
}

// server/vercel.ts
var app = express2();
app.disable("x-powered-by");
app.set("trust proxy", true);
app.use(securityHeaders(true));
app.use("/api/v1", createV1(true));
app.use((_req, res) => res.status(404).json({ error: { code: "NOT_FOUND", message: "\u0E44\u0E21\u0E48\u0E1E\u0E1A API \u0E19\u0E35\u0E49" } }));
var vercel_default = app;
export {
  vercel_default as default
};
