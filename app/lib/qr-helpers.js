// Pure helpers for building QR payloads and color math. No DOM access here.

export const PRESETS = [
  { name: "Classic", fg: "#18181b", bg: "#ffffff" },
  { name: "Indigo", fg: "#4338ca", bg: "#eef2ff" },
  { name: "Forest", fg: "#14532d", bg: "#f0fdf4" },
  { name: "Crimson", fg: "#7f1d1d", bg: "#fef2f2" },
  { name: "Night", fg: "#fafafa", bg: "#09090b" },
];

const ESCAPE_MAP = { "\\": "\\\\", ";": "\\;", ",": "\\,", ":": "\\:" };

function escapeVal(value) {
  return String(value ?? "").replace(/[;:,\\]/g, (ch) => ESCAPE_MAP[ch]);
}

/** WIFI payload per the accepted convention: WIFI:T:<enc>;S:<ssid>;P:<pass>;H:<bool>;; */
export function buildWifiPayload({ ssid, password, encryption, hidden }) {
  if (!ssid.trim()) return "";
  const type = encryption === "none" ? "nopass" : encryption; // WPA -> WPA, WEP -> WEP
  let out = "WIFI:";
  out += `T:${type};`;
  out += `S:${escapeVal(ssid)};`;
  if (encryption !== "none") out += `P:${escapeVal(password)};`;
  if (hidden) out += "H:true;";
  out += ";";
  return out;
}

/** vCard 3.0 payload. */
export function buildVcardPayload({ first, last, phone, email, company, website }) {
  const hasAny = [first, last, phone, email, company, website].some((v) => v && v.trim());
  if (!hasAny) return "";
  const lines = ["BEGIN:VCARD", "VERSION:3.0"];
  const n = [escapeVal(last), escapeVal(first)].join(";");
  if (n.replace(/;|\s/g, "")) lines.push(`N:${n}`);
  const fn = [first, last].map((v) => (v || "").trim()).filter(Boolean).join(" ");
  if (fn) lines.push(`FN:${fn}`);
  if (company && company.trim()) lines.push(`ORG:${escapeVal(company)}`);
  if (website && website.trim()) lines.push(`URL:${website.trim()}`);
  if (phone && phone.trim()) lines.push(`TEL;TYPE=CELL:${escapeVal(phone.trim())}`);
  if (email && email.trim()) lines.push(`EMAIL;TYPE=INTERNET:${escapeVal(email.trim())}`);
  lines.push("END:VCARD");
  return lines.join("\n");
}

/** mailto: payload with subject and body. */
export function buildMailtoPayload({ to, subject, body }) {
  if (!to || !to.trim()) return "";
  const params = [];
  if (subject && subject.trim()) params.push(`subject=${encodeURIComponent(subject.trim())}`);
  if (body && body.trim()) params.push(`body=${encodeURIComponent(body)}`);
  const query = params.length ? `?${params.join("&")}` : "";
  return `mailto:${to.trim()}${query}`;
}

// --- Color utilities (WCAG 2.x) ---

export function hexToRgb(hex) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || "");
  if (!m) return null;
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}

function channelLuminance(channel) {
  const c = channel / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function relativeLuminance({ r, g, b }) {
  return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b);
}

/** Contrast ratio between two hex colors (1–21). Returns null for invalid input. */
export function contrastRatio(hexA, hexB) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  if (!a || !b) return null;
  const l1 = relativeLuminance({ r: a[0], g: a[1], b: a[2] });
  const l2 = relativeLuminance({ r: b[0], g: b[1], b: b[2] });
  const [light, dark] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (light + 0.05) / (dark + 0.05);
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}