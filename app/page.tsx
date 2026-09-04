"use client";

import QRCode from "qrcode";
import { ChangeEvent, DragEvent, useEffect, useRef, useState } from "react";

const EXPORT_SIZE = 2048;
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const LOGO_SIZE = 328;
const LOGO_PADDING = 38;
const CAPTION_HEIGHT = 288;
const CAPTION_MAX_LENGTH = 64;
const CAPTION_FONT_SIZE = 76;
const CAPTION_LINE_HEIGHT = 96;

type Background = "transparent" | "white";
type ShapeStyle = "square" | "bloom" | "tulip";
type SplashStage = "pink" | "scanned" | "exiting";

type IconName = "arrow" | "check" | "close" | "download" | "image" | "upload";

const SHAPE_STYLES: ReadonlyArray<{ id: ShapeStyle; label: string; description: string }> = [
  { id: "square", label: "Classic", description: "Sharp modules for maximum scan compatibility" },
  { id: "bloom", label: "Soft bloom", description: "Rounded modules with a floral feel" },
  { id: "tulip", label: "Tulip petals", description: "Petal-shaped modules with standard QR markers" },
];

function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  const paths: Record<IconName, React.ReactNode> = {
    arrow: <><path d="M5 12h14" /><path d="m14 7 5 5-5 5" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    close: <><path d="m6 6 12 12" /><path d="m18 6-12 12" /></>,
    download: <><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M4 20h16" /></>,
    image: <><rect x="3" y="4" width="18" height="16" rx="1" /><circle cx="8.5" cy="9" r="1.5" /><path d="m3 16 5-5 4 4 3-3 6 6" /></>,
    upload: <><path d="M12 17V5" /><path d="m7 10 5-5 5 5" /><path d="M4 20h16" /></>,
  };

  return (
    <svg
      aria-hidden="true"
      fill="none"
      height={size}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
      viewBox="0 0 24 24"
      width={size}
    >
      {paths[name]}
    </svg>
  );
}

function TulipLogo() {
  return (
    <svg
      aria-hidden="true"
      className="h-11 w-11"
      fill="none"
      viewBox="0 0 48 48"
    >
      <rect width="48" height="48" fill="#000000" />
      <path
        d="M14 12.5c4.2.2 7.8 2.3 10 5.5 2.2-3.2 5.8-5.3 10-5.5v6.2C34 25.5 29.7 30 24 30s-10-4.5-10-11.3v-6.2Z"
        fill="#ffffff"
      />
      <path d="M24 29.5V40" stroke="#ffffff" strokeWidth="2.5" />
      <path
        d="M23.7 36.6c-4.4.1-7.3-1.6-8.7-5.1 4-.3 7 1.4 8.7 5.1Zm.6.6c4.4.1 7.3-1.6 8.7-5.1-4-.3-7 1.4-8.7 5.1Z"
        fill="#ffffff"
      />
    </svg>
  );
}

function SplashMark() {
  return (
    <div className="splash-mark">
      <span className="splash-corner splash-corner--top-left" />
      <span className="splash-corner splash-corner--top-right" />
      <span className="splash-corner splash-corner--bottom-left" />
      <span className="splash-corner splash-corner--bottom-right" />
      <svg aria-hidden="true" className="splash-tulip" fill="none" viewBox="0 0 48 48">
        <path
          d="M14 12.5c4.2.2 7.8 2.3 10 5.5 2.2-3.2 5.8-5.3 10-5.5v6.2C34 25.5 29.7 30 24 30s-10-4.5-10-11.3v-6.2Z"
          fill="currentColor"
        />
        <path d="M24 29.5V40" stroke="currentColor" strokeWidth="2.5" />
        <path
          d="M23.7 36.6c-4.4.1-7.3-1.6-8.7-5.1 4-.3 7 1.4 8.7 5.1Zm.6.6c4.4.1 7.3-1.6 8.7-5.1-4-.3-7 1.4-8.7 5.1Z"
          fill="currentColor"
        />
      </svg>
      <span className="splash-scan-line" />
    </div>
  );
}

function ShapePreview({ style }: { style: ShapeStyle }) {
  if (style === "tulip") {
    return (
      <svg aria-hidden="true" className="h-7 w-7" fill="none" viewBox="0 0 24 24">
        <path d="M5 4.5c2.4.1 4.4 1.3 5.7 3.1 1.3-1.8 3.3-3 5.7-3.1V8c0 3.7-2.5 6.5-5.7 6.5S5 11.7 5 8V4.5Z" fill="currentColor" />
        <path d="M10.7 14.3V20M10.6 18.1c-2.6 0-4.2-.9-5-2.9 2.4-.2 4 .8 5 2.9Zm.3.3c2.6 0 4.2-.9 5-2.9-2.4-.2-4 .8-5 2.9Z" stroke="currentColor" strokeWidth="1.4" />
      </svg>
    );
  }

  return (
    <span className="grid h-7 w-7 grid-cols-2 gap-1" aria-hidden="true">
      {[0, 1, 2, 3].map((cell) => (
        <span key={cell} className={`bg-current ${style === "bloom" ? "rounded-full" : ""}`} />
      ))}
    </span>
  );
}

function roundedRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  context.beginPath();
  context.roundRect(x, y, width, height, radius);
}

function isFinderModule(row: number, column: number, size: number) {
  return (
    (row < 7 && column < 7)
    || (row < 7 && column >= size - 7)
    || (row >= size - 7 && column < 7)
  );
}

function drawTulipModule(context: CanvasRenderingContext2D, x: number, y: number, size: number) {
  context.beginPath();
  context.moveTo(x + size * 0.1, y + size * 0.16);
  context.bezierCurveTo(
    x + size * 0.27,
    y + size * 0.16,
    x + size * 0.4,
    y + size * 0.28,
    x + size * 0.5,
    y + size * 0.43,
  );
  context.bezierCurveTo(
    x + size * 0.6,
    y + size * 0.28,
    x + size * 0.73,
    y + size * 0.16,
    x + size * 0.9,
    y + size * 0.16,
  );
  context.lineTo(x + size * 0.9, y + size * 0.43);
  context.bezierCurveTo(
    x + size * 0.9,
    y + size * 0.64,
    x + size * 0.72,
    y + size * 0.74,
    x + size * 0.5,
    y + size * 0.74,
  );
  context.bezierCurveTo(
    x + size * 0.28,
    y + size * 0.74,
    x + size * 0.1,
    y + size * 0.64,
    x + size * 0.1,
    y + size * 0.43,
  );
  context.closePath();
  context.fill();

  context.fillRect(x + size * 0.45, y + size * 0.68, size * 0.1, size * 0.22);
  context.beginPath();
  context.moveTo(x + size * 0.47, y + size * 0.82);
  context.bezierCurveTo(x + size * 0.3, y + size * 0.8, x + size * 0.2, y + size * 0.71, x + size * 0.16, y + size * 0.61);
  context.bezierCurveTo(x + size * 0.31, y + size * 0.61, x + size * 0.43, y + size * 0.69, x + size * 0.5, y + size * 0.8);
  context.closePath();
  context.fill();
  context.beginPath();
  context.moveTo(x + size * 0.53, y + size * 0.82);
  context.bezierCurveTo(x + size * 0.7, y + size * 0.8, x + size * 0.8, y + size * 0.71, x + size * 0.84, y + size * 0.61);
  context.bezierCurveTo(x + size * 0.69, y + size * 0.61, x + size * 0.57, y + size * 0.69, x + size * 0.5, y + size * 0.8);
  context.closePath();
  context.fill();
}

function drawStyledQr(
  context: CanvasRenderingContext2D,
  value: string,
  background: Background,
  shapeStyle: Exclude<ShapeStyle, "square">,
) {
  const qr = QRCode.create(value, { errorCorrectionLevel: "H" });
  const quietZone = 4;
  const moduleSize = EXPORT_SIZE / (qr.modules.size + quietZone * 2);

  if (background === "white") {
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, EXPORT_SIZE, EXPORT_SIZE);
  }

  context.fillStyle = "#000000";
  for (let row = 0; row < qr.modules.size; row += 1) {
    for (let column = 0; column < qr.modules.size; column += 1) {
      if (!qr.modules.get(row, column)) continue;

      const x = (column + quietZone) * moduleSize;
      const y = (row + quietZone) * moduleSize;
      if (isFinderModule(row, column, qr.modules.size) || qr.modules.isReserved(row, column)) {
        context.fillRect(x, y, moduleSize, moduleSize);
        continue;
      }

      context.beginPath();
      if (shapeStyle === "bloom") {
        context.arc(x + moduleSize / 2, y + moduleSize / 2, moduleSize * 0.5, 0, Math.PI * 2);
      } else {
        drawTulipModule(context, x, y, moduleSize);
      }
      if (shapeStyle === "bloom") context.fill();
    }
  }
}

function drawContainedImage(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  size: number,
) {
  const scale = Math.min(size / image.naturalWidth, size / image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  context.drawImage(
    image,
    x + (size - width) / 2,
    y + (size - height) / 2,
    width,
    height,
  );
}

function wrapCaption(context: CanvasRenderingContext2D, caption: string, maxWidth: number) {
  const words = caption.trim().split(/\s+/);
  const lines: string[] = [];
  let line = "";

  for (const word of words) {
    const nextLine = line ? `${line} ${word}` : word;
    if (context.measureText(nextLine).width <= maxWidth) {
      line = nextLine;
      continue;
    }

    if (line) {
      lines.push(line);
    }

    if (context.measureText(word).width <= maxWidth) {
      line = word;
      continue;
    }

    line = "";
    for (const character of word) {
      if (context.measureText(line + character).width > maxWidth && line) {
        lines.push(line);
        line = character;
      } else {
        line += character;
      }
    }
  }
  if (line) lines.push(line);

  return lines;
}

function drawCaption(context: CanvasRenderingContext2D, caption: string) {
  const maxWidth = EXPORT_SIZE - 320;
  let fontSize = CAPTION_FONT_SIZE;
  let lines: string[] = [];

  do {
    context.font = `600 ${fontSize}px Arial, sans-serif`;
    lines = wrapCaption(context, caption, maxWidth);
    fontSize -= 2;
  } while (lines.length > 2 && fontSize >= 44);

  const lineHeight = Math.max(CAPTION_LINE_HEIGHT * (fontSize + 2) / CAPTION_FONT_SIZE, 54);
  const firstLineY = EXPORT_SIZE + CAPTION_HEIGHT / 2 - ((lines.length - 1) * lineHeight) / 2;

  lines.forEach((text, index) => {
    context.fillText(text, EXPORT_SIZE / 2, firstLineY + index * lineHeight);
  });
}

export default function Home() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [content, setContent] = useState("https://example.com");
  const [caption, setCaption] = useState("");
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [logoName, setLogoName] = useState("");
  const [qrImage, setQrImage] = useState("");
  const [error, setError] = useState("");
  const [isGenerating, setIsGenerating] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [background, setBackground] = useState<Background>("white");
  const [shapeStyle, setShapeStyle] = useState<ShapeStyle>("square");
  const [showSplash, setShowSplash] = useState(true);
  const [splashStage, setSplashStage] = useState<SplashStage>("pink");

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const scanDelay = reducedMotion ? 0 : 1050;
    const exitDelay = reducedMotion ? 140 : 1450;
    const removeDelay = reducedMotion ? 280 : 1900;
    const scanTimer = window.setTimeout(() => setSplashStage("scanned"), scanDelay);
    const exitTimer = window.setTimeout(() => setSplashStage("exiting"), exitDelay);
    const removeTimer = window.setTimeout(() => setShowSplash(false), removeDelay);

    return () => {
      window.clearTimeout(scanTimer);
      window.clearTimeout(exitTimer);
      window.clearTimeout(removeTimer);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const value = content.trim();
      if (!value) {
        setQrImage("");
        setError("Enter a link or text to generate a QR code.");
        setIsGenerating(false);
        return;
      }

      setIsGenerating(true);
      try {
        const qrCanvas = document.createElement("canvas");
        qrCanvas.width = EXPORT_SIZE;
        qrCanvas.height = EXPORT_SIZE;
        const qrContext = qrCanvas.getContext("2d");
        if (!qrContext) throw new Error("Canvas is not available.");

        if (shapeStyle === "square") {
          await QRCode.toCanvas(qrCanvas, value, {
            width: EXPORT_SIZE,
            margin: 4,
            errorCorrectionLevel: "H",
            color: {
              dark: "#000000",
              light: background === "white" ? "#ffffff" : "#00000000",
            },
          });
        } else {
          drawStyledQr(qrContext, value, background, shapeStyle);
        }

        if (logo) {
          const context = qrCanvas.getContext("2d");
          if (!context) throw new Error("Canvas is not available.");

          const plateSize = LOGO_SIZE + LOGO_PADDING * 2;
          const plateX = (EXPORT_SIZE - plateSize) / 2;
          const logoX = (EXPORT_SIZE - LOGO_SIZE) / 2;

          context.fillStyle = "#ffffff";
          roundedRect(context, plateX, plateX, plateSize, plateSize, 54);
          context.fill();

          context.save();
          roundedRect(context, logoX, logoX, LOGO_SIZE, LOGO_SIZE, 38);
          context.clip();
          drawContainedImage(context, logo, logoX, logoX, LOGO_SIZE);
          context.restore();
        }

        const trimmedCaption = caption.trim();
        const exportCanvas = document.createElement("canvas");
        exportCanvas.width = EXPORT_SIZE;
        exportCanvas.height = EXPORT_SIZE + (trimmedCaption ? CAPTION_HEIGHT : 0);
        const exportContext = exportCanvas.getContext("2d");
        if (!exportContext) throw new Error("Canvas is not available.");

        if (background === "white") {
          exportContext.fillStyle = "#ffffff";
          exportContext.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
        }
        exportContext.drawImage(qrCanvas, 0, 0);

        if (trimmedCaption) {
          exportContext.fillStyle = "#000000";
          exportContext.textAlign = "center";
          exportContext.textBaseline = "middle";
          drawCaption(exportContext, trimmedCaption);
        }

        if (!cancelled) {
          setQrImage(exportCanvas.toDataURL("image/png"));
          setError("");
        }
      } catch {
        if (!cancelled) {
          setQrImage("");
          setError("This content could not be encoded. Try a shorter value.");
        }
      } finally {
        if (!cancelled) setIsGenerating(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [background, caption, content, logo, shapeStyle]);

  function loadLogo(file: File) {
    if (!file.type.startsWith("image/")) {
      setError("Choose a PNG, JPG, SVG, or WebP image.");
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setError("Choose an image smaller than 5 MB.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") return;
      const image = new Image();
      image.onload = () => {
        setLogo(image);
        setLogoName(file.name);
        setError("");
      };
      image.onerror = () => setError("That image could not be read.");
      image.src = reader.result;
    };
    reader.onerror = () => setError("That image could not be read.");
    reader.readAsDataURL(file);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) loadLogo(file);
    event.target.value = "";
  }

  function handleDrop(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) loadLogo(file);
  }

  function removeLogo() {
    setLogo(null);
    setLogoName("");
    setError("");
  }

  function downloadQr() {
    if (!qrImage) return;
    const link = document.createElement("a");
    link.download = `tulipqr-${background}.png`;
    link.href = qrImage;
    link.click();
  }

  return (
    <main className="flex min-h-dvh flex-col bg-white text-black">
      {showSplash && (
        <div aria-hidden="true" className={`splash-screen splash-screen--${splashStage}`}>
          <div className="flex flex-col items-center">
            <SplashMark />
            <div className="mt-6 text-center">
              <p className="text-sm font-bold tracking-[0.12em]">TulipQR</p>
              <p className="mt-2 text-[10px] font-medium uppercase tracking-[0.2em] opacity-55">
                {splashStage === "pink" ? "Scanning your connection" : "Ready to bloom"}
              </p>
            </div>
          </div>
        </div>
      )}
      <header className="shrink-0 border-b border-black/15">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between px-6 py-5 sm:px-10 lg:px-14">
          <a className="flex items-center gap-3" href="#top" aria-label="TulipQR home">
            <TulipLogo />
            <span className="text-sm font-bold tracking-[0.08em]">TulipQR</span>
          </a>
          <span className="hidden items-center gap-2.5 text-[11px] font-medium uppercase tracking-[0.16em] text-black/55 sm:flex">
            <span className="h-1.5 w-1.5 rounded-full bg-black" /> Monochrome QR Generator
          </span>
        </div>
      </header>

      <div id="top" className="mx-auto grid w-full max-w-[1440px] flex-1 lg:grid-cols-[minmax(0,1.08fr)_minmax(390px,0.72fr)]">
        <section className="flex flex-col justify-center border-black/15 px-6 py-16 sm:px-10 lg:border-r lg:px-14 lg:py-9 xl:px-20">
          <p className="mb-6 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-black/55">
            <span className="h-px w-10 bg-black/40" /> Grow your connection
          </p>
          <h1 className="max-w-2xl text-5xl font-semibold leading-[0.98] tracking-[-0.055em] sm:text-7xl lg:text-[clamp(3.4rem,5vw,4.6rem)]">
            Plant a link.<br />Let it bloom.
          </h1>
          <p className="mt-6 max-w-xl text-sm leading-6 text-black/55 xl:text-[15px] xl:leading-7">
            TulipQR turns every link into a crisp, high-contrast code with your identity at its heart. Simple to create, effortless to scan, and ready to share.
          </p>

          <div className="mt-10 max-w-2xl">
            <label className="mb-3 block text-[11px] font-bold uppercase tracking-[0.18em]" htmlFor="qr-content">
              <span className="mr-3 text-black/35">01</span> Link or text
            </label>
            <div className="flex border-b border-black focus-within:border-b-2">
              <input
                id="qr-content"
                className="min-w-0 flex-1 bg-white py-3.5 text-base outline-none placeholder:text-black/30"
                onChange={(event) => setContent(event.target.value)}
                placeholder="https://your-site.com"
                spellCheck={false}
                value={content}
              />
              <span className="flex w-10 items-center justify-end text-black/45" aria-hidden="true"><Icon name="arrow" /></span>
            </div>

            <fieldset className="mt-8">
              <legend className="mb-3 text-[11px] font-bold uppercase tracking-[0.18em]">
                <span className="mr-3 text-black/35">02</span> Shape style
              </legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {SHAPE_STYLES.map((style) => (
                  <button
                    key={style.id}
                    type="button"
                    aria-pressed={shapeStyle === style.id}
                    className={`group flex min-h-24 items-center gap-3 border p-3 text-left transition ${shapeStyle === style.id ? "border-black bg-black text-white" : "border-black/20 bg-black/[0.015] hover:border-black"}`}
                    onClick={() => setShapeStyle(style.id)}
                  >
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center border ${shapeStyle === style.id ? "border-white/35" : "border-black/20"}`}>
                      <ShapePreview style={style.id} />
                    </span>
                    <span className="min-w-0">
                      <strong className="block text-xs">{style.label}</strong>
                      <span className={`mt-1 block text-[10px] leading-4 ${shapeStyle === style.id ? "text-white/60" : "text-black/45"}`}>{style.description}</span>
                    </span>
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="mb-3 mt-8 flex items-end justify-between gap-4">
              <label className="text-[11px] font-bold uppercase tracking-[0.18em]" htmlFor="logo-upload"><span className="mr-3 text-black/35">03</span> Center logo</label>
              <span className="text-[10px] uppercase tracking-[0.12em] text-black/40">Optional · 5 MB max</span>
            </div>

            {logo ? (
              <div className="flex min-h-22 items-center gap-4 border border-black/25 bg-black/[0.02] p-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center border border-black/20 bg-white"><Icon name="image" /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{logoName}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-black/50"><Icon name="check" size={14} /> Embedded in QR code</p>
                </div>
                <button className="p-2 text-black/50 transition hover:bg-black hover:text-white" onClick={removeLogo} type="button" aria-label="Remove logo"><Icon name="close" /></button>
              </div>
            ) : (
              <button
                className={`flex min-h-24 w-full items-center justify-center gap-4 border border-dashed px-5 text-left transition ${isDragging ? "border-black bg-black text-white" : "border-black/30 bg-black/[0.015] hover:border-black hover:bg-black hover:text-white"}`}
                onClick={() => fileInput.current?.click()}
                onDragEnter={() => setIsDragging(true)}
                onDragLeave={() => setIsDragging(false)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={handleDrop}
                type="button"
              >
                <Icon name="upload" size={24} />
                <span><strong className="block text-sm">Drop your logo or browse</strong><span className="mt-1 block text-xs opacity-55">PNG, JPG, SVG, or WebP</span></span>
              </button>
            )}
            <input id="logo-upload" ref={fileInput} className="sr-only" type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" onChange={handleFileChange} />

            <div className="mb-3 mt-8 flex items-end justify-between gap-4">
              <label className="text-[11px] font-bold uppercase tracking-[0.18em]" htmlFor="qr-caption">
                <span className="mr-3 text-black/35">04</span> Caption
              </label>
              <span className="text-[10px] uppercase tracking-[0.12em] text-black/40">Optional · {caption.length}/{CAPTION_MAX_LENGTH}</span>
            </div>
            <div className="border-b border-black focus-within:border-b-2">
              <input
                id="qr-caption"
                className="w-full bg-white py-3.5 text-base outline-none placeholder:text-black/30"
                maxLength={CAPTION_MAX_LENGTH}
                onChange={(event) => setCaption(event.target.value)}
                placeholder="Add text below your QR code"
                value={caption}
              />
            </div>
            <p className="mt-2 text-[11px] leading-5 text-black/45">Added to the downloaded PNG beneath the scannable QR area.</p>
            {error && <p className="mt-3 text-sm font-medium" role="alert">{error}</p>}
          </div>
        </section>

        <section className="flex flex-col justify-center bg-[#f5f5f3] px-6 py-16 sm:px-10 lg:px-12 lg:py-7 xl:px-16">
          <div className="mx-auto w-full max-w-[440px] lg:max-w-[min(410px,calc(100dvh-370px))]">
            <div className="mb-5 flex items-end justify-between text-[11px] font-bold uppercase tracking-[0.18em]">
              <span>Live preview</span><span className="font-medium tracking-[0.12em] text-black/40">2048px PNG</span>
            </div>
            <div className={`relative border border-black/20 p-[9%] shadow-[8px_8px_0_#000] sm:shadow-[10px_10px_0_#000] ${caption.trim() ? "aspect-[64/73]" : "aspect-square"} ${background === "white" ? "bg-white" : "bg-[#d8d8d4]"}`}>
              {qrImage ? (
                // The generated data URL is also used for download, so preview and export stay identical.
                // eslint-disable-next-line @next/next/no-img-element
                <img className={`h-full w-full transition-opacity ${isGenerating ? "opacity-35" : "opacity-100"}`} src={qrImage} alt={logo ? `TulipQR code with ${logoName} centered inside` : "Generated monochrome TulipQR code"} />
              ) : (
                <div className="flex h-full items-center justify-center text-center text-sm text-black/45">Enter content to<br />create your code</div>
              )}
            </div>

            <fieldset className="mt-7 flex items-center justify-between gap-4">
              <legend className="sr-only">Export background</legend>
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-black/55">Background</span>
              <div className="flex rounded-full bg-black/[0.06] p-1">
                {(["white", "transparent"] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={background === option}
                    className={`rounded-full px-3.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] transition ${background === option ? "bg-black text-white" : "text-black/50 hover:text-black"}`}
                    onClick={() => setBackground(option)}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </fieldset>
            <p className="mt-3 text-[10px] font-medium uppercase tracking-[0.12em] text-black/35">Solid black · Error correction H</p>

            <button
              className="mt-6 flex w-full items-center justify-between bg-black px-5 py-4 text-sm font-bold uppercase tracking-[0.12em] text-white transition hover:bg-black/80 disabled:cursor-not-allowed disabled:opacity-35"
              disabled={!qrImage || isGenerating}
              onClick={downloadQr}
              type="button"
            >
              <span>Download PNG</span><Icon name="download" />
            </button>
            <p className="mt-4 text-center text-[11px] leading-5 text-black/40">Generated locally in your browser. Nothing is uploaded.</p>
          </div>
        </section>
      </div>
      <footer className="shrink-0 border-t border-black/15 bg-white">
        <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-1 px-6 py-3.5 text-center text-[10px] font-medium uppercase tracking-[0.14em] text-black/45 sm:flex-row sm:px-10 lg:px-14">
          <span>© {new Date().getFullYear()} Afwansu.</span>
          <span>Built with Next.js</span>
        </div>
      </footer>
    </main>
  );
}
