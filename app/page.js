"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import QRCodeStyling from "qr-code-styling";
import styles from "./page.module.css";
import {
  PRESETS,
  buildWifiPayload,
  buildVcardPayload,
  buildMailtoPayload,
  contrastRatio,
  downloadBlob,
} from "./lib/qr-helpers";

const TABS = [
  { id: "url", label: "URL / Text" },
  { id: "wifi", label: "Wi-Fi" },
  { id: "vcard", label: "Contact" },
  { id: "email", label: "Email" },
];

const DOT_STYLES = [
  { value: "square", label: "Square" },
  { value: "rounded", label: "Rounded" },
  { value: "dots", label: "Dots" },
];

const CORNER_STYLES = [
  { value: "square", label: "Square" },
  { value: "extra-rounded", label: "Extra Rounded" },
  { value: "dot", label: "Dot" },
];

const ECC_LEVELS = [
  { value: "L", label: "L · 7%" },
  { value: "M", label: "M · 15%" },
  { value: "Q", label: "Q · 25%" },
  { value: "H", label: "H · 30%" },
];

const PNG_SIZES = [512, 1024, 2048];
const PREVIEW_SIZE = 300;

// --- Theme store (localStorage + system preference) ---

const THEME_EVENT = "qr-theme-change";

function getThemeSnapshot() {
  try {
    const saved = window.localStorage.getItem("qr-theme");
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // storage unavailable (private mode etc.) — fall through to system
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function subscribeTheme(callback) {
  const handler = () => callback();
  window.addEventListener(THEME_EVENT, handler);
  window.addEventListener("storage", handler);
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", handler);
  return () => {
    window.removeEventListener(THEME_EVENT, handler);
    window.removeEventListener("storage", handler);
    mq.removeEventListener("change", handler);
  };
}

function cornerOptionsFor(style) {
  // The corner-eye style controls both the frame and the center dot.
  if (style === "square") {
    return { square: "square", dot: "square" };
  }
  if (style === "extra-rounded") {
    return { square: "extra-rounded", dot: "dot" };
  }
  return { square: "dot", dot: "dot" }; // "dot" frame renders a ring
}

function Segmented({ options, value, onChange, label }) {
  return (
    <div className={styles.segmented} role="radiogroup" aria-label={label}>
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="radio"
          aria-checked={value === opt.value}
          className={`${styles.segBtn} ${value === opt.value ? styles.segActive : ""}`}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

function Field({ label, children, hint }) {
  return (
    <label className={styles.field}>
      <span className={styles.fieldLabel}>{label}</span>
      {children}
      {hint ? <span className={styles.fieldHint}>{hint}</span> : null}
    </label>
  );
}

export default function Home() {
  const theme = useSyncExternalStore(subscribeTheme, getThemeSnapshot, () => "light");
  const [tab, setTab] = useState("url");

  // Content state
  const [urlText, setUrlText] = useState("https://example.com");
  const [wifi, setWifi] = useState({ ssid: "", password: "", encryption: "WPA", hidden: false });
  const [vcard, setVcard] = useState({ first: "", last: "", phone: "", email: "", company: "", website: "" });
  const [mailto, setMailto] = useState({ to: "", subject: "", body: "" });

  // Style state
  const [fg, setFg] = useState("#18181b");
  const [bg, setBg] = useState("#ffffff");
  const [transparentBg, setTransparentBg] = useState(false);
  const [dotStyle, setDotStyle] = useState("rounded");
  const [cornerStyle, setCornerStyle] = useState("extra-rounded");
  const [ecc, setEcc] = useState("M");
  const [quiet, setQuiet] = useState(4); // quiet zone in preview px
  const [logo, setLogo] = useState(null); // data URL
  const [logoSize, setLogoSize] = useState(30); // percent of QR width
  const [dragging, setDragging] = useState(false);

  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  const previewRef = useRef(null);
  const qrInstance = useRef(null);
  const fileInput = useRef(null);

  const showToast = useCallback((message) => {
    setToast(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2200);
  }, []);

  // Theme persistence: write through to the store, which notifies subscribers.
  const toggleTheme = useCallback(() => {
    const next = getThemeSnapshot() === "dark" ? "light" : "dark";
    try {
      window.localStorage.setItem("qr-theme", next);
    } catch {
      // storage unavailable — theme still applies for this page view
    }
    window.dispatchEvent(new Event(THEME_EVENT));
  }, []);

  // Reflect the theme on <html> for CSS variables.
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // Encoded payload for the active tab
  const data = useMemo(() => {
    switch (tab) {
      case "wifi":
        return buildWifiPayload(wifi);
      case "vcard":
        return buildVcardPayload(vcard);
      case "email":
        return buildMailtoPayload(mailto);
      default:
        return urlText.trim();
    }
  }, [tab, wifi, vcard, mailto, urlText]);

  const ratio = useMemo(
    () => (transparentBg ? null : contrastRatio(fg, bg)),
    [fg, bg, transparentBg]
  );
  const lowContrast = ratio !== null && ratio < 4.5;

  // Full QR options, rebuilt whenever anything changes.
  const options = useMemo(() => {
    const corners = cornerOptionsFor(cornerStyle);
    return {
      width: PREVIEW_SIZE,
      height: PREVIEW_SIZE,
      type: "svg",
      data: data || "",
      margin: quiet,
      qrOptions: { errorCorrectionLevel: ecc },
      // qr-code-styling reads imageOptions fields unconditionally during
      // sanitization, so a concrete object must always be passed. An empty
      // (falsy) `image` makes the library skip the logo rendering path, and
      // explicitly overriding keys is required because its merge keeps
      // previous values for keys absent from the new options.
      image: logo || "",
      imageOptions: {
        imageSize: logoSize / 100,
        hideBackgroundDots: true,
        margin: 0,
      },
      dotsOptions: { type: dotStyle === "rounded" ? "rounded" : dotStyle, color: fg },
      cornersSquareOptions: { type: corners.square, color: fg },
      cornersDotOptions: { type: corners.dot, color: fg },
      backgroundOptions: { color: transparentBg ? undefined : bg },
    };
  }, [data, quiet, ecc, logo, logoSize, dotStyle, cornerStyle, fg, bg, transparentBg]);

  // Live preview — the QR re-renders instantly on every change.
  useEffect(() => {
    const el = previewRef.current;
    if (!el) return;
    if (!qrInstance.current) {
      qrInstance.current = new QRCodeStyling(options);
    }
    qrInstance.current.update(options);
    // Keep the instance attached to the live node (it can be re-mounted).
    if (qrInstance.current._container !== el) {
      qrInstance.current.append(el);
    }
  }, [options]);

  const exportInstance = useCallback(
    (size) =>
      new QRCodeStyling({
        ...options,
        width: size,
        height: size,
        margin: Math.round((quiet * size) / PREVIEW_SIZE),
        type: size >= 1024 ? "canvas" : "svg",
      }),
    [options, quiet]
  );

  const handleLogoFile = useCallback(
    (file) => {
      if (!file) return;
      if (!/^image\/(png|svg\+xml|jpeg|jpg)$/.test(file.type)) {
        showToast("Logo must be a PNG, SVG or JPG image");
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        setLogo(String(reader.result));
        // A logo covers modules — guarantee High error correction.
        setEcc((prev) => {
          if (prev !== "H") showToast("Error correction raised to High (logo added)");
          return "H";
        });
      };
      reader.readAsDataURL(file);
    },
    [showToast]
  );

  const handleDrop = useCallback(
    (e) => {
      e.preventDefault();
      setDragging(false);
      handleLogoFile(e.dataTransfer.files?.[0]);
    },
    [handleLogoFile]
  );

  const handleExportPng = useCallback(
    async (size) => {
      if (!data) return showToast("Add some content first");
      try {
        const blob = await exportInstance(size).getRawData("png");
        downloadBlob(blob, `qr-code-${size}.png`);
        showToast(`Downloaded QR code (${size}px PNG)`);
      } catch {
        showToast("Export failed — please try again");
      }
    },
    [data, exportInstance, showToast]
  );

  const handleExportSvg = useCallback(async () => {
    if (!data) return showToast("Add some content first");
    try {
      const blob = await exportInstance(PREVIEW_SIZE * 2).getRawData("svg");
      downloadBlob(blob, "qr-code.svg");
      showToast("Downloaded QR code (SVG)");
    } catch {
      showToast("Export failed — please try again");
    }
  }, [data, exportInstance, showToast]);

  const handleCopy = useCallback(async () => {
    if (!data) return showToast("Add some content first");
    try {
      const blob = await exportInstance(1024).getRawData("png");
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      showToast("Copied!");
    } catch {
      showToast("Clipboard copy blocked by the browser");
    }
  }, [data, exportInstance, showToast]);

  const updateWifi = (patch) => setWifi((prev) => ({ ...prev, ...patch }));
  const updateVcard = (patch) => setVcard((prev) => ({ ...prev, ...patch }));
  const updateMailto = (patch) => setMailto((prev) => ({ ...prev, ...patch }));

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.brand}>
          <span className={styles.brandMark} aria-hidden="true">
            ▦
          </span>
          <h1 className={styles.title}>QR Creator</h1>
        </div>
        <button
          type="button"
          className={styles.themeToggle}
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
        >
          {theme === "dark" ? "☀️ Light" : "🌙 Dark"}
        </button>
      </header>

      <main className={styles.workspace}>
        <section className={styles.controls} aria-label="QR code controls">
          <nav className={styles.tabs} role="tablist" aria-label="Content type">
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                className={`${styles.tab} ${tab === t.id ? styles.tabActive : ""}`}
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </nav>

          <div className={styles.panel}>
            {tab === "url" && (
              <Field label="Link or text" hint="Anything you type renders instantly.">
                <input
                  className={styles.input}
                  type="text"
                  value={urlText}
                  onChange={(e) => setUrlText(e.target.value)}
                  placeholder="https://example.com"
                />
              </Field>
            )}

            {tab === "wifi" && (
              <>
                <Field label="Network name (SSID)">
                  <input
                    className={styles.input}
                    type="text"
                    value={wifi.ssid}
                    onChange={(e) => updateWifi({ ssid: e.target.value })}
                    placeholder="MyNetwork"
                  />
                </Field>
                <Field label="Password">
                  <input
                    className={styles.input}
                    type="text"
                    value={wifi.password}
                    onChange={(e) => updateWifi({ password: e.target.value })}
                    placeholder={wifi.encryption === "none" ? "Not required" : "••••••••"}
                    disabled={wifi.encryption === "none"}
                  />
                </Field>
                <Field label="Encryption">
                  <Segmented
                    label="Encryption"
                    value={wifi.encryption}
                    onChange={(v) => updateWifi({ encryption: v })}
                    options={[
                      { value: "WPA", label: "WPA/WPA2" },
                      { value: "WEP", label: "WEP" },
                      { value: "none", label: "None" },
                    ]}
                  />
                </Field>
                <label className={styles.checkRow}>
                  <input
                    type="checkbox"
                    checked={wifi.hidden}
                    onChange={(e) => updateWifi({ hidden: e.target.checked })}
                  />
                  <span>Hidden network</span>
                </label>
              </>
            )}

            {tab === "vcard" && (
              <>
                <div className={styles.grid2}>
                  <Field label="First name">
                    <input className={styles.input} type="text" value={vcard.first} onChange={(e) => updateVcard({ first: e.target.value })} placeholder="Ada" />
                  </Field>
                  <Field label="Last name">
                    <input className={styles.input} type="text" value={vcard.last} onChange={(e) => updateVcard({ last: e.target.value })} placeholder="Lovelace" />
                  </Field>
                </div>
                <div className={styles.grid2}>
                  <Field label="Phone">
                    <input className={styles.input} type="tel" value={vcard.phone} onChange={(e) => updateVcard({ phone: e.target.value })} placeholder="+1 555 0100" />
                  </Field>
                  <Field label="Email">
                    <input className={styles.input} type="email" value={vcard.email} onChange={(e) => updateVcard({ email: e.target.value })} placeholder="ada@example.com" />
                  </Field>
                </div>
                <Field label="Company">
                  <input className={styles.input} type="text" value={vcard.company} onChange={(e) => updateVcard({ company: e.target.value })} placeholder="Analytical Engines Inc." />
                </Field>
                <Field label="Website">
                  <input className={styles.input} type="url" value={vcard.website} onChange={(e) => updateVcard({ website: e.target.value })} placeholder="https://example.com" />
                </Field>
              </>
            )}

            {tab === "email" && (
              <>
                <Field label="Recipient">
                  <input className={styles.input} type="email" value={mailto.to} onChange={(e) => updateMailto({ to: e.target.value })} placeholder="hello@example.com" />
                </Field>
                <Field label="Subject">
                  <input className={styles.input} type="text" value={mailto.subject} onChange={(e) => updateMailto({ subject: e.target.value })} placeholder="Hello there" />
                </Field>
                <Field label="Body">
                  <textarea className={styles.textarea} rows={3} value={mailto.body} onChange={(e) => updateMailto({ body: e.target.value })} placeholder="Write a message…" />
                </Field>
              </>
            )}
          </div>

          <h2 className={styles.sectionTitle}>Colors</h2>
          <div className={styles.presets} role="group" aria-label="Color presets">
            {PRESETS.map((p) => (
              <button
                key={p.name}
                type="button"
                className={styles.preset}
                onClick={() => {
                  setFg(p.fg);
                  setBg(p.bg);
                  setTransparentBg(false);
                }}
                title={p.name}
              >
                <span className={styles.presetSwatch} style={{ background: p.bg, color: p.fg }}>
                  ▦
                </span>
                <span className={styles.presetName}>{p.name}</span>
              </button>
            ))}
          </div>
          <div className={styles.grid2}>
            <Field label="Foreground">
              <span className={styles.colorRow}>
                <input className={styles.colorPicker} type="color" value={fg} onChange={(e) => setFg(e.target.value)} aria-label="Foreground color" />
                <code className={styles.colorValue}>{fg}</code>
              </span>
            </Field>
            <Field label="Background">
              <span className={styles.colorRow}>
                <input
                  className={styles.colorPicker}
                  type="color"
                  value={bg}
                  onChange={(e) => setBg(e.target.value)}
                  disabled={transparentBg}
                  aria-label="Background color"
                />
                <code className={styles.colorValue}>{transparentBg ? "transparent" : bg}</code>
              </span>
            </Field>
          </div>
          <label className={styles.checkRow}>
            <input type="checkbox" checked={transparentBg} onChange={(e) => setTransparentBg(e.target.checked)} />
            <span>Transparent background</span>
          </label>

          <h2 className={styles.sectionTitle}>Styling</h2>
          <div className={styles.controlGrid}>
            <Field label="Dot style">
              <Segmented label="Dot style" value={dotStyle} onChange={setDotStyle} options={DOT_STYLES} />
            </Field>
            <Field label="Corner eyes">
              <Segmented label="Corner eyes" value={cornerStyle} onChange={setCornerStyle} options={CORNER_STYLES} />
            </Field>
            <Field label="Error correction" hint={logo ? "Raised to H automatically while a logo is set." : undefined}>
              <Segmented label="Error correction" value={ecc} onChange={setEcc} options={ECC_LEVELS} />
            </Field>
            <Field label={`Quiet zone — ${quiet}px`}>
              <input className={styles.range} type="range" min={0} max={40} value={quiet} onChange={(e) => setQuiet(Number(e.target.value))} aria-label="Quiet zone size" />
            </Field>
          </div>

          <h2 className={styles.sectionTitle}>Center logo</h2>
          <div
            className={`${styles.dropzone} ${dragging ? styles.dropzoneActive : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
          >
            {logo ? (
              <div className={styles.logoPreview}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={logo} alt="Center logo preview" className={styles.logoImg} />
                <div className={styles.logoActions}>
                  <input
                    className={styles.range}
                    type="range"
                    min={10}
                    max={50}
                    value={logoSize}
                    onChange={(e) => setLogoSize(Number(e.target.value))}
                    aria-label="Logo size"
                  />
                  <span className={styles.logoSizeLabel}>{logoSize}%</span>
                  <button type="button" className={styles.dangerBtn} onClick={() => setLogo(null)}>
                    Remove logo
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" className={styles.dropzoneBtn} onClick={() => fileInput.current?.click()}>
                <span aria-hidden="true">⬆</span> Drag &amp; drop a logo here, or <u>browse</u>
                <span className={styles.dropzoneHint}>PNG, SVG or JPG</span>
              </button>
            )}
            <input
              ref={fileInput}
              type="file"
              accept="image/png,image/svg+xml,image/jpeg"
              hidden
              onChange={(e) => {
                handleLogoFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>
        </section>

        <aside className={styles.previewColumn} aria-label="Live preview">
          <div className={styles.previewCard}>
            <div className={`${styles.qrBox} ${transparentBg ? styles.checkerboard : ""}`}>
              <div ref={previewRef} className={styles.qrHolder} hidden={!data} />
              {!data && <p className={styles.emptyHint}>Add content to see the QR code…</p>}
            </div>

            {lowContrast && (
              <div className={styles.warnBadge} role="status">
                ⚠ Low contrast ({ratio?.toFixed(1)}:1) — scanning may be harder. Try a preset.
              </div>
            )}

            <div className={styles.exportBlock}>
              <span className={styles.exportLabel}>Download PNG</span>
              <div className={styles.exportRow}>
                {PNG_SIZES.map((size) => (
                  <button key={size} type="button" className={styles.btn} onClick={() => handleExportPng(size)}>
                    {size}px
                  </button>
                ))}
              </div>
              <div className={styles.exportRow}>
                <button type="button" className={styles.btnPrimary} onClick={handleExportSvg}>
                  SVG (vector)
                </button>
                <button type="button" className={styles.btn} onClick={handleCopy}>
                  Copy image
                </button>
              </div>
            </div>
          </div>
        </aside>
      </main>

      {toast && (
        <div className={styles.toast} role="status">
          {toast}
        </div>
      )}
    </div>
  );
}