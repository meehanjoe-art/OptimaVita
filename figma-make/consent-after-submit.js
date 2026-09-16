/**
 * Paste into the Figma Make consent submit handler AFTER the Supabase
 * consent POST succeeds (and AFTER the success toast). Keep it in try/catch
 * so a tracker failure never changes the client success UI.
 *
 * Replace YOUR_VERCEL_DOMAIN with the Vercel production host.
 * Do not call the Apps Script URL from the browser.
 */
export async function notifyConsentTrackerFromBrowser({
  email,
  name,
  signedDate,
  consentFormVersion,
}) {
  try {
    await fetch("https://YOUR_VERCEL_DOMAIN/api/consent-tracker", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        name,
        form_type: "consent",
        signedDate,
        consentFormVersion,
      }),
    });
  } catch (error) {
    console.error("Failed to send consent tracker notification:", error);
  }
}
