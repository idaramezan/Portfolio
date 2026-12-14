import { randomUUID } from "node:crypto";
import {
  Router,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { pool } from "@workspace/db";
import {
  CONTACT_EMAIL,
  emailShell,
  escapeHtml,
  OWNER_EMAIL,
  sendEmail,
} from "../lib/email";

const router = Router();
const clean = (value: unknown, max = 1000) =>
  String(value || "")
    .trim()
    .slice(0, max);
const emailOk = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const recentSubmissions = new Map<string, number[]>();

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const expected =
    process.env.ADMIN_PASSWORD ||
    (process.env.NODE_ENV === "development" ? "a0019280718" : undefined);
  if (!expected || req.headers["x-admin-password"] !== expected)
    return res.status(401).json({ error: "Admin authentication required" });
  return next();
}

async function ensureTable() {
  await pool.query(`CREATE SEQUENCE IF NOT EXISTS portfolio_enquiry_number_seq;
    CREATE TABLE IF NOT EXISTS portfolio_enquiries (
      id UUID PRIMARY KEY, enquiry_number TEXT UNIQUE NOT NULL,
      enquiry_type TEXT NOT NULL CHECK (enquiry_type IN ('artwork','moving_image')),
      subject_id TEXT, subject_name TEXT NOT NULL, subject_url TEXT,
      customer_name TEXT NOT NULL, customer_email TEXT NOT NULL,
      country TEXT, city TEXT, phone TEXT, organisation TEXT, project_type TEXT,
      project_link TEXT, desired_duration TEXT, deadline TEXT, budget_range TEXT,
      message TEXT, reference_links TEXT,
      status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','negotiating','completed','declined')),
      admin_note TEXT, submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE portfolio_enquiries DROP CONSTRAINT IF EXISTS portfolio_enquiries_status_check;
    UPDATE portfolio_enquiries SET status = CASE status WHEN 'contacted' THEN 'replied' WHEN 'negotiating' THEN 'in_discussion' WHEN 'completed' THEN 'booked' WHEN 'declined' THEN 'closed' ELSE status END;
    ALTER TABLE portfolio_enquiries ADD CONSTRAINT portfolio_enquiries_status_check CHECK (status IN ('new','replied','in_discussion','booked','closed'))`);
}

router.post("/enquiries", async (req, res) => {
  await ensureTable();
  if (clean(req.body?.website, 200)) return res.status(201).json({ enquiryNumber: "received" });
  const fingerprint = `${req.ip}:${clean(req.body?.email, 200).toLowerCase()}`;
  const now = Date.now();
  const attempts = (recentSubmissions.get(fingerprint) || []).filter((time) => now - time < 15 * 60_000);
  if (attempts.length >= 3) return res.status(429).json({ error: "Too many enquiries. Please wait a little and try again." });
  recentSubmissions.set(fingerprint, [...attempts, now]);
  const type = req.body?.type === "moving_image" ? "moving_image" : "artwork";
  const name = clean(req.body?.name, 120);
  const email = clean(req.body?.email, 200).toLowerCase();
  const country = clean(req.body?.country, 100);
  const message = clean(req.body?.message, 4000);
  const subjectName =
    clean(req.body?.subjectName, 200) ||
    (type === "moving_image" ? "Moving Image commission" : "Artwork enquiry");
  if (!name || !emailOk(email))
    return res
      .status(400)
      .json({ error: "Name and a valid email are required." });
  if (type === "artwork" && !country)
    return res.status(400).json({ error: "Country is required." });
  if (type === "moving_image" && (!clean(req.body?.projectType, 100) || !clean(req.body?.message, 4000)))
    return res.status(400).json({ error: "Project type and project description are required." });
  const artworkId = clean(req.body?.subjectId, 200);
  let associatedProductId: string | null = null;
  if (type === "artwork" && artworkId) {
    const { rows } = await pool.query(
      `SELECT print->>'id' AS id, print->>'offerOriginalArtwork' AS enabled,
        EXISTS (SELECT 1 FROM product_drop_products p JOIN product_drops d ON d.id=p.drop_id
          WHERE p.product_id=print->>'id' AND (d.status='cancelled' OR (d.status='published' AND d.release_at>now()))) AS locked
       FROM shop_settings s CROSS JOIN LATERAL jsonb_array_elements(s.payload->'printProducts') print
       WHERE s.id='primary' AND print->>'originalArtworkId'=$1`, [artworkId],
    ).catch((error) => {
      if (error?.code === "42P01") return { rows: [] };
      throw error;
    });
    if (rows[0] && (rows[0].enabled !== "true" || rows[0].locked))
      return res.status(409).json({ error: "This artwork is not currently open for enquiries." });
    associatedProductId = rows[0]?.id ?? null;
  }
  const sequence = await pool.query(
    "SELECT nextval('portfolio_enquiry_number_seq') value",
  );
  const number = `${type === "artwork" ? "ART" : "MOV"}-${String(sequence.rows[0].value).padStart(5, "0")}`;
  const subjectUrl = clean(req.body?.subjectUrl, 500);
  const artworkUrl = associatedProductId ? `https://www.aedaart.com/artworks/${encodeURIComponent(artworkId)}?print=${encodeURIComponent(associatedProductId)}` : subjectUrl;
  const values = [
    randomUUID(),
    number,
    type,
    clean(req.body?.subjectId, 200) || null,
    subjectName,
    artworkUrl || null,
    name,
    email,
    country || null,
    clean(req.body?.city, 100) || null,
    clean(req.body?.phone, 80) || null,
    clean(req.body?.organisation, 160) || null,
    clean(req.body?.projectType, 100) || null,
    clean(req.body?.projectLink, 500) || null,
    clean(req.body?.desiredDuration, 100) || null,
    clean(req.body?.deadline, 100) || null,
    clean(req.body?.budgetRange, 100) || null,
    message || null,
    clean(req.body?.referenceLinks, 2000) || null,
  ];
  await pool.query(
    "INSERT INTO portfolio_enquiries(id,enquiry_number,enquiry_type,subject_id,subject_name,subject_url,customer_name,customer_email,country,city,phone,organisation,project_type,project_link,desired_duration,deadline,budget_range,message,reference_links) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)",
    values,
  );
  const configuredRecipients = (
    process.env.ENQUIRY_NOTIFICATION_EMAIL ||
    process.env.ORDER_NOTIFICATION_EMAIL ||
    ""
  )
    .split(",")
    .map((recipient) => recipient.trim())
    .filter(emailOk);
  const recipients = [
    ...new Set(
      configuredRecipients.length
        ? configuredRecipients
        : [OWNER_EMAIL, CONTACT_EMAIL],
    ),
  ];
  const subjectId = clean(req.body?.subjectId, 200);

  const emailText = type === "artwork"
    ? `Artwork: ${subjectName}\nArtwork ID: ${subjectId || "—"}\nAssociated print ID: ${associatedProductId || "—"}\nArtwork page: ${artworkUrl || "—"}\n\nFull name: ${name}\nEmail: ${email}\nCountry: ${country}\nNote: ${message || "—"}`
    : `${subjectName}\n\nName: ${name}\nEmail: ${email}\nProject type: ${clean(req.body?.projectType, 100)}\nArtist / client: ${clean(req.body?.organisation, 160)}\nDuration: ${clean(req.body?.desiredDuration, 100)}\nDeadline: ${clean(req.body?.deadline, 100)}\nBudget: ${clean(req.body?.budgetRange, 100)}\nReference: ${clean(req.body?.referenceLinks, 2000)}\n\n${message}\n\n${subjectUrl}`;
  const emailHtml = type === "artwork"
    ? `<h1>Artwork enquiry: ${escapeHtml(subjectName)}</h1><table style="width:100%;border-collapse:collapse"><tr><td style="padding:8px 0"><strong>Artwork ID</strong></td><td>${escapeHtml(subjectId || "—")}</td></tr><tr><td style="padding:8px 0"><strong>Full name</strong></td><td>${escapeHtml(name)}</td></tr><tr><td style="padding:8px 0"><strong>Email</strong></td><td><a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a></td></tr><tr><td style="padding:8px 0"><strong>Country</strong></td><td>${escapeHtml(country)}</td></tr></table><h2>Note</h2><p style="white-space:pre-wrap">${escapeHtml(message || "—")}</p>${associatedProductId ? `<p>Associated print ID: ${escapeHtml(associatedProductId)}</p>` : ""}${artworkUrl ? `<p>Artwork page: ${escapeHtml(artworkUrl)}</p>` : ""}`
    : `<h1>${escapeHtml(subjectName)}</h1><table style="width:100%;border-collapse:collapse"><tr><td style="padding:8px 0"><strong>Name</strong></td><td>${escapeHtml(name)}</td></tr><tr><td style="padding:8px 0"><strong>Email</strong></td><td><a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a></td></tr><tr><td style="padding:8px 0"><strong>Request</strong></td><td>${escapeHtml(clean(req.body?.projectType, 100))}</td></tr><tr><td style="padding:8px 0"><strong>Budget</strong></td><td>${escapeHtml(clean(req.body?.budgetRange, 100))}</td></tr></table><h2>About project</h2><p style="white-space:pre-wrap">${escapeHtml(message)}</p>${subjectUrl ? `<p>Submitted from: ${escapeHtml(subjectUrl)}</p>` : ""}`;
  try {
    await sendEmail({
      to: recipients,
      replyTo: email,
      subject: `${type === "artwork" ? `New artwork enquiry · ${subjectName}` : "New Moving Image Commission Enquiry"} · ${number}`,
      text: emailText,
      html: emailShell(
        emailHtml,
        { headerLabel: number, showSignature: false },
      ),
    });
  } catch (error) {
    req.log.error(
      { error, enquiryNumber: number, recipients },
      "Enquiry notification email failed",
    );
    return res.status(502).json({
      error:
        "Your enquiry was saved, but the email notification could not be delivered. Please email aida@aedaart.com directly.",
      enquiryNumber: number,
    });
  }
  return res.status(201).json({ enquiryNumber: number });
});

router.get("/admin/enquiries", requireAdmin, async (_req, res) => {
  await ensureTable();
  const result = await pool.query(
    "SELECT * FROM portfolio_enquiries ORDER BY submitted_at DESC LIMIT 500",
  );
  return res.json({ enquiries: result.rows });
});

router.patch("/admin/enquiries/:id", requireAdmin, async (req, res) => {
  await ensureTable();
  const statuses = ["new", "replied", "in_discussion", "booked", "closed"];
  const status = statuses.includes(req.body?.status) ? req.body.status : "new";
  const result = await pool.query(
    "UPDATE portfolio_enquiries SET status=$2,admin_note=$3,updated_at=NOW() WHERE id=$1 RETURNING *",
    [req.params.id, status, clean(req.body?.adminNote, 4000) || null],
  );
  if (!result.rows[0])
    return res.status(404).json({ error: "Enquiry not found" });
  return res.json({ enquiry: result.rows[0] });
});

export default router;
