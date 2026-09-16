# Optima Vita

This repository now hosts the **consent tracker API** deployed on Vercel. The public marketing site and `/consent` form remain on Figma Make (`optimavitaconsulting.com`).

## Consent → Client tracker webhook

Successful consent submissions should mark **Consent Form ✓** on the OV Client tracker Google Sheet. The CEO maintains the Apps Script `doPost` that matches the `Clients` tab by email. This app only **calls** that webhook.

### Environment variable

| Name | Where | Required in prod |
| --- | --- | --- |
| `CONSENT_TRACKER_WEBHOOK_URL` | Vercel → Project → Settings → **Environment Variables** → Production (and Preview if you test there) | Yes, to update the sheet |

Value: the Google Apps Script web-app `/exec` URL (the `doPost` endpoint). Do not put the spreadsheet ID or this URL in browser/Figma client code.

If the variable is missing or empty, `POST /api/consent-tracker` logs a warning and still returns success so local/dev consent UX is safe.

### Vercel (production)

1. Import or reconnect this GitHub repo as a Vercel project (framework: Next.js).
2. Add `CONSENT_TRACKER_WEBHOOK_URL` for the **Production** environment.
3. Redeploy so the function picks up the variable.
4. Point the live `/consent` submit handler at `https://<your-vercel-domain>/api/consent-tracker` (see below). CORS allows `https://optimavitaconsulting.com`.

### How the live form works today

`/consent` is a Figma Make React page, **not** a Google Form and **not** in this zip. On submit it:

1. POSTs the full waiver + signature to the existing Supabase function `make-server-29e8c932/consent` (this is the real submit path; keep it).
2. Then the **browser** currently POSTs `{ form_type: "consent", email }` to a hardcoded Apps Script URL. That call is easy to block with CORS, sends no name, and exposes the script URL. It does not reliably flip Consent Form ✓.

Replace only step 2 with a call to this API (still inside the existing try/catch so a tracker miss never fails the success toast):

```js
await fetch("https://YOUR_VERCEL_DOMAIN/api/consent-tracker", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    email: clientEmail, // required
    name: clientName, // when available
    form_type: "consent",
    signedDate: new Date().toISOString(),
    consentFormVersion,
  }),
});
```

JSON body accepted by the API: `email` (required; `clientEmail` also works), `name` (`clientName` also works), plus optional `form_type`, `signedDate`, `consentFormVersion`. Signature images are not forwarded.

Webhook errors time out at 4 seconds and are swallowed. The API still responds `{ ok: true }` so the client success UI stays success.

## Local

```bash
npm install
npm test
npm run dev
```

`POST http://localhost:3000/api/consent-tracker` with `{ "email": "dev@example.com", "name": "Dev" }`.
