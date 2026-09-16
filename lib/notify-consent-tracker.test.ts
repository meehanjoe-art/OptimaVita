import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CONSENT_TRACKER_ENV,
  buildConsentTrackerBody,
  notifyConsentTracker,
} from "./notify-consent-tracker";

function silentLog() {
  return {
    warn: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  };
}

describe("buildConsentTrackerBody", () => {
  it("requires a non-empty email and includes name when provided", () => {
    expect(buildConsentTrackerBody({ email: "  " })).toBeNull();
    expect(
      buildConsentTrackerBody({
        email: "  Client@Example.com ",
        name: "  Jane Doe ",
      }),
    ).toEqual({
      email: "client@example.com",
      name: "Jane Doe",
      form_type: "consent",
    });
  });
});

describe("notifyConsentTracker", () => {
  afterEach(() => {
    delete process.env[CONSENT_TRACKER_ENV];
  });

  it("logs a warning and skips when the webhook env is empty", async () => {
    process.env[CONSENT_TRACKER_ENV] = "";
    const log = silentLog();
    const fetchImpl = vi.fn();

    const result = await notifyConsentTracker(
      { email: "client@example.com", name: "Jane" },
      { fetchImpl, log },
    );

    expect(result).toEqual({ status: "skipped", reason: "missing_webhook_url" });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(log.warn).toHaveBeenCalledWith(
      expect.stringContaining("CONSENT_TRACKER_WEBHOOK_URL is missing or empty"),
    );
  });

  it("POSTs email and name to the webhook URL", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: "OK",
    });
    const log = silentLog();

    const result = await notifyConsentTracker(
      { email: "Client@Example.com", name: "Jane Doe" },
      {
        webhookUrl: "https://example.test/exec",
        fetchImpl,
        now: () => "2026-09-16T21:00:00.000Z",
        log,
      },
    );

    expect(result).toEqual({ status: "forwarded" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://example.test/exec");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({ "Content-Type": "application/json" });
    expect(JSON.parse(init.body)).toEqual({
      email: "client@example.com",
      name: "Jane Doe",
      form_type: "consent",
      notifiedAt: "2026-09-16T21:00:00.000Z",
    });
  });

  it("swallows webhook network errors after a short timeout", async () => {
    const fetchImpl = vi.fn().mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        }),
    );
    const log = silentLog();

    const result = await notifyConsentTracker(
      { email: "client@example.com" },
      { webhookUrl: "https://example.test/exec", fetchImpl, timeoutMs: 20, log },
    );

    expect(result.status).toBe("failed");
    expect(log.error).toHaveBeenCalledWith(
      "[consent-tracker] webhook failed (swallowed):",
      expect.any(String),
    );
  });

  it("swallows non-OK webhook responses", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      statusText: "Server Error",
    });
    const log = silentLog();

    const result = await notifyConsentTracker(
      { email: "client@example.com" },
      { webhookUrl: "https://example.test/exec", fetchImpl, log },
    );

    expect(result).toEqual({ status: "failed", error: "500 Server Error" });
    expect(log.error).toHaveBeenCalled();
  });
});
