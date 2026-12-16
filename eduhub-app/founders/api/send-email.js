import { randomUUID } from "node:crypto";
import nodemailer from "nodemailer";
import MailComposer from "nodemailer/lib/mail-composer/index.js";
import { ImapFlow } from "imapflow";

// Vercel serverless function -- send an email to a school from a family's
// Emails tab (founders, 26 Sept 2026: "send emails to the schools from the
// emails tab ... like the Outlook setup").
//
// HOW IT SENDS
//   Through ImprovMX's SMTP, same as the Introductions emails. Replies are
//   pointed at the family's own application address (Reply-To), so when the
//   school answers, the reply lands back in this family's Emails tab by
//   itself through the existing webhook.
//   If the SMTP credential is ImprovMX's "Send as any alias" one (its
//   username starts with "any-alias"), the email is sent FROM the family's
//   application address itself, which looks even more natural to the school.
//
// WHAT IT SAVES
//   A copy of every sent email goes into case_notes (direction outbound) with
//   the full text, To/Cc, message ID and attachments, so the Sent folder on
//   the Emails tab shows exactly what went out and who sent it.
//
// ALSO (30 Oct 2026, Miss Lyndsay: "it doesn't show in the main Titan sent items, and we can't
// see when someone has opened it"):
//   * A copy is put in the Sent folder of the relocate@ Titan mailbox (IMAP), so it shows
//     there like any email sent from Titan. Needs TITAN_EMAIL and TITAN_PASSWORD on Vercel
//     (the same two values the Titan sync uses). Skipped quietly if they are not set.
//   * The sent email carries a 1x1 image that reports opens to api/email-open (addendum
//     146). Switch off with EMAIL_OPEN_TRACKING=off.
//
// ENV (founders Vercel project): SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
// VITE_SUPABASE_ANON_KEY, IMPROVMX_SMTP_USER, IMPROVMX_SMTP_PASS.
// Optional: EMAIL_FROM_NAME (default "Heather Harries Relocation").

const ALIAS_DOMAIN = "applications.heatherharries.com";
const MAX_UPLOAD_BYTES = 3_000_000; // Vercel request body limit is ~4.5MB; base64 adds a third.

const SB = () => process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const KEY = () => process.env.SUPABASE_SERVICE_ROLE_KEY;

function sbHeaders(extra = {}) {
  return { apikey: KEY(), Authorization: `Bearer ${KEY()}`, "Content-Type": "application/json", ...extra };
}

async function sb(path, init = {}) {
  const res = await fetch(`${SB()}/rest/v1/${path}`, {
    ...init,
    headers: sbHeaders({ Prefer: "return=representation", ...(init.headers || {}) }),
    signal: AbortSignal.timeout(10_000),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(data?.message || `Supabase ${res.status}`);
  return data;
}

// Who is sending? Checked with the consultant's own session, then looked up.
async function staffFor(token) {
  const anon = process.env.VITE_SUPABASE_ANON_KEY;
  if (!token || !anon) return null;
  const who = await fetch(`${SB()}/auth/v1/user`, {
    headers: { apikey: anon, Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (!who.ok) return null;
  const user = await who.json();
  const rows = await sb(`staff?user_id=eq.${user.id}&select=user_id,full_name,email`);
  return rows[0] ? { ...rows[0], email: rows[0].email || user.email } : null;
}

const cleanList = (list) =>
  [...new Set((Array.isArray(list) ? list : String(list || "").split(/[,;\s]+/)).map((s) => String(s).trim()).filter(Boolean))].filter(
    (s) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s)
  );

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function textToHtml(text) {
  return escapeHtml(text)
    .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>')
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 12px">${p.replace(/\n/g, "<br>")}</p>`)
    .join("");
}

const safeName = (n) => String(n || "file").replace(/[^\w.\- ]+/g, "_").slice(0, 120);

// Two ways in to ImprovMX: STARTTLS on 587 first, then straight TLS on 465 if 587 never
// answers. Short timeouts so both fit inside the 24s budget. We only move on to the
// second when nothing has been sent yet (the stall was before the message itself).
function makeTransport(port, state) {
  return nodemailer.createTransport({
    host: "smtp.improvmx.com",
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: { user: process.env.IMPROVMX_SMTP_USER, pass: process.env.IMPROVMX_SMTP_PASS },
    connectionTimeout: 6_000,
    greetingTimeout: 6_000,
    socketTimeout: 11_000,
    // Remember the last SMTP step, so a stall says exactly where it stopped.
    logger: {
      level: () => {},
      trace: () => {},
      debug: (_e, m, ...a) => { state.smtp = `${port}: ${String(m).replace(/\{\w+\}/g, () => String(a.shift() ?? "")).slice(0, 80)}`; },
      info: () => {},
      warn: () => {},
      error: () => {},
      fatal: () => {},
    },
    debug: true,
  });
}

async function sendViaImprovmx(message, state) {
  let lastErr;
  for (const port of [587, 465]) {
    state.port = port;
    try {
      return await makeTransport(port, state).sendMail(message);
    } catch (err) {
      lastErr = err;
      const before = /ETIMEDOUT|ECONNECTION|ECONNREFUSED|ENOTFOUND|Greeting never received|Connection timeout/i.test(`${err?.code} ${err?.message}`);
      console.error("send-email: port", port, "failed:", err?.code, err?.message, "last:", state.smtp);
      if (!before) throw err;
    }
  }
  throw lastErr;
}

// 15 Dec 2026 (see 16 Dec note below): ImprovMX's shared servers kept landing in Outlook Junk even though SPF, DKIM and
// DMARC all passed (SCL 5, "SpamFilterAuthJ"), and Hannah's emails to schools were not being
// received. So dashboard emails now go out through the relocate@ Titan mailbox, the same route as
// normal Titan mail, which the domain's SPF and DKIM already cover. Replies still go to the
// family's own address (Reply-To), so they come back through ImprovMX into the family's Emails tab.
// Set EMAIL_SEND_VIA=improvmx on Vercel to go back to the old route.
// 16 Dec 2026: the Titan route is now OPT-IN (EMAIL_SEND_VIA=titan). It sends as relocate@, and the
// founders want every email to go out as the FAMILY's own address so any reply, however the school
// sends it, comes back to that family. Default is the original ImprovMX route again.
// EMAIL_SEND_VIA=smtp sends as the family address through any other SMTP service (Mailjet, Brevo,
// Amazon SES...) set with SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS on Vercel.
const viaTitan = () =>
  process.env.EMAIL_SEND_VIA === "titan" && !!process.env.TITAN_EMAIL && !!process.env.TITAN_PASSWORD;
const viaSmtp = () =>
  process.env.EMAIL_SEND_VIA === "smtp" && !!process.env.SMTP_HOST && !!process.env.SMTP_USER && !!process.env.SMTP_PASS;

async function sendViaSmtp(message, state) {
  const port = Number(process.env.SMTP_PORT || 587);
  state.port = `${process.env.SMTP_HOST}:${port}`;
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    connectionTimeout: 8_000,
    greetingTimeout: 8_000,
    socketTimeout: 14_000,
  });
  return transport.sendMail(message);
}

async function sendViaTitan(message, state) {
  state.port = "titan 465";
  const transport = nodemailer.createTransport({
    host: "smtp.titan.email",
    port: 465,
    secure: true,
    auth: { user: process.env.TITAN_EMAIL, pass: process.env.TITAN_PASSWORD },
    connectionTimeout: 8_000,
    greetingTimeout: 8_000,
    socketTimeout: 14_000,
  });
  return transport.sendMail(message);
}

async function deliver(message, state) {
  if (viaSmtp()) {
    state.route = "smtp";
    return sendViaSmtp(message, state);
  }
  if (!viaTitan()) return sendViaImprovmx(message, state);
  try {
    state.route = "titan";
    return await sendViaTitan(message, state);
  } catch (err) {
    // Only fall back to ImprovMX when we never got as far as handing over the message.
    const before = /ETIMEDOUT|ECONNECTION|ECONNREFUSED|ENOTFOUND|Greeting never received|Connection timeout|EAUTH|\b535\b/i.test(`${err?.code} ${err?.message}`);
    console.error("send-email: Titan route failed:", err?.code, err?.message);
    if (!before || !process.env.IMPROVMX_SMTP_USER) throw err;
    state.route = "improvmx (Titan failed)";
    // The ImprovMX route sends from the family address, so rebuild the From for it.
    const alias = message.replyTo;
    const fallbackFrom = /^any-alias/i.test(process.env.IMPROVMX_SMTP_USER) && alias ? alias : process.env.IMPROVMX_SMTP_USER;
    return sendViaImprovmx({ ...message, from: { name: message.from.name, address: fallbackFrom } }, state);
  }
}

// Put a copy of what was sent in the Titan mailbox's Sent folder. Best effort: it never
// makes the send fail, and gives up after 7 seconds.
async function copyToTitan(message, state) {
  const user = process.env.TITAN_EMAIL;
  const pass = process.env.TITAN_PASSWORD;
  if (!user || !pass) return "not set up";
  const work = (async () => {
    const raw = await new Promise((resolve, reject) =>
      new MailComposer(message).compile().build((err, buf) => (err ? reject(err) : resolve(buf)))
    );
    const client = new ImapFlow({
      host: "imap.titan.email",
      port: 993,
      secure: true,
      auth: { user, pass },
      logger: false,
      connectionTimeout: 5_000,
      greetingTimeout: 5_000,
      socketTimeout: 7_000,
    });
    client.on("error", () => {});
    await client.connect();
    try {
      const boxes = await client.list();
      const sent = boxes.find((b) => b.specialUse === "\\Sent") || boxes.find((b) => /^sent( items| mail)?$/i.test(b.path));
      if (!sent) throw new Error("no Sent folder found");
      await client.append(sent.path, raw, ["\\Seen"], new Date());
    } finally {
      await client.logout().catch(() => {});
    }
    return "saved";
  })();
  const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error("timed out")), 7_000));
  try {
    state.titan = await Promise.race([work, timeout]);
  } catch (e) {
    state.titan = "failed: " + String(e?.message || e).slice(0, 100);
    console.error("send-email: copy to Titan Sent failed:", state.titan);
  }
  return state.titan;
}

async function sendHandler(req, res, state) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  if (!SB() || !KEY()) return res.status(503).json({ error: "Email sending isn't set up yet (Supabase keys missing)." });
  if (!viaTitan() && !viaSmtp() && (!process.env.IMPROVMX_SMTP_USER || !process.env.IMPROVMX_SMTP_PASS))
    return res.status(503).json({ error: "Email sending isn't set up yet (IMPROVMX_SMTP_USER / IMPROVMX_SMTP_PASS missing on Vercel)." });

  try {
    state.stage = "checking who is signed in";
    const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    const staff = await staffFor(token);
    if (!staff) return res.status(401).json({ error: "Please sign in again." });

    const { familyId, to, cc, subject, text, ccMe, inReplyTo, references, attachments = [], documentIds = [] } = req.body || {};
    const toList = cleanList(to);
    const ccList = cleanList(cc);
    if (ccMe && staff.email) ccList.push(staff.email);
    if (!familyId) return res.status(400).json({ error: "Which family is this for?" });
    if (!toList.length) return res.status(400).json({ error: "Add at least one email address in To." });
    if (!String(text || "").trim()) return res.status(400).json({ error: "The email is empty." });
    if (!String(subject || "").trim()) return res.status(400).json({ error: "Add a subject before sending. Emails without one often land in spam." });

    state.stage = "looking up the family";
    // The family's application address -- school replies come back here.
    const [family] = await sb(`families?id=eq.${familyId}&select=id,application_alias`);
    if (!family) return res.status(404).json({ error: "Family not found." });
    const parents = await sb(`parents?family_id=eq.${familyId}&select=full_name,application_alias&order=created_at`);
    const alias = (parents.find((p) => p.application_alias)?.application_alias || family.application_alias || "").trim();
    const familyAddress = alias ? `${alias}@${ALIAS_DOMAIN}` : null;

    // 15 Oct 2026: a family with no parent/family application address yet
    // used to send fine, just silently -- fromAddress fell back to the raw
    // IMPROVMX_SMTP_USER (e.g. any-alias-1@applications.heatherharries.com)
    // and replyTo was left unset, so the school's reply had nowhere this app
    // could match it to a family: ImprovMX's catch-all still forwarded it to
    // relocate@heatherharries.com (so it looked fine from the shared inbox)
    // and still posted it to this webhook, but the alias in that reply
    // ("any-alias-1") isn't any real family's address, so it was silently
    // dropped instead of logged here. Caught via the Goodburn family: six
    // emails sent to schools with no address ever created for either
    // parent, so none of the replies made it into their Emails tab, even
    // though they were clearly arriving (relocate@'s Titan inbox had them).
    // Blocking here, instead of sending untracked, is cheap -- creating an
    // address takes one click on the Applications tab.
    if (!familyAddress) {
      return res.status(400).json({
        error:
          "This family doesn't have an application email address yet, so any reply wouldn't come back into their record. Create one for a parent on the Applications tab (Application email panel), then send again.",
      });
    }

    // Attachments: files picked on the computer (sent as base64) plus the
    // family's own documents (fetched here, straight from storage).
    state.stage = "preparing attachments";
    const files = [];
    let uploadBytes = 0;
    for (const a of attachments.slice(0, 10)) {
      const buf = Buffer.from(String(a.content || ""), "base64");
      uploadBytes += buf.length;
      if (uploadBytes > MAX_UPLOAD_BYTES)
        return res.status(413).json({ error: "Those files are too big to send from here (3 MB max). Attach fewer or smaller files." });
      files.push({ filename: safeName(a.name), content: buf, contentType: a.type || "application/octet-stream" });
    }
    if (documentIds.length) {
      const docs = await sb(`documents?id=in.(${documentIds.slice(0, 10).join(",")})&select=id,file_url,file_type,original_filename,document_type`);
      for (const d of docs) {
        if (!d.file_url) continue;
        const path = String(d.file_url).replace(/^.*\/documents\//, "");
        const r = await fetch(`${SB()}/storage/v1/object/documents/${path.split("/").map(encodeURIComponent).join("/")}`, {
          headers: { apikey: KEY(), Authorization: `Bearer ${KEY()}` },
        });
        if (!r.ok) return res.status(502).json({ error: `Couldn't fetch ${d.original_filename || d.document_type} from the family's documents.` });
        files.push({
          filename: safeName(d.original_filename || `${d.document_type}.${(d.file_type || "pdf").split("/").pop()}`),
          content: Buffer.from(await r.arrayBuffer()),
          contentType: d.file_type || "application/octet-stream",
        });
      }
    }

    const fromName = process.env.EMAIL_FROM_NAME || "Heather Harries Relocation";
    const sendAsAlias = /^any-alias/i.test(process.env.IMPROVMX_SMTP_USER) && familyAddress;
    const fromAddress = viaTitan() ? process.env.TITAN_EMAIL : viaSmtp() || sendAsAlias ? familyAddress : process.env.IMPROVMX_SMTP_USER;
    const signature = `\n\n${staff.full_name || "The team"}\n${fromName}`;
    // On a reply or forward the signature goes above the quoted email, like Outlook.
    const raw = String(text).replace(/\s+$/, "");
    const cut = raw.search(/\n\s*\n\s*\n(On .+ wrote:|---------- Forwarded message)/);
    const bodyText =
      cut > 0 ? raw.slice(0, cut).trim() + signature + raw.slice(cut) : cut === 0 ? signature.trim() + raw : raw.trim() + signature;
    const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#222">${textToHtml(bodyText)}</div>`;

    // The note id is chosen now so the open-tracking image can point at it.
    const noteId = randomUUID();
    const host = req.headers["x-forwarded-host"] || req.headers.host;
    const tracking = process.env.EMAIL_OPEN_TRACKING !== "off" && host;
    const sentHtml = tracking
      ? html + `<img src="https://${host}/api/email-open?n=${noteId}" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0">`
      : html;
    const messageId = `<${randomUUID()}@applications.heatherharries.com>`;
    const message = {
      from: { name: fromName, address: fromAddress },
      replyTo: familyAddress || undefined,
      to: toList,
      cc: ccList.length ? ccList : undefined,
      subject: String(subject || "").trim() || "(no subject)",
      text: bodyText,
      html: sentHtml,
      messageId,
      date: new Date(),
      inReplyTo: inReplyTo || undefined,
      references: references || inReplyTo || undefined,
      attachments: files,
    };

    state.stage = viaTitan() ? "handing the email to the mail server (Titan)" : viaSmtp() ? "handing the email to the mail server (SMTP)" : "handing the email to the mail server (ImprovMX)";
    const info = await deliver(message, state);
    // The copy for Titan's Sent folder has no tracking image (opening it there is not a school open).
    const titanDone = copyToTitan({ ...message, html }, state);

    // Keep a copy on the family's Emails tab. The email is already sent by now, so a
    // failure here must not look like the send failed (that invites a duplicate).
    state.stage = "saving the copy to the Emails tab";
    state.sent = true;
    let note;
    try {
      [note] = await sb("case_notes", {
      method: "POST",
      body: JSON.stringify({
        id: noteId,
        family_id: familyId,
        kind: "email",
        direction: "outbound",
        subject: String(subject || "").trim() || "(no subject)",
        body: bodyText,
        occurred_at: new Date().toISOString(),
        author_id: staff.user_id,
        email_from: `${fromName} <${fromAddress}>`,
        email_from_name: staff.full_name || fromName,
        email_to: toList.join(", "),
        email_cc: ccList.join(", ") || null,
        email_text: bodyText,
        email_html: html,
        email_message_id: info.messageId || null,
      }),
    });
    } catch (saveErr) {
      await titanDone;
      console.error("send-email: sent but could not save the copy:", saveErr.message);
      return res.status(200).json({
        ok: true,
        note: null,
        warning: "The email was sent, but a copy could not be saved to the Emails tab. Do not send it again.",
        detail: String(saveErr.message || saveErr).slice(0, 300),
      });
    }

    await titanDone;

    // Save the attachments with it, so Sent shows them too.
    if (files.length && note) {
      const saved = [];
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const path = `${familyId}/${note.id}/${i + 1}-${f.filename}`;
        const up = await fetch(`${SB()}/storage/v1/object/email-attachments/${path.split("/").map(encodeURIComponent).join("/")}`, {
          method: "POST",
          headers: { apikey: KEY(), Authorization: `Bearer ${KEY()}`, "Content-Type": f.contentType, "x-upsert": "true" },
          body: f.content,
        });
        saved.push({ name: f.filename, type: f.contentType, size: f.content.length, path: up.ok ? path : null, ...(up.ok ? {} : { error: "couldn't be saved" }) });
      }
      const [patched] = await sb(`case_notes?id=eq.${note.id}`, { method: "PATCH", body: JSON.stringify({ email_attachments: saved }) });
      return res.status(200).json({ ok: true, note: patched || note, titan: state.titan, route: state.route });
    }
    return res.status(200).json({ ok: true, note, titan: state.titan, route: state.route });
  } catch (err) {
    const msg = String(err?.message || err);
    const code = err?.code ? `${err.code}: ` : "";
    const detail = `${code}${err?.response || msg}`.slice(0, 300);
    console.error("send-email failed:", detail, "stage:", state.stage);
    if (res.headersSent) return;
    const timedOut = /ETIMEDOUT|ESOCKET|ECONNECTION|ECONNRESET|timed? ?out|Greeting never received/i.test(`${err?.code} ${msg}`);
    return res.status(500).json({
      error: timedOut
        ? "The email server didn't answer in time. Check the Sent folder before trying again, in case it did go out."
        : /550|5\.1\.9|not correctly configured/i.test(msg)
        ? "The email server refused it (domain not verified for sending). Check the DKIM/SPF records on ImprovMX."
        : /\b535\b|EAUTH|invalid login|authentication/i.test(`${err?.code} ${msg}`)
        ? "The email server login failed. Check the email login variables on Vercel (IMPROVMX_SMTP_USER / IMPROVMX_SMTP_PASS, or SMTP_USER / SMTP_PASS)."
        : "Couldn't send that email.",
      detail,
    });
  }
}

// The function is killed by Vercel at 30s with a blank 504. This answers first, at 24s,
// and says which step it was on, and whether the mail had already been handed over.
export default async function handler(req, res) {
  const state = { stage: "starting", sent: false };
  const timer = setTimeout(() => {
    if (res.headersSent) return;
    console.error("send-email watchdog: still working at 24s, stage:", state.stage, "last SMTP:", state.smtp);
    res.status(504).json({
      error: state.sent
        ? "The email was sent, but saving its copy took too long. Do not send it again; check the family's Sent list."
        : `Sending took too long (stuck while ${state.stage}). It may still have gone out, so check the Sent list before trying again.`,
      detail: `stage: ${state.stage}; last SMTP step: ${state.smtp || "none"}`,
    });
  }, 24_000);
  try {
    await sendHandler(req, res, state);
  } catch (e) {
    console.error("send-email handler error:", e?.message);
  } finally {
    clearTimeout(timer);
  }
}
