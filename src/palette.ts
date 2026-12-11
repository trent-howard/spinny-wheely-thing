/**
 * Helper function to convert HSL to Hex.
 * Source: https://stackoverflow.com/questions/2353211/how-to-convert-a-string-to-a-color-in-python
 */
function hslToHex(h: number, s: number, l: number): string {
  l /= 100;
  const a = (s * Math.min(l, 1 - l)) / 100;
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    // Ensure output is a string between '00' and 'ff'
    return Math.round(255 * color)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/**
 * Helper function to calculate the relative luminance of a color.
 * Formula from WCAG 2.1: https://www.w3.org/TR/WCAG21/#dfn-relative-luminance
 */
function getLuminance(hex: string): number {
  // Remove '#' if it exists
  const cleanHex = hex.startsWith("#") ? hex.slice(1) : hex;
  // Parse R, G, B values
  const r = parseInt(cleanHex.substring(0, 2), 16);
  const g = parseInt(cleanHex.substring(2, 4), 16);
  const b = parseInt(cleanHex.substring(4, 6), 16);

  // Convert to sRGB
  const srgb = [r, g, b].map((val) => {
    const linear = val / 255;
    return linear <= 0.03928
      ? linear / 12.92
      : Math.pow((linear + 0.055) / 1.055, 2.4);
  });

  // Calculate relative luminance
  return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
}

/**
 * Calculates the contrast ratio between two colors.
 * Returns a value between 1 and 21. Higher is better.
 */
function getContrastRatio(color1: string, color2: string): number {
  const lum1 = getLuminance(color1);
  const lum2 = getLuminance(color2);

  // Ensure lum1 is the lighter color
  const lighter = Math.max(lum1, lum2);
  const darker = Math.min(lum1, lum2);

  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Adjusts a hex color towards white or black.
 * @param hex The base hex color string (e.g., "#FF0000").
 * @param amount The amount to mix towards white (positive) or black (negative). Range: -1 to 1.
 * @returns A new hex color string.
 */
function adjustColorLightness(hex: string, amount: number): string {
  let r = parseInt(hex.slice(1, 3), 16);
  let g = parseInt(hex.slice(3, 5), 16);
  let b = parseInt(hex.slice(5, 7), 16);

  const adjust = (channel: number) => {
    const adjustedChannel =
      amount > 0
        ? Math.round(channel + (255 - channel) * amount) // Mix towards white
        : Math.round(channel - channel * Math.abs(amount)); // Mix towards black
    return Math.max(0, Math.min(255, adjustedChannel)); // Clamp between 0 and 255
  };

  r = adjust(r);
  g = adjust(g);
  b = adjust(b);

  const toHex = (c: number) => c.toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Generates a scalable rainbow palette with good AA contrast.
 * @param participants The number of participants.
 * @returns An array of objects, each containing `lighter`, `darker`, and `text` colors.
 */
export interface WedgeColors {
  lighter: string;
  darker: string;
  text: string;
  /** More saturated, brighter shades used to highlight the wedge. */
  vividLighter: string;
  vividDarker: string;
  /** Colour of the halo drawn around a highlighted wedge. */
  glow: string;
}

/** Picks black or white text, whichever contrasts better with `background`. */
function pickTextColor(background: string): string {
  const blackContrast = getContrastRatio(background, "#000000");
  const whiteContrast = getContrastRatio(background, "#ffffff");
  return whiteContrast > blackContrast && whiteContrast >= 4.5
    ? "#ffffff"
    : blackContrast >= 4.5
      ? "#000000"
      : whiteContrast > blackContrast // Fallback: pick the better of the two if neither meets 4.5
        ? "#ffffff"
        : "#000000";
}

export function generateRainbowPalette(participants: number): WedgeColors[] {
  const palette: WedgeColors[] = [];
  // Ensure at least one participant to avoid division by zero
  const numParticipants = Math.max(1, participants);
  const hueStep = 360 / numParticipants;

  // Define base saturation and lightness for vibrant rainbow colors
  const baseSaturation = 80; // Percentage
  const baseLightness = 60; // Percentage

  for (let i = 0; i < numParticipants; i++) {
    const hue = i * hueStep;

    // Generate the base rainbow color for this segment
    const baseColor = hslToHex(hue, baseSaturation, baseLightness);

    // Create a lighter shade for gradient start (e.g., mixing with white)
    // We use adjustColorLightness with a positive amount to lighten.
    const lighterColor = adjustColorLightness(baseColor, 0.25); // Mix 25% towards white

    // The darker shade will be the base color itself for simplicity,
    // or could be further darkened if needed.
    const darkerColor = baseColor;

    // Black or white label text, whichever has better contrast.
    const textColor = pickTextColor(lighterColor);

    // The highlighted look: fully saturated, with a brighter hub end.
    const vividDarker = hslToHex(hue, 100, 58);
    const vividLighter = adjustColorLightness(vividDarker, 0.3);

    palette.push({
      lighter: lighterColor,
      darker: darkerColor,
      text: textColor,
      vividLighter,
      vividDarker,
      glow: hslToHex(hue, 100, 66),
    });
  }
  return palette;
}

/**
 * Gets a random color from a given palette object.
 * @param palette An array of palette objects { lighter, darker, text }.
 * @returns A random palette object from the array.
 */
export function randomFromPalette(palette: WedgeColors[]): WedgeColors {
  if (!palette || palette.length === 0) {
    // Return a default object with black text and greyish colors if palette is empty
    return {
      lighter: "#cccccc",
      darker: "#999999",
      text: "#000000",
      vividLighter: "#dddddd",
      vividDarker: "#aaaaaa",
      glow: "#ffffff",
    };
  }
  const randomIndex = Math.floor(Math.random() * palette.length);
  return palette[randomIndex];
}
