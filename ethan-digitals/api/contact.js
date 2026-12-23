// Vercel serverless endpoint for Ethan Digitals enquiries.
// Configure RESEND_API_KEY, CONTACT_FROM_EMAIL (verified sender), and optionally CONTACT_TO_EMAIL.
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }
  const origin = req.headers.origin;
  const allowed = new Set([
    "https://ethandigitals.org",
    "https://www.ethandigitals.org",
    "https://ethan-digitals.vercel.app"
  ]);
  if (origin && !allowed.has(origin)) return res.status(403).json({ error: "Origin not allowed." });
  let body = req.body || {};
  try {
    if (typeof body === "string") body = JSON.parse(body);
  } catch {
    return res.status(400).json({ error: "Invalid request body." });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return res.status(400).json({ error: "Invalid request body." });
  }
  const clean = value => String(value || "").trim();
  const name = clean(body.name), email = clean(body.email), organisation = clean(body.organisation);
  const service = clean(body.service), message = clean(body.message);
  if (!name || name.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 180 ||
      organisation.length > 160 || !service || service.length > 120 || message.length < 10 || message.length > 5000) {
    return res.status(400).json({ error: "Please check the form fields and try again." });
  }
  if (!process.env.RESEND_API_KEY || !process.env.CONTACT_FROM_EMAIL) {
    return res.status(503).json({ error: "The enquiry service is not fully configured yet. Please email ethandigitalacademy@gmail.com or contact us on WhatsApp." });
  }
  const to = process.env.CONTACT_TO_EMAIL || "ethandigitalacademy@gmail.com";
  const textBody = [
    "New enquiry received from the Ethan Digitals website.",
    "",
    "Name: " + name,
    "Email: " + email,
    "Organisation: " + (organisation || "Not provided"),
    "Enquiry: " + service,
    "",
    "Message:",
    message
  ].join("\n");
  try {
    const upstream = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Authorization": "Bearer " + process.env.RESEND_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.CONTACT_FROM_EMAIL,
        to: [to],
        reply_to: email,
        subject: "Website enquiry: " + service + " — " + name,
        text: textBody
      })
    });
    const result = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      console.error("Resend enquiry delivery failed", upstream.status, result);
      return res.status(502).json({ error: "We could not deliver your enquiry at this time. Please try again later or contact us directly." });
    }
    return res.status(200).json({ ok: true, id: result.id || null });
  } catch (error) {
    console.error("Enquiry submission failed", error);
    return res.status(500).json({ error: "An unexpected error occurred. Please try again." });
  }
}