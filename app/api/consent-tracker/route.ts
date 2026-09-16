import { NextResponse } from "next/server";
import {
  notifyConsentTracker,
  type ConsentTrackerPayload,
} from "@/lib/notify-consent-tracker";

const ALLOWED_ORIGINS = new Set([
  "https://optimavitaconsulting.com",
  "https://www.optimavitaconsulting.com",
  "http://localhost:3000",
]);

function corsHeaders(request: Request): HeadersInit {
  const origin = request.headers.get("origin") ?? "";
  const allowOrigin = ALLOWED_ORIGINS.has(origin)
    ? origin
    : "https://optimavitaconsulting.com";

  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function json(request: Request, body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: corsHeaders(request) });
}

export async function OPTIONS(request: Request) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}

/**
 * Called after a successful /consent submit (Figma Make client).
 * Server-side so CONSENT_TRACKER_WEBHOOK_URL is never exposed in the browser.
 * Webhook failures are logged and swallowed; the client still gets a success body.
 */
type IncomingConsent = ConsentTrackerPayload & {
  clientEmail?: string;
  clientName?: string;
};

export async function POST(request: Request) {
  let payload: IncomingConsent;
  try {
    payload = (await request.json()) as IncomingConsent;
  } catch {
    return json(request, { ok: false, error: "Expected JSON body" }, 400);
  }

  const email =
    typeof payload.email === "string"
      ? payload.email
      : typeof payload.clientEmail === "string"
        ? payload.clientEmail
        : "";
  const name =
    typeof payload.name === "string"
      ? payload.name
      : typeof payload.clientName === "string"
        ? payload.clientName
        : undefined;

  if (!email.trim()) {
    return json(
      request,
      { ok: false, error: "email is required" },
      400,
    );
  }

  const result = await notifyConsentTracker({
    email,
    name,
    form_type:
      typeof payload.form_type === "string" ? payload.form_type : "consent",
    signedDate:
      typeof payload.signedDate === "string" ? payload.signedDate : undefined,
    consentFormVersion:
      typeof payload.consentFormVersion === "string"
        ? payload.consentFormVersion
        : undefined,
  });

  return json(request, {
    ok: true,
    forwarded: result.status === "forwarded",
    status: result.status,
  });
}
