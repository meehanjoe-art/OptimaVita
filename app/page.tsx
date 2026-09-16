export default function HomePage() {
  return (
    <main style={{ fontFamily: "system-ui", padding: "2rem", maxWidth: 640 }}>
      <h1>Optima Vita consent tracker</h1>
      <p>
        The marketing site and <code>/consent</code> form are hosted on Figma
        Make. This Vercel app exposes{" "}
        <code>POST /api/consent-tracker</code> so successful consent
        submissions can update the Client tracker sheet without putting the
        Apps Script URL in the browser.
      </p>
    </main>
  );
}
