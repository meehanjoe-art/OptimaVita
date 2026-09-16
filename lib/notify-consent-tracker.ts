/**
 * Forwards a successful consent submission to the OV Client tracker.
 *
 * Deployers: set CONSENT_TRACKER_WEBHOOK_URL on Vercel (Production) to the
 * Google Apps Script web-app /exec URL. Do not put the spreadsheet ID or
 * Apps Script secret in client-side code.
 */

export const CONSENT_TRACKER_ENV = "CONSENT_TRACKER_WEBHOOK_URL";
export const WEBHOOK_TIMEOUT_MS = 4_000;

export type ConsentTrackerPayload = {
  email: string;
  name?: string;
  form_type?: string;
  signedDate?: string;
  consentFormVersion?: string;
};

export type NotifyConsentResult =
  | { status: "skipped"; reason: "missing_webhook_url" }
  | { status: "skipped"; reason: "missing_email" }
  | { status: "forwarded" }
  | { status: "failed"; error: string };

function isUsableUrl(value: string | undefined): value is string {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export function buildConsentTrackerBody(
  payload: ConsentTrackerPayload,
): Record<string, string> | null {
  const email = payload.email.trim().toLowerCase();
  if (!email) return null;

  const body: Record<string, string> = {
    email,
    form_type: payload.form_type?.trim() || "consent",
  };

  const name = payload.name?.trim();
  if (name) body.name = name;

  if (payload.signedDate?.trim()) body.signedDate = payload.signedDate.trim();
  if (payload.consentFormVersion?.trim()) {
    body.consentFormVersion = payload.consentFormVersion.trim();
  }

  return body;
}

export async function notifyConsentTracker(
  payload: ConsentTrackerPayload,
  options?: {
    webhookUrl?: string;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
    now?: () => string;
    log?: Pick<Console, "warn" | "error" | "info">;
  },
): Promise<NotifyConsentResult> {
  const log = options?.log ?? console;
  const webhookUrl = options?.webhookUrl ?? process.env[CONSENT_TRACKER_ENV];
  const body = buildConsentTrackerBody(payload);

  if (!body) {
    log.warn("[consent-tracker] skipped: email is required");
    return { status: "skipped", reason: "missing_email" };
  }

  if (!isUsableUrl(webhookUrl)) {
    log.warn(
      `[consent-tracker] ${CONSENT_TRACKER_ENV} is missing or empty; ` +
        "consent UX continues without updating the Client tracker sheet",
    );
    return { status: "skipped", reason: "missing_webhook_url" };
  }

  const fetchImpl = options?.fetchImpl ?? fetch;
  const timeoutMs = options?.timeoutMs ?? WEBHOOK_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...body,
        notifiedAt: options?.now?.() ?? new Date().toISOString(),
      }),
      signal: controller.signal,
      redirect: "follow",
    });

    if (!response.ok) {
      const detail = `${response.status} ${response.statusText}`.trim();
      log.error(`[consent-tracker] webhook responded ${detail}`);
      return { status: "failed", error: detail };
    }

    log.info("[consent-tracker] webhook accepted consent for", body.email);
    return { status: "forwarded" };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "unknown webhook error";
    log.error("[consent-tracker] webhook failed (swallowed):", message);
    return { status: "failed", error: message };
  } finally {
    clearTimeout(timer);
  }
}
