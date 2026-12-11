import "./style.css";
import {
  generateRainbowPalette,
  randomFromPalette,
  type WedgeColors,
} from "./palette";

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
// Each spin picks a random speed in this range. The range must cover more than
// one full turn of travel (exactly 2 turns here), otherwise the winner becomes
// predictable from the previous one.
const MIN_SPEED = 0.28;
const MAX_SPEED = 0.4465;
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
// How many wedges before it would have stopped the wheel starts easing onto
// its final wedge centre. It carries on at the speed it already has and slows
// smoothly to a stop on the centre, with no pause or backwards roll.
const SNAP_SETTLE_WEDGES = 1;

// Highlight: the wedge under the pointer glows as the wheel turns, and once it
// stops the winner is brighter, more saturated and haloed while everything
// else dims back. Set to false for the plain wheel (no glow, no dimming, and
// the wheel fills its canvas instead of leaving room for the halo).
const HIGHLIGHT_ENABLED = true;
// How strong the glow is while spinning, as a fraction of the final glow.
const SPIN_GLOW = 0.45;
// How much the rest of the wheel darkens once it has stopped (0 to 1).
const HIGHLIGHT_DIM = 0.4;
// How far the glow reaches beyond the wedge, as a fraction of the wheel's
// size. It also sets the margin left around the wheel so the glow isn't cut off.
const GLOW_BLUR = 0.06;
// How quickly the glow fades in and out, in milliseconds.
const GLOW_FADE_MS = 200;

// Phone zoom: on a portrait phone the wheel is small while it waits, and
// zooms in on its right-hand side (the part with the pointer) when you spin,
// using the full height above the buttons. It zooms back out when you close
// the winner or tap Edit. Set to false to keep the wheel one size.
const PHONE_ZOOM_ENABLED = true;
// How long the zoom takes, in milliseconds.
const PHONE_ZOOM_MS = 700;
// Space kept around the zoomed wheel, in pixels.
const PHONE_ZOOM_PAD = 12;
// Screens counted as portrait phones.
const phoneQuery = window.matchMedia(
  "(max-width: 600px) and (orientation: portrait)",
);

const params = new URLSearchParams(window.location.search);
let items: string[] =
  params.getAll("option").length > 0
    ? params.getAll("option").slice(0, MAX_OPTIONS)
    : DEFAULT_OPTIONS;

// One { lighter, darker, text } entry per wedge; rebuilt whenever items change.
let palette = generateRainbowPalette(items.length);

// --- Canvas & button setup ---------------------------------------------------

const wheelWrap = document.querySelector<HTMLDivElement>("#wheel-wrap")!;
const stage = document.querySelector<HTMLDivElement>("#stage")!;
const btnRow = document.querySelector<HTMLDivElement>("#btn-row")!;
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
let wheelSize = 0; // CSS pixels: the whole canvas, wheel plus glow room
let wheelRadius = 0; // CSS pixels: the wheel itself
let dpr = 1;
let wheelCache: HTMLCanvasElement | null = null;
let labelLayers: LabelLayers | null = null;
let renderQueued = false;
let lastFrameTime = 0;

// Whether this is a portrait phone, and whether it's zoomed in right now.
let compact = false;
let zoomed = false;
// The stage's CSS transform for each view, worked out in resizeCanvas.
let overviewTransform = "translate(-50%, -50%)";
let zoomedTransform = "translate(-50%, -50%)";

function applyStageTransform(animate: boolean): void {
  if (!animate) stage.style.transition = "none";
  stage.style.transform =
    compact && zoomed ? zoomedTransform : overviewTransform;
  if (!animate) {
    void stage.offsetWidth; // flush so the jump isn't animated
    stage.style.transition = "";
  }
}

function setZoom(next: boolean): void {
  zoomed = next && compact;
  document.body.classList.toggle("zoomed", zoomed);
  applyStageTransform(true);
}

// What the last layout was worked out from, so a resize that changes nothing
// (they often arrive in pairs) doesn't reallocate the canvases.
let layoutKey = "";

function resizeCanvas(): void {
  // Where the buttons sit decides how tall the zoomed wheel can be. They are
  // pinned to the bottom on phones, so this moves when the browser's toolbar
  // shows or hides.
  document.body.classList.toggle(
    "compact",
    PHONE_ZOOM_ENABLED && phoneQuery.matches,
  );
  const controlsTop = btnRow.getBoundingClientRect().top;
  const key = [
    window.innerWidth,
    window.innerHeight,
    Math.round(controlsTop),
    window.devicePixelRatio,
  ].join();
  if (key === layoutKey) return;
  layoutKey = key;

  // Leave room around the wheel for the glow so it isn't clipped by the edge
  // of the canvas. With the highlight off the wheel nearly fills the canvas.
  const marginRatio = HIGHLIGHT_ENABLED ? GLOW_BLUR * 1.2 : 0;
  const marginFor = (size: number) => Math.max(8, size * marginRatio);

  // The size the wheel takes up in the page at rest. A little bigger with the
  // highlight on, to leave room for the glow.
  const restSize =
    Math.min(window.innerWidth, window.innerHeight) *
    (HIGHLIGHT_ENABLED ? 0.88 : 0.85);
  const restDiameter = restSize - 2 * marginFor(restSize);

  compact = PHONE_ZOOM_ENABLED && phoneQuery.matches;
  document.body.classList.toggle("compact", compact);
  if (!compact && zoomed) {
    zoomed = false;
    document.body.classList.remove("zoomed");
  }
  wheelWrap.style.width = `${restSize}px`;
  wheelWrap.style.height = `${restSize}px`;
  stage.style.transitionDuration = `${PHONE_ZOOM_MS}ms`;

  let size = restSize;
  if (compact) {
    // The zoomed wheel is as tall as the space above the buttons. The canvas
    // is drawn at that size and scaled down for the resting view, so the
    // zoomed view is sharp.
    const zoomedDiameter = controlsTop - 2 * PHONE_ZOOM_PAD;
    size =
      marginRatio > 0
        ? zoomedDiameter / (1 - 2 * marginRatio)
        : zoomedDiameter + 16;
  }

  dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
  wheelSize = size;
  wheelRadius = size / 2 - marginFor(size);
  canvas.width = Math.round(size * dpr);
  canvas.height = Math.round(size * dpr);
  canvas.style.width = `${size}px`;
  canvas.style.height = `${size}px`;
  stage.style.width = `${size}px`;
  stage.style.height = `${size}px`;
  wheelCache = null;
  labelLayers = null;
  syncHubButton(wheelRadius * 2);

  overviewTransform = compact
    ? `translate(-50%, -50%) scale(${restDiameter / (wheelRadius * 2)})`
    : "translate(-50%, -50%)";
  if (compact) {
    // Slide the wheel so its right edge sits at the right of the screen and it
    // is centred in the space above the buttons. The hub ends up mostly off
    // the left edge, with the pointer still in view.
    const wrap = wheelWrap.getBoundingClientRect();
    const targetX = window.innerWidth - 6 - wheelRadius;
    const targetY = PHONE_ZOOM_PAD + (controlsTop - 2 * PHONE_ZOOM_PAD) / 2;
    const dx = targetX - (wrap.left + wrap.width / 2);
    const dy = targetY - (wrap.top + wrap.height / 2);
    zoomedTransform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  }
  applyStageTransform(false);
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
// The browser toolbar showing or hiding on a phone changes the window's height
// without always changing the body's, so listen for that too.
window.addEventListener("resize", resizeCanvas);
window.visualViewport?.addEventListener("resize", resizeCanvas);

// --- Spin state --------------------------------------------------------------

let rotation = Math.random() * 2 * Math.PI;
let velocity = 0; // radians per frame
let spinning = false;
let lastWinner = "";
// Highlight level: 0 = none, SPIN_GLOW = spinning, 1 = settled on a winner.
// `highlight` eases towards `highlightTarget` over GLOW_FADE_MS.
let highlight = 0;
let highlightTarget = 0;
let highlightTime = 0;
// Set while the wheel is easing onto its final wedge centre (snap mode only).
// `distance` is how far it still has to go and `frames` how long that takes, in
// 60fps frames. `elapsed` counts frames so far.
let settle: {
  from: number;
  distance: number;
  frames: number;
  elapsed: number;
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
  velocity = MIN_SPEED + Math.random() * (MAX_SPEED - MIN_SPEED);
  lastFrameTime = performance.now();
  setHighlightTarget(SPIN_GLOW);
  setZoom(true);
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
  setZoom(false);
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
  labelLayers = null;
  highlight = 0;
  highlightTarget = 0;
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

interface WedgeStyle {
  lighter: string;
  darker: string;
  text: string;
  border: string;
  borderWidth: number;
  /** Opacity of the label alone, if it should differ from the fill's. */
  labelOpacity?: number;
  /** Warm the wedge toward white as it nears the rim, like a bulb behind it. */
  core?: boolean;
  /** Called after the fill and border, before the label is drawn. */
  beforeLabel?: () => void;
  /** Skip the label; it is drawn separately, live, so it is always crisp. */
  noLabel?: boolean;
}

// --- Labels ------------------------------------------------------------------
// Labels run from just outside the hub to just inside the rim, ending at the
// rim. A name that is too long for that gets, in order: a smaller font, two
// lines (if the wedge is wide enough), and as a last resort an ellipsis.

const LABEL_FONT = "Inter, system-ui, sans-serif";
// Where labels start and end, as a fraction of the wheel's radius.
const LABEL_INNER = 0.3;
const LABEL_OUTER = 0.94;
// The smallest a label shrinks to, as a fraction of the normal size.
const LABEL_MIN_SCALE = 0.65;

interface LabelLayout {
  lines: string[];
  fontSize: number;
}

// Splits a trailing emoji (and the space before it) off a name, so it can be
// kept when the name is shortened.
function splitEmoji(text: string): [string, string] {
  const glyph = "(?:\\p{Extended_Pictographic}|\\u200d|\\ufe0f)";
  const match = text.match(
    new RegExp(`^(.*?)(\\s*${glyph}(?:${glyph}|\\s)*)$`, "u"),
  );
  return match && match[1] ? [match[1], match[2]] : [text, ""];
}

const labelLayouts = new Map<string, LabelLayout>();

// Layouts are worked out for every name on every frame, so remember them.
function layoutLabel(
  c: CanvasRenderingContext2D,
  text: string,
  baseFont: number,
  length: number,
  thickness: number,
): LabelLayout {
  const key = `${baseFont}|${Math.round(length)}|${Math.round(thickness)}|${text}`;
  let layout = labelLayouts.get(key);
  if (!layout) {
    if (labelLayouts.size > 200) labelLayouts.clear();
    layout = computeLabelLayout(c, text, baseFont, length, thickness);
    labelLayouts.set(key, layout);
  }
  return layout;
}

function computeLabelLayout(
  c: CanvasRenderingContext2D,
  text: string,
  baseFont: number,
  length: number,
  thickness: number,
): LabelLayout {
  // Width of a string at the base font, which scales with the font size.
  c.font = `bold ${baseFont}px ${LABEL_FONT}`;
  const width = (t: string) => c.measureText(t).width;
  const fit = (w: number) => (w > 0 ? Math.min(1, length / w) : 1);

  const whole = width(text);
  if (whole <= length) return { lines: [text], fontSize: baseFont };

  // Candidate layouts: one shrunk line, or two or three lines split at spaces
  // and after hyphens so they balance best. The largest text wins, but every
  // extra line has to earn its place by being clearly bigger.
  const candidates: LabelLayout[] = [];
  if (fit(whole) >= LABEL_MIN_SCALE) {
    candidates.push({ lines: [text], fontSize: baseFont * fit(whole) });
  }

  const [name, emoji] = splitEmoji(text);
  const tokens = name.trim().match(/\S+?(?:-|(?=\s)|$)\s*/g) ?? [name];
  for (const count of [2, 3]) {
    if (tokens.length < count) break;
    let best: { lines: string[]; widest: number } | null = null;
    // Every way of cutting the tokens into `count` consecutive lines.
    const cuts = count === 2 ? tokens.map((_, i) => [i]) : [];
    if (count === 3) {
      for (let i = 1; i < tokens.length; i++) {
        for (let j = i + 1; j < tokens.length; j++) cuts.push([i, j]);
      }
    }
    for (const cut of cuts.filter((c) => c[0] > 0)) {
      const edges = [0, ...cut, tokens.length];
      const lines = edges.slice(0, -1).map((from, n) =>
        tokens
          .slice(from, edges[n + 1])
          .join("")
          .trim(),
      );
      lines[lines.length - 1] += emoji;
      const widest = Math.max(...lines.map(width));
      if (!best || widest < best.widest) best = { lines, widest };
    }
    if (!best) continue;
    const scale = fit(best.widest);
    const fontSize = baseFont * scale;
    if (
      scale >= LABEL_MIN_SCALE &&
      fontSize * (count * 1.1 + 0.2) <= thickness
    ) {
      candidates.push({ lines: best.lines, fontSize });
    }
  }

  const score = (l: LabelLayout) =>
    l.fontSize / (1 + 0.12 * (l.lines.length - 1));
  const chosen = candidates.sort((x, y) => score(y) - score(x))[0];
  if (chosen) return chosen;

  // 3. Smallest size on one line, with the name cut short.
  const fontSize = baseFont * LABEL_MIN_SCALE;
  const room = length / LABEL_MIN_SCALE;
  let keep = name.length;
  while (
    keep > 1 &&
    width(name.slice(0, keep).trimEnd() + "…" + emoji) > room
  ) {
    keep--;
  }
  return { lines: [name.slice(0, keep).trimEnd() + "…" + emoji], fontSize };
}

// Draws one wedge (fill, border and label) for item `index` starting at
// `startAngle`, around the centre of a `size` x `size` square.
function drawWedge(
  targetCtx: CanvasRenderingContext2D,
  size: number,
  radius: number,
  index: number,
  startAngle: number,
  style: WedgeStyle,
): void {
  const cx = size / 2;
  const cy = size / 2;
  const sliceAngle = (2 * Math.PI) / items.length;
  const endAngle = startAngle + sliceAngle;

  // --- Wedge fill (gradient: lighter near the hub, darker at the rim) ---
  const gradient = targetCtx.createRadialGradient(cx, cy, 0, cx, cy, radius);
  gradient.addColorStop(0, style.lighter);
  gradient.addColorStop(1, style.darker);

  targetCtx.beginPath();
  targetCtx.moveTo(cx, cy);
  targetCtx.arc(cx, cy, radius, startAngle, endAngle);
  targetCtx.closePath();

  targetCtx.save();
  targetCtx.fillStyle = gradient;
  targetCtx.fill();
  targetCtx.restore();

  if (style.core) {
    const warm = targetCtx.createRadialGradient(
      cx,
      cy,
      radius * 0.25,
      cx,
      cy,
      radius,
    );
    warm.addColorStop(0, "rgba(255, 255, 255, 0)");
    warm.addColorStop(1, "rgba(255, 255, 255, 0.4)");
    targetCtx.save();
    targetCtx.fillStyle = warm;
    targetCtx.fill();
    targetCtx.restore();
  }

  // --- Wedge border ---
  targetCtx.save();
  targetCtx.strokeStyle = style.border;
  targetCtx.lineWidth = style.borderWidth;
  targetCtx.stroke();
  targetCtx.restore();

  style.beforeLabel?.();

  if (!style.noLabel) {
    drawLabel(
      targetCtx,
      size,
      radius,
      index,
      startAngle,
      style.text,
      style.labelOpacity,
    );
  }
}

// Draws the name for item `index` along its wedge, which starts at `startAngle`.
function drawLabel(
  targetCtx: CanvasRenderingContext2D,
  size: number,
  radius: number,
  index: number,
  startAngle: number,
  color: string,
  opacity?: number,
): void {
  const cx = size / 2;
  const cy = size / 2;
  const sliceAngle = (2 * Math.PI) / items.length;
  const labelAngle = startAngle + sliceAngle / 2;

  targetCtx.save();
  if (opacity !== undefined) {
    targetCtx.globalAlpha = opacity;
  }
  targetCtx.translate(cx, cy);
  targetCtx.rotate(labelAngle);

  const baseFont = Math.max(11, Math.round(size / 28));
  const label = layoutLabel(
    targetCtx,
    items[index],
    baseFont,
    radius * (LABEL_OUTER - LABEL_INNER),
    // How much room there is across the wedge, partway along the label.
    2 * radius * 0.6 * Math.tan(Math.min(sliceAngle, Math.PI * 0.9) / 2),
  );
  targetCtx.font = `bold ${label.fontSize}px ${LABEL_FONT}`;
  targetCtx.textAlign = "right";
  targetCtx.textBaseline = "middle";
  targetCtx.fillStyle = color;
  const lineHeight = label.fontSize * 1.1;
  label.lines.forEach((line, n) => {
    const y = (n - (label.lines.length - 1) / 2) * lineHeight;
    targetCtx.fillText(line, radius * LABEL_OUTER, y);
  });

  targetCtx.restore();
}

function drawWheel(
  targetCtx: CanvasRenderingContext2D,
  size: number,
  radius: number,
  angleOffset: number,
  clearBackground = true,
  labels = true,
): void {
  const cx = size / 2;
  const cy = size / 2;

  if (clearBackground) {
    targetCtx.clearRect(0, 0, size, size);
  }
  if (radius <= 0) return;

  const sliceAngle = (2 * Math.PI) / items.length;

  for (let i = 0; i < items.length; i++) {
    drawWedge(targetCtx, size, radius, i, angleOffset + i * sliceAngle, {
      lighter: palette[i].lighter,
      darker: palette[i].darker,
      text: palette[i].text,
      border: "rgba(0,0,0,0.35)",
      borderWidth: 2,
      noLabel: !labels,
    });
  }

  // --- Outer ring ---
  targetCtx.beginPath();
  targetCtx.arc(cx, cy, radius, 0, 2 * Math.PI);
  targetCtx.strokeStyle = "rgba(255,255,255,0.2)";
  targetCtx.lineWidth = 4;
  targetCtx.stroke();
}

// The names, drawn once into transparent bitmaps at rotation 0: plain, and
// dimmed the way the rest of the wheel is once a winner is picked. Rotating a
// bitmap is much cheaper than drawing every name again each frame, which is
// slow in Firefox.
interface LabelLayers {
  plain: HTMLCanvasElement;
  dimmed: HTMLCanvasElement;
}

function makeLabelLayers(): LabelLayers {
  const layer = (dim: number) => {
    const layerCanvas = document.createElement("canvas");
    layerCanvas.width = canvas.width;
    layerCanvas.height = canvas.height;
    const layerCtx = layerCanvas.getContext("2d")!;
    layerCtx.scale(dpr, dpr);
    drawLabels(layerCtx, wheelSize, wheelRadius, 0, dim);
    return layerCanvas;
  };
  return { plain: layer(0), dimmed: layer(HIGHLIGHT_DIM) };
}

// Draws a name layer rotated to `angle`. Inside a clip if the caller set one.
function blitLabelLayer(
  targetCtx: CanvasRenderingContext2D,
  layer: HTMLCanvasElement,
  angle: number,
  alpha: number,
): void {
  targetCtx.save();
  targetCtx.setTransform(1, 0, 0, 1, 0, 0);
  targetCtx.globalAlpha = alpha;
  targetCtx.translate(layer.width / 2, layer.height / 2);
  targetCtx.rotate(angle);
  targetCtx.drawImage(layer, -layer.width / 2, -layer.height / 2);
  targetCtx.restore();
}

// Mixes a #rrggbb colour toward the colour the dimming overlay uses.
function dimColor(hex: string, amount: number): string {
  if (amount <= 0) return hex;
  const target = [17, 17, 27];
  const channel = (i: number) =>
    Math.round(
      parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) * (1 - amount) +
        target[i] * amount,
    );
  return `rgb(${channel(0)}, ${channel(1)}, ${channel(2)})`;
}

// Draws every name at the current rotation, dimmed by `dim` (0 to 1) to match
// the rest of the wheel. The wheel itself is cached as a bitmap and rotated,
// which softens anything drawn into it, so the names are drawn live on top
// instead. Then they are always crisp, and a wedge that is redrawn for the glow
// shows exactly the same text rather than a doubled one.
function drawLabels(
  targetCtx: CanvasRenderingContext2D,
  size: number,
  radius: number,
  angleOffset: number,
  dim = 0,
): void {
  if (radius <= 0) return;
  const sliceAngle = (2 * Math.PI) / items.length;
  for (let i = 0; i < items.length; i++) {
    drawLabel(
      targetCtx,
      size,
      radius,
      i,
      angleOffset + i * sliceAngle,
      dimColor(palette[i].text, dim),
    );
  }
}

// --- Winner bloom ------------------------------------------------------------
// The glow is a bloom: a wedge-shaped light blurred at three sizes and added
// together, so it fades smoothly with no edge. It is built once as a white
// sprite (per wedge count and wheel proportions) at a fixed reference size,
// then tinted with the wedge's colour and rotated into place each frame. It
// avoids shadowBlur and ctx.filter, which Safari handles differently.

const BLOOM_REF = 512;
// [blur radius in sprite pixels, strength]
const BLOOM_LEVELS: [number, number][] = [
  [2, 0.65],
  [5, 0.7],
  [12, 0.7],
  [24, 0.6],
];
// Alpha below this is dropped. Browsers store faint colours with so little
// precision that the glow's tail turns blocky and shifts hue (Safari does this
// most), so it is cut off and the rest rescaled.
const BLOOM_FLOOR = 0.05;
const bloomSprites = new Map<string, HTMLCanvasElement>();
let bloomScratch: HTMLCanvasElement | null = null;

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

// Blurs the alpha channel of a (white) canvas with three box blurs.
function blurAlpha(c: HTMLCanvasElement, r: number): void {
  const w = c.width;
  const h = c.height;
  const cctx = c.getContext("2d")!;
  const image = cctx.getImageData(0, 0, w, h);
  const a = new Float32Array(w * h);
  const b = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) a[i] = image.data[i * 4 + 3];
  const k = 2 * r + 1;
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) {
      let sum = 0;
      for (let i = -r; i <= r; i++)
        sum += a[y * w + Math.min(Math.max(i, 0), w - 1)];
      for (let x = 0; x < w; x++) {
        b[y * w + x] = sum / k;
        sum +=
          a[y * w + Math.min(x + r + 1, w - 1)] - a[y * w + Math.max(x - r, 0)];
      }
    }
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let i = -r; i <= r; i++)
        sum += b[Math.min(Math.max(i, 0), h - 1) * w + x];
      for (let y = 0; y < h; y++) {
        a[y * w + x] = sum / k;
        sum +=
          b[Math.min(y + r + 1, h - 1) * w + x] - b[Math.max(y - r, 0) * w + x];
      }
    }
  }
  for (let i = 0; i < w * h; i++) {
    image.data[i * 4] = image.data[i * 4 + 1] = image.data[i * 4 + 2] = 255;
    image.data[i * 4 + 3] = Math.round(a[i]);
  }
  cctx.putImageData(image, 0, 0);
}

// The bloom of a wedge centred on the pointer, as a white sprite. `ratio` is
// the wheel's radius as a fraction of the canvas size.
function getBloomSprite(count: number, ratio: number): HTMLCanvasElement {
  const key = `${count}|${ratio.toFixed(4)}`;
  const cached = bloomSprites.get(key);
  if (cached) return cached;

  const lit = makeCanvas(BLOOM_REF, BLOOM_REF);
  const lctx = lit.getContext("2d")!;
  const half = BLOOM_REF / 2;
  const slice = (2 * Math.PI) / count;
  lctx.fillStyle = "#fff";
  lctx.beginPath();
  lctx.moveTo(half, half);
  lctx.arc(half, half, BLOOM_REF * ratio, -slice / 2, slice / 2);
  lctx.closePath();
  lctx.fill();

  const sprite = makeCanvas(BLOOM_REF, BLOOM_REF);
  const sctx = sprite.getContext("2d")!;
  sctx.globalCompositeOperation = "lighter";
  for (const [radius, strength] of BLOOM_LEVELS) {
    const level = makeCanvas(BLOOM_REF, BLOOM_REF);
    level.getContext("2d")!.drawImage(lit, 0, 0);
    blurAlpha(level, radius);
    sctx.globalAlpha = strength;
    sctx.drawImage(level, 0, 0);
  }

  // Roll the glow off over the margin outside the wheel so it has faded to
  // nothing by the time it reaches the edge of the canvas.
  const inner = BLOOM_REF * ratio;
  const reach = (BLOOM_REF / 2 - inner) * 0.98;
  if (reach > 1) {
    const fade = sctx.createRadialGradient(
      half,
      half,
      inner,
      half,
      half,
      inner + reach,
    );
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      fade.addColorStop(t, `rgba(0, 0, 0, ${(1 - t) ** 2})`);
    }
    sctx.globalAlpha = 1;
    sctx.globalCompositeOperation = "destination-in";
    sctx.fillStyle = fade;
    sctx.fillRect(0, 0, BLOOM_REF, BLOOM_REF);
  }

  const pixels = sctx.getImageData(0, 0, BLOOM_REF, BLOOM_REF);
  for (let i = 3; i < pixels.data.length; i += 4) {
    const alpha = Math.max(0, pixels.data[i] / 255 - BLOOM_FLOOR);
    pixels.data[i] = Math.round((alpha / (1 - BLOOM_FLOOR)) * 255);
  }
  sctx.putImageData(pixels, 0, 0);

  if (bloomSprites.size >= 4) bloomSprites.clear();
  bloomSprites.set(key, sprite);
  return sprite;
}

// Adds the bloom of the wedge whose centre is `angle` away from the pointer.
function drawBloom(
  targetCtx: CanvasRenderingContext2D,
  size: number,
  radius: number,
  angle: number,
  color: string,
  alpha: number,
): void {
  const sprite = getBloomSprite(items.length, radius / size);
  bloomScratch ??= makeCanvas(BLOOM_REF, BLOOM_REF);
  const bctx = bloomScratch.getContext("2d")!;
  bctx.globalCompositeOperation = "source-over";
  bctx.clearRect(0, 0, BLOOM_REF, BLOOM_REF);
  bctx.drawImage(sprite, 0, 0);
  bctx.globalCompositeOperation = "source-in";
  bctx.fillStyle = color;
  bctx.fillRect(0, 0, BLOOM_REF, BLOOM_REF);

  targetCtx.save();
  targetCtx.translate(size / 2, size / 2);
  targetCtx.rotate(angle);
  targetCtx.globalAlpha = alpha;
  targetCtx.globalCompositeOperation = "screen";
  targetCtx.drawImage(bloomScratch, -size / 2, -size / 2, size, size);
  targetCtx.restore();
}

// Draws the highlight on top of an already drawn wheel: dims the whole wheel
// as `amount` rises past SPIN_GLOW, then redraws the wedge at the pointer in
// vivid colours with a halo. A wedge's glow fades in and out smoothly as it
// moves through the pointer, so the glow travels with the wheel instead of
// flicking between wedges. `amount` is 0 (nothing) to 1 (fully settled).
function drawHighlight(
  targetCtx: CanvasRenderingContext2D,
  size: number,
  radius: number,
  angleOffset: number,
  amount: number,
  layers: LabelLayers | null = null,
): void {
  if (radius <= 0 || items.length === 0) return;
  if (!HIGHLIGHT_ENABLED || amount <= 0) {
    if (layers) blitLabelLayer(targetCtx, layers.plain, angleOffset, 1);
    else drawLabels(targetCtx, size, radius, angleOffset);
    return;
  }

  const sliceAngle = (2 * Math.PI) / items.length;

  const dim = Math.min(Math.max((amount - SPIN_GLOW) / (1 - SPIN_GLOW), 0), 1);
  if (dim > 0) {
    targetCtx.beginPath();
    targetCtx.arc(size / 2, size / 2, radius, 0, 2 * Math.PI);
    targetCtx.fillStyle = `rgba(17, 17, 27, ${HIGHLIGHT_DIM * dim})`;
    targetCtx.fill();
  }

  // The wedges near the pointer, with how strongly each is lit.
  const lit: { index: number; fromPointer: number; strength: number }[] = [];
  for (let i = 0; i < items.length; i++) {
    // Angle from the pointer (at 0) to the middle of this wedge, in [-PI, PI).
    const centre = angleOffset + (i + 0.5) * sliceAngle;
    const fromPointer =
      ((((centre + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) -
      Math.PI;
    const weight = Math.max(0, 1 - Math.abs(fromPointer) / sliceAngle);
    if (weight === 0) continue;
    lit.push({ index: i, fromPointer, strength: Math.min(weight * amount, 1) });
  }

  // The glow goes under every name, so none of them is washed out by it.
  for (const { index, fromPointer, strength } of lit) {
    drawBloom(
      targetCtx,
      size,
      radius,
      fromPointer,
      palette[index].glow,
      strength,
    );
  }
  if (!layers) {
    drawLabels(targetCtx, size, radius, angleOffset, HIGHLIGHT_DIM * dim);
  }

  for (const { index: i, fromPointer, strength } of lit) {
    const wedge: WedgeColors = palette[i];
    targetCtx.save();
    targetCtx.globalAlpha = strength;
    drawWedge(targetCtx, size, radius, i, angleOffset + i * sliceAngle, {
      lighter: wedge.vividLighter,
      darker: wedge.vividDarker,
      // Same colour as the label underneath, drawn fully opaque, so it stays
      // crisp while the vivid fill fades in and out behind it.
      text: wedge.text,
      labelOpacity: 1,
      noLabel: layers !== null,
      border: "rgba(0, 0, 0, 0)",
      borderWidth: 0,
      core: true,
      // A touch of the bloom over the wedge itself so it glows from within.
      // Under the label so the name stays crisp.
      beforeLabel: () => {
        targetCtx.save();
        drawBloom(
          targetCtx,
          size,
          radius,
          fromPointer,
          wedge.glow,
          strength * 0.35,
        );
        targetCtx.restore();
      },
    });
    targetCtx.restore();
  }

  if (layers) {
    // The names come from the same rotated bitmaps as the wheel, so there is
    // only ever one copy of each. They fade to their dimmed look with the rest
    // of the wheel, except on a lit wedge, which keeps its plain names.
    blitLabelLayer(targetCtx, layers.plain, angleOffset, 1);
    if (dim > 0) blitLabelLayer(targetCtx, layers.dimmed, angleOffset, dim);
    for (const { index: i, strength } of lit) {
      const start = angleOffset + i * sliceAngle;
      targetCtx.save();
      targetCtx.beginPath();
      targetCtx.moveTo(size / 2, size / 2);
      targetCtx.arc(size / 2, size / 2, radius, start, start + sliceAngle);
      targetCtx.closePath();
      targetCtx.clip();
      blitLabelLayer(targetCtx, layers.plain, angleOffset, strength);
      targetCtx.restore();
    }
  }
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
  // When zoomed the wheel's centre is off-screen, so burst from the winner.
  const shownRadius = wheelRadius * (rect.width / wheelSize);
  const originX = rect.left + rect.width / 2 + (zoomed ? shownRadius * 0.6 : 0);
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

const CARD_NAME_FONT = "bold {size}px Inter, system-ui, sans-serif";

// Picks the largest font size at which the winner's name fits the card,
// wrapping onto up to two lines (three at smaller sizes) instead of squashing.
function layoutCardName(
  c: CanvasRenderingContext2D,
  name: string,
  maxWidth: number,
): { lines: string[]; fontSize: number } {
  const tokens = `🎉 ${name}`.trim().match(/\S+?(?:-|(?=\s)|$)\s*/g) ?? [name];
  let result = { lines: [`🎉 ${name}`], fontSize: 40 };
  for (let size = 104; size >= 40; size -= 4) {
    c.font = CARD_NAME_FONT.replace("{size}", String(size));
    const lines: string[] = [];
    let line = "";
    for (const token of tokens) {
      if (line && c.measureText((line + token).trimEnd()).width > maxWidth) {
        lines.push(line.trimEnd());
        line = token;
      } else {
        line += token;
      }
    }
    lines.push(line.trimEnd());
    result = { lines, fontSize: size };
    const fits = lines.every((l) => c.measureText(l).width <= maxWidth);
    if (fits && lines.length <= (size >= 72 ? 2 : 3)) break;
  }
  return result;
}

function buildShareCard(winnerName: string): HTMLCanvasElement {
  const width = 800;
  const pad = 28;
  const wheelSize = width - pad * 2;
  const textGap = 20;
  const labelHeight = 34;
  const bottomPad = 32;
  const measureCtx = document.createElement("canvas").getContext("2d")!;
  const name = layoutCardName(measureCtx, winnerName, width - pad * 2);
  const nameHeight = Math.max(
    128,
    Math.round(name.lines.length * name.fontSize * 1.15) + 10,
  );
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
  const cardRadius = wheelSize / 2 - 8;
  drawWheel(cardCtx, wheelSize, cardRadius, rotation, false, false);
  drawHighlight(cardCtx, wheelSize, cardRadius, rotation, 1);
  drawHubShape(cardCtx, wheelSize / 2, wheelSize / 2, wheelSize * 0.11);
  cardCtx.restore();

  cardCtx.textAlign = "center";
  let textY = pad + wheelSize + textGap + labelHeight * 0.7;

  cardCtx.fillStyle = "#a6adc8";
  cardCtx.font = "700 24px Inter, system-ui, sans-serif";
  cardCtx.fillText("WINNER", width / 2, textY);

  textY += labelHeight * 0.3 + name.fontSize * 0.92;
  cardCtx.fillStyle = "#cba6f7";
  cardCtx.font = CARD_NAME_FONT.replace("{size}", String(name.fontSize));
  name.lines.forEach((line, i) => {
    cardCtx.fillText(line, width / 2, textY + i * name.fontSize * 1.15);
  });

  return card;
}

winnerCloseBtn.addEventListener("click", () => {
  setZoom(false);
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
    drawWheel(cacheCtx, wheelSize, wheelRadius, 0, true, false);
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

  // The highlight changes every frame, so it's drawn live on top of the
  // cached wheel (only a wedge or two plus a dim overlay, so it's cheap).
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  labelLayers ??= makeLabelLayers();
  drawHighlight(
    ctx,
    wheelSize,
    wheelRadius,
    displayRotation(),
    highlight,
    labelLayers,
  );
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

function setHighlightTarget(target: number): void {
  if (!HIGHLIGHT_ENABLED || highlightTarget === target) return;
  highlightTarget = target;
  highlightTime = performance.now();
  requestRender();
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
  setHighlightTarget(1);
}

// How fast the final ease starts, as a multiple of its average speed. 3 is the
// gentlest stop (it ends with no braking at all) but takes longer.
const SETTLE_SHAPE = 2.5;

// Where the wheel would come to rest if left alone, from its current speed.
function restingRotation(): number {
  let r = rotation;
  let v = velocity;
  while (v > 0) {
    v = Math.max(v * FRICTION - LINEAR_DRAG, 0);
    r += v;
  }
  return r;
}

// Starts the final ease onto a wedge centre. The wheel keeps the speed it has
// now and slows to a stop on the centre nearest to where it would have
// stopped anyway, so the winner is unchanged. It is a cubic that starts at the
// current speed and ends at zero, so the speed never jumps and never reverses.
function startSettle(): void {
  const sliceAngle = (2 * Math.PI) / items.length;
  const rest = restingRotation();
  let to = (Math.round(rest / sliceAngle + 0.5) - 0.5) * sliceAngle;
  if (to - rotation < sliceAngle * 0.25) to += sliceAngle;
  const distance = to - rotation;
  settle = {
    from: rotation,
    distance,
    frames: (SETTLE_SHAPE * distance) / velocity,
    elapsed: 0,
  };
}

// Position along the settle, 0 to 1, for progress `k` (0 to 1). Starts at
// SETTLE_SHAPE times the average speed and ends at rest.
function settleCurve(k: number): number {
  return SETTLE_SHAPE * (k ** 3 - 2 * k ** 2 + k) + (-2 * k ** 3 + 3 * k ** 2);
}

function frame(now: number): void {
  renderQueued = false;

  if (spinning && settle) {
    // Snap mode: ease onto the centre of the nearest wedge. Elapsed time is
    // capped so a backgrounded tab doesn't jump the wheel when it wakes up.
    const steps = Math.min(Math.max((now - lastFrameTime) / (1000 / 60), 0), 4);
    lastFrameTime = now;
    settle.elapsed += steps;
    const k = Math.min(settle.elapsed / settle.frames, 1);
    rotation = settle.from + settle.distance * settleCurve(k);
    if (k >= 1) {
      rotation = settle.from + settle.distance;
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

    if (SNAP_ENABLED) {
      // Once the wheel has about a wedge left to travel, ease onto the centre.
      const sliceAngle = (2 * Math.PI) / items.length;
      if (
        velocity > 0 &&
        restingRotation() - rotation <= SNAP_SETTLE_WEDGES * sliceAngle
      ) {
        startSettle();
      }
    } else if (velocity === 0) {
      finishSpin();
    }
  }

  // Ease the glow towards its target.
  if (highlight !== highlightTarget) {
    const elapsed = Math.max(now - highlightTime, 0);
    highlightTime = now;
    highlight +=
      (highlightTarget - highlight) * (1 - Math.exp(-elapsed / GLOW_FADE_MS));
    if (Math.abs(highlightTarget - highlight) < 0.002)
      highlight = highlightTarget;
  }

  render();
  if (spinning || highlight !== highlightTarget) requestRender();
}

requestRender();
