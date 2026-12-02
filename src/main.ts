import "./style.css";
import { generateRainbowPalette, randomFromPalette } from "./palette";

// --- Configuration -----------------------------------------------------------

const MAX_OPTIONS = 30;
const DEFAULT_OPTIONS = [
  "Aiko 🦊",
  "Björn 🐻",
  "Chioma 🦁",
  "Diego 🐺",
  "Elif 🦋",
  "Femi 🦅",
  "Guadalupe 🕊️",
  "Hiroshi 🐉",
  "Ines 🦢",
  "Joon 🐯",
  "Khadija 🐆",
  "Lukas 🦌",
  "Mateo 🦉",
  "Nadia 🐬",
  "Omar 🐪",
  "Priya 🦚",
  "Qasim 🐎",
  "Rafaela 🦩",
  "Soren 🐧",
  "Tariq 🦅",
  "Yuki 🐇",
];

// Initial speed in radians per 60fps frame, and the friction factor applied
// per 60fps frame. The loop scales both by real elapsed time, so the spin
// feels identical on 60Hz, 120Hz and 144Hz displays.
const INITIAL_SPEED = 0.35;
const FRICTION = 0.987;
// Constant drag (radians per 60fps frame, squared) added on top of friction.
// Friction alone decays exponentially, so the last few seconds are a crawl of
// under a pixel per frame, which looks like stuttering. Constant drag brings
// the wheel to a clean stop instead.
const LINEAR_DRAG = 0.00002;

// Ratchet ("snap") mode: instead of gliding smoothly, the wheel eases from the
// centre of one wedge to the next and always comes to rest dead centre on a
// wedge, so the result is never ambiguous.
const SNAP_ENABLED = true;
// 0 to 1. 0 glides smoothly past every wedge, 1 is a firm ratchet that
// lingers on each centre.
const SNAP_STRENGTH = 0.5;
// Milliseconds for the wheel to ease onto its final wedge centre when it runs
// out of speed. Short nudges take proportionally less.
const SNAP_SETTLE_MS = 900;

const params = new URLSearchParams(window.location.search);
let items: string[] =
  params.getAll("option").length > 0
    ? params.getAll("option").slice(0, MAX_OPTIONS)
    : DEFAULT_OPTIONS;

// One { lighter, darker, text } entry per wedge; rebuilt whenever items change.
let palette = generateRainbowPalette(items.length);

// --- Canvas & button setup ---------------------------------------------------

const canvas = document.querySelector<HTMLCanvasElement>("#wheel")!;
const ctx = canvas.getContext("2d")!;
const hubBtn = document.querySelector<HTMLButtonElement>("#hub-btn")!;
const spinBtn = document.querySelector<HTMLButtonElement>("#spin-btn")!;
const editBtn = document.querySelector<HTMLButtonElement>("#edit-btn")!;
const winnerEl = document.querySelector<HTMLDivElement>("#winner")!;
const winnerNameEl =
  document.querySelector<HTMLParagraphElement>("#winner-name")!;
const winnerCloseBtn =
  document.querySelector<HTMLButtonElement>("#winner-close")!;
const copyBtn = document.querySelector<HTMLButtonElement>("#copy-btn")!;
const copyStatusEl =
  document.querySelector<HTMLParagraphElement>("#copy-status")!;
const editDialog = document.querySelector<HTMLDialogElement>("#edit-dialog")!;
const optionsInput =
  document.querySelector<HTMLTextAreaElement>("#options-input")!;
const editError = document.querySelector<HTMLParagraphElement>("#edit-error")!;
const saveBtn = document.querySelector<HTMLButtonElement>("#save-btn")!;
const cancelBtn = document.querySelector<HTMLButtonElement>("#cancel-btn")!;

// The wheel never changes while it spins, only its rotation does. So it is
// drawn once into an offscreen cache and each frame just blits that image,
// rotated. The cache is rebuilt only when the size or the options change.
const MAX_DPR = 2; // Crisp on retina screens without a huge canvas.
let wheelSize = 0; // CSS pixels
let dpr = 1;
let wheelCache: HTMLCanvasElement | null = null;
let renderQueued = false;
let lastFrameTime = 0;

function resizeCanvas(): void {
  const size = Math.min(window.innerWidth, window.innerHeight) * 0.85;
  dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
  wheelSize = size;
  canvas.width = Math.round(size * dpr);
  canvas.height = Math.round(size * dpr);
  canvas.style.width = `${size}px`;
  canvas.style.height = `${size}px`;
  wheelCache = null;
  syncHubButton(size);
  requestRender();
}

// The hub is a square box exactly matching its SVG circle (the flag renders
// as pure overflow outside that box), so sizing it keeps the circle itself
// centered on the wheel. Clamped so it stays legible on small wheels and
// doesn't balloon on large ones.
function syncHubButton(size: number): void {
  const hubSize = Math.min(160, Math.max(80, size * 0.22));
  hubBtn.style.width = `${hubSize}px`;
  hubBtn.style.height = `${hubSize}px`;
  hubBtn.style.fontSize = `${hubSize * 0.2}px`;
}

resizeCanvas();
new ResizeObserver(resizeCanvas).observe(document.body);

// --- Spin state --------------------------------------------------------------

let rotation = Math.random() * 2 * Math.PI;
let velocity = 0; // radians per frame
let spinning = false;
let lastWinner = "";
// Set while the wheel is easing onto its final wedge centre (snap mode only).
let settle: {
  from: number;
  to: number;
  start: number;
  duration: number;
} | null = null;

function setButtonsDisabled(disabled: boolean): void {
  hubBtn.disabled = disabled;
  spinBtn.disabled = disabled;
  editBtn.disabled = disabled;
}

function getWinner(): string {
  const sliceAngle = (2 * Math.PI) / items.length;
  // The pointer sits at angle 0 (3 o'clock). Work out which wedge occupies
  // that angle by inverting the rotation offset.
  const normalized =
    (((0 - rotation) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const index = Math.floor(normalized / sliceAngle) % items.length;
  return items[index];
}

function triggerSpin(): void {
  if (spinning) return;
  spinning = true;
  velocity = INITIAL_SPEED;
  lastFrameTime = performance.now();
  winnerEl.classList.remove("show");
  copyStatusEl.textContent = "";
  setButtonsDisabled(true);
  requestRender();
}

hubBtn.addEventListener("click", triggerSpin);
spinBtn.addEventListener("click", triggerSpin);

// --- Edit dialog -------------------------------------------------------------

function parseOptions(raw: string): string[] {
  return raw
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

// Mirrors state into the URL so it can be shared. Browsers refuse
// history.replaceState on file:// pages, so failure is non-fatal there.
function replaceQuery(p: URLSearchParams): void {
  const qs = p.toString();
  try {
    history.replaceState(null, "", qs ? `?${qs}` : location.pathname);
  } catch {
    // Running from file://: the app still works, just without URL syncing.
  }
}

function setEditParam(open: boolean): void {
  const p = new URLSearchParams(window.location.search);
  if (open) {
    p.set("edit", "true");
  } else {
    p.delete("edit");
  }
  replaceQuery(p);
}

function saveOptionsToParams(newItems: string[]): void {
  const p = new URLSearchParams(window.location.search);
  p.delete("option");
  newItems.forEach((item) => p.append("option", item));
  replaceQuery(p);
}

editBtn.addEventListener("click", () => {
  optionsInput.value = items.join("\n");
  editError.textContent = "";
  editDialog.showModal();
  setEditParam(true);
});

saveBtn.addEventListener("click", () => {
  const parsed = parseOptions(optionsInput.value);
  if (parsed.length === 0) {
    editError.textContent = "Add at least one option.";
    return;
  }
  if (parsed.length > MAX_OPTIONS) {
    editError.textContent = `Too many options — max is ${MAX_OPTIONS}.`;
    return;
  }
  items = parsed;
  palette = generateRainbowPalette(items.length);
  wheelCache = null;
  requestRender();
  saveOptionsToParams(items);
  setEditParam(false);
  editDialog.close();
});

cancelBtn.addEventListener("click", () => {
  setEditParam(false);
  editDialog.close();
});

// Open dialog on load if the param is present.
if (new URLSearchParams(window.location.search).has("edit")) {
  optionsInput.value = items.join("\n");
  editError.textContent = "";
  editDialog.showModal();
}

// --- Drawing -----------------------------------------------------------------

function drawWheel(
  targetCtx: CanvasRenderingContext2D,
  size: number,
  angleOffset: number,
  clearBackground = true,
): void {
  const cx = size / 2;
  const cy = size / 2;
  const radius = size / 2 - 8;

  if (clearBackground) {
    targetCtx.clearRect(0, 0, size, size);
  }
  if (radius <= 0) return;

  const sliceAngle = (2 * Math.PI) / items.length;

  for (let i = 0; i < items.length; i++) {
    const startAngle = angleOffset + i * sliceAngle;
    const endAngle = startAngle + sliceAngle;

    const wedge = palette[i];

    // --- Wedge fill (gradient: lighter near the hub, darker at the rim) ---
    const gradient = targetCtx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    gradient.addColorStop(0, wedge.lighter);
    gradient.addColorStop(1, wedge.darker);

    targetCtx.beginPath();
    targetCtx.moveTo(cx, cy);
    targetCtx.arc(cx, cy, radius, startAngle, endAngle);
    targetCtx.closePath();
    targetCtx.fillStyle = gradient;
    targetCtx.fill();

    // --- Wedge border ---
    targetCtx.strokeStyle = "rgba(0,0,0,0.35)";
    targetCtx.lineWidth = 2;
    targetCtx.stroke();

    // --- Label ---
    const labelAngle = startAngle + sliceAngle / 2;
    const labelRadius = radius * 0.65;
    const lx = cx + Math.cos(labelAngle) * labelRadius;
    const ly = cy + Math.sin(labelAngle) * labelRadius;

    targetCtx.save();
    targetCtx.translate(lx, ly);
    targetCtx.rotate(labelAngle);

    targetCtx.font = `bold ${Math.max(11, Math.round(size / 28))}px Inter, system-ui, sans-serif`;
    targetCtx.textAlign = "center";
    targetCtx.textBaseline = "middle";
    targetCtx.fillStyle = wedge.text;
    targetCtx.fillText(items[i], 0, 0);

    targetCtx.restore();
  }

  // --- Outer ring ---
  targetCtx.beginPath();
  targetCtx.arc(cx, cy, radius, 0, 2 * Math.PI);
  targetCtx.strokeStyle = "rgba(255,255,255,0.2)";
  targetCtx.lineWidth = 4;
  targetCtx.stroke();
}

// Draws the same merged circle+flag hub shape as the live app's SVG button
// (see index.html's #hub-btn path), minus the "SPIN" text — used for the
// static share card, where the wheel has already stopped.
function drawHubShape(
  targetCtx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
): void {
  const halfAngle = (24 * Math.PI) / 180;
  const flagLength = radius * 0.5;
  const p1x = cx + radius * Math.cos(-halfAngle);
  const p1y = cy + radius * Math.sin(-halfAngle);
  const apexX = cx + radius + flagLength;

  targetCtx.beginPath();
  targetCtx.moveTo(p1x, p1y);
  targetCtx.arc(cx, cy, radius, -halfAngle, halfAngle, true);
  targetCtx.lineTo(apexX, cy);
  targetCtx.closePath();

  targetCtx.fillStyle = "#11111b";
  targetCtx.fill();
  targetCtx.lineJoin = "round";
  targetCtx.lineWidth = radius * 0.14;
  targetCtx.strokeStyle = "#ffffff";
  targetCtx.stroke();
}

// --- Confetti ------------------------------------------------------------

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  spin: number;
  size: number;
  color: string;
}

const CONFETTI_DURATION = 1500; // ms
const CONFETTI_COUNT = 550;
const CONFETTI_GRAVITY = 0.18;

const confettiCanvas =
  document.querySelector<HTMLCanvasElement>("#confetti-canvas")!;
const confettiCtx = confettiCanvas.getContext("2d")!;
let confettiParticles: ConfettiParticle[] = [];
let confettiRafId: number | null = null;
let confettiStart = 0;
let confettiLastTime = 0;

function fireConfetti(): void {
  const rect = canvas.getBoundingClientRect();
  const originX = rect.left + rect.width / 2;
  const originY = rect.top + rect.height / 2;

  confettiCanvas.width = window.innerWidth;
  confettiCanvas.height = window.innerHeight;

  confettiParticles = Array.from({ length: CONFETTI_COUNT }, () => {
    const angle = Math.random() * 2 * Math.PI;
    const speed = 4 + Math.random() * 7;
    return {
      x: originX,
      y: originY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 4,
      rotation: Math.random() * 2 * Math.PI,
      spin: (Math.random() - 0.5) * 0.4,
      size: 6 + Math.random() * 6,
      color: randomFromPalette(palette).darker,
    };
  });

  confettiStart = performance.now();
  confettiLastTime = confettiStart;
  if (confettiRafId === null) {
    confettiRafId = requestAnimationFrame(confettiTick);
  }
}

function confettiTick(now: number): void {
  const elapsed = now - confettiStart;
  confettiCtx.setTransform(1, 0, 0, 1, 0, 0);
  confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);

  if (elapsed >= CONFETTI_DURATION) {
    confettiParticles = [];
    confettiRafId = null;
    return;
  }

  // Particle motion is tuned per 60fps frame; scale by real elapsed time so
  // it looks the same on high-refresh displays.
  const steps = Math.min(
    Math.max((now - confettiLastTime) / (1000 / 60), 0),
    4,
  );
  confettiLastTime = now;

  confettiCtx.globalAlpha = Math.max(1 - elapsed / CONFETTI_DURATION, 0);

  for (const p of confettiParticles) {
    p.vy += CONFETTI_GRAVITY * steps;
    p.x += p.vx * steps;
    p.y += p.vy * steps;
    p.rotation += p.spin * steps;

    // One setTransform per particle is much cheaper than save/restore.
    const cos = Math.cos(p.rotation);
    const sin = Math.sin(p.rotation);
    confettiCtx.setTransform(cos, sin, -sin, cos, p.x, p.y);
    confettiCtx.fillStyle = p.color;
    confettiCtx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
  }

  confettiRafId = requestAnimationFrame(confettiTick);
}

// --- Shareable winner card -------------------------------------------------

function buildShareCard(winnerName: string): HTMLCanvasElement {
  const width = 800;
  const pad = 28;
  const wheelSize = width - pad * 2;
  const textGap = 20;
  const labelHeight = 34;
  const nameHeight = 128;
  const bottomPad = 32;
  const height =
    pad + wheelSize + textGap + labelHeight + nameHeight + bottomPad;

  const card = document.createElement("canvas");
  card.width = width;
  card.height = height;
  const cardCtx = card.getContext("2d")!;

  const bg = cardCtx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "#1e1e2e");
  bg.addColorStop(1, "#11111b");
  cardCtx.fillStyle = bg;
  cardCtx.fillRect(0, 0, width, height);

  cardCtx.save();
  cardCtx.translate(pad, pad);
  drawWheel(cardCtx, wheelSize, rotation, false);
  drawHubShape(cardCtx, wheelSize / 2, wheelSize / 2, wheelSize * 0.11);
  cardCtx.restore();

  cardCtx.textAlign = "center";
  let textY = pad + wheelSize + textGap + labelHeight * 0.7;

  cardCtx.fillStyle = "#a6adc8";
  cardCtx.font = "700 24px Inter, system-ui, sans-serif";
  cardCtx.fillText("WINNER", width / 2, textY);

  textY += nameHeight * 0.75;
  cardCtx.fillStyle = "#cba6f7";
  cardCtx.font = "bold 104px Inter, system-ui, sans-serif";
  cardCtx.fillText(`🎉 ${winnerName}`, width / 2, textY, width - pad * 2);

  return card;
}

winnerCloseBtn.addEventListener("click", () => {
  winnerEl.classList.remove("show");
});

copyBtn.addEventListener("click", () => {
  const card = buildShareCard(lastWinner);

  card.toBlob(async (blob) => {
    if (!blob) return;

    try {
      if (!navigator.clipboard || typeof ClipboardItem === "undefined") {
        throw new Error("Clipboard API unavailable");
      }
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": blob }),
      ]);
      copyStatusEl.textContent = "Copied!";
    } catch {
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${lastWinner || "winner"}.png`;
      link.click();
      URL.revokeObjectURL(url);
      copyStatusEl.textContent = "Clipboard unavailable — downloaded instead.";
    }

    setTimeout(() => {
      copyStatusEl.textContent = "";
    }, 2500);
  }, "image/png");
});

// --- Animation loop ----------------------------------------------------------

function getWheelCache(): HTMLCanvasElement {
  if (!wheelCache) {
    wheelCache = document.createElement("canvas");
    wheelCache.width = canvas.width;
    wheelCache.height = canvas.height;
    const cacheCtx = wheelCache.getContext("2d")!;
    cacheCtx.scale(dpr, dpr);
    drawWheel(cacheCtx, wheelSize, 0);
  }
  return wheelCache;
}

function smootherstep(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

// Blends a straight line (t) with the ratchet curve. Both start at 0 and end
// at 1 and never go backwards, so the blend doesn't either.
function detentEase(t: number): number {
  return t + (smootherstep(t) - t) * SNAP_STRENGTH;
}

// The angle to actually draw. Normally that's just `rotation`. In snap mode
// the motion between two wedge centres is eased so the wheel lingers on each
// centre and then swings quickly to the next one, like a ratchet. It's
// continuous, so there are no jumps, and a wedge centre is always a fixed
// point: displayRotation(centre) === centre.
function displayRotation(): number {
  if (!SNAP_ENABLED) return rotation;
  const sliceAngle = (2 * Math.PI) / items.length;
  // `position` is a whole number exactly when a wedge centre is at the pointer.
  const position = rotation / sliceAngle + 0.5;
  const base = Math.floor(position);
  return (base + detentEase(position - base) - 0.5) * sliceAngle;
}

function render(): void {
  const cache = getWheelCache();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(displayRotation());
  ctx.drawImage(cache, -cache.width / 2, -cache.height / 2);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

// Draws at most once per animation frame, and only when something changed.
// While the wheel is idle nothing is scheduled, so it uses no CPU.
function requestRender(): void {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(frame);
}

function finishSpin(): void {
  spinning = false;
  setButtonsDisabled(false);

  lastWinner = getWinner();
  winnerNameEl.textContent = `🎉 ${lastWinner}`;
  winnerEl.classList.remove("show");
  void winnerEl.offsetWidth; // reflow so the pop-in animation restarts
  winnerEl.classList.add("show");
  fireConfetti();
}

// Starts and ends gently, so the final settle has no sudden push.
function easeInOut(t: number): number {
  return t * t * (3 - 2 * t);
}

function frame(now: number): void {
  renderQueued = false;

  if (spinning && settle) {
    // Snap mode: ease from where the wheel ran out of speed onto the centre
    // of the nearest wedge.
    const t =
      settle.duration > 0
        ? Math.min((now - settle.start) / settle.duration, 1)
        : 1;
    rotation = settle.from + (settle.to - settle.from) * easeInOut(t);
    if (t >= 1) {
      rotation = settle.to;
      settle = null;
      finishSpin();
    }
  } else if (spinning) {
    // Elapsed time in 60fps frames, capped so a backgrounded tab doesn't
    // jump the wheel when it wakes up.
    const steps = Math.min(Math.max((now - lastFrameTime) / (1000 / 60), 0), 4);
    lastFrameTime = now;

    velocity = Math.max(velocity * FRICTION ** steps - LINEAR_DRAG * steps, 0);
    rotation = (rotation + velocity * steps) % (2 * Math.PI);

    if (velocity === 0) {
      if (SNAP_ENABLED) {
        const sliceAngle = (2 * Math.PI) / items.length;
        const position = rotation / sliceAngle + 0.5;
        const to = (Math.round(position) - 0.5) * sliceAngle;
        // A short nudge shouldn't take as long as a half-wedge slide.
        const distance = Math.abs(to - rotation) / (sliceAngle / 2);
        settle = {
          from: rotation,
          to,
          start: now,
          duration: SNAP_SETTLE_MS * Math.max(distance, 0.3),
        };
      } else {
        finishSpin();
      }
    }
  }

  render();
  if (spinning) requestRender();
}

requestRender();
