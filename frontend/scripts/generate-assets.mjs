// Generates static PNG assets (favicon variants + social card) from SVG sources.
// Run: npm run assets (from frontend/)
import { Resvg } from "@resvg/resvg-js";
import { writeFileSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(__dirname, "..", "public");

const COLORS = {
  cream: "#fbf8f0",
  turf: "#00b85c",
  turfDark: "#009a4c",
  electric: "#1565ff",
  electricDark: "#1148c8",
  whistle: "#ff7a00",
  ink: "#14182a",
  inkGray: "#515a6e",
  border: "#e3e0d4",
};

const FONT_FAMILY = "Helvetica, Arial, sans-serif";

/** Render an SVG string to a PNG buffer at a given pixel width. */
function renderPng(svg, width) {
  const resvg = new Resvg(svg, {
    fitTo: { mode: "width", value: width },
    font: {
      loadSystemFonts: true,
      defaultFontFamily: "Helvetica",
    },
    background: "rgba(0,0,0,0)",
  });
  return resvg.render().asPng();
}

function writePng(name, svg, width) {
  const png = renderPng(svg, width);
  const outPath = path.join(publicDir, name);
  writeFileSync(outPath, png);
  console.log(`wrote ${path.relative(process.cwd(), outPath)} (${png.length} bytes)`);
}

// --- App icons (192 / 512 / apple-touch-icon) -------------------------------
// Same chain-link mark as the favicon, filled to the edges with a cream backdrop.
function iconSvg(size) {
  const r = size * 0.23;
  const strokeW = size * 0.137;
  const cxL = size * 0.383;
  const cxR = size * 0.648;
  const cy = size * 0.5;
  return `<svg viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
    <rect width="${size}" height="${size}" fill="${COLORS.cream}"/>
    <circle cx="${cxL}" cy="${cy}" r="${r}" fill="none" stroke="${COLORS.turf}" stroke-width="${strokeW}"/>
    <circle cx="${cxR}" cy="${cy}" r="${r}" fill="none" stroke="${COLORS.electric}" stroke-width="${strokeW}"/>
  </svg>`;
}

writePng("icon-192.png", iconSvg(192), 192);
writePng("icon-512.png", iconSvg(512), 512);
// Apple wants a fully opaque square (it applies its own rounding mask).
writePng("apple-touch-icon.png", iconSvg(180), 180);

// --- Social card (og.png, 1200x630) -----------------------------------------
// Layout: wordmark top-left area, tagline below, a row of linked "player"
// avatars along the bottom as the connective motif. All flat colour, no
// gradients, generous margins so nothing clips at social-card crop ratios.
function ogSvg() {
  const W = 1200;
  const H = 630;
  const margin = 88;

  // Wordmark: "FOOTY" (turf) over "CONNECTIONS" (electric), stacked on two
  // lines so it never runs out of width regardless of font metrics.
  const wordmarkY1 = 224;
  const wordmarkY2 = 320;
  const wordmarkSize = 112;

  // Chain badge lives on its own in the top-right corner, well clear of the
  // text flow, so it can never collide with wordmark glyphs.
  const chainCx1 = W - margin - 96;
  const chainCx2 = W - margin - 40;
  const chainCy = 130;
  const chainR = 30;
  const chainStroke = 16;

  const taglineY = 400;
  const taglineSize = 32;

  // Avatar chain motif along the bottom.
  const avatarY = 528;
  const avatarR = 32;
  const avatarGap = 112;
  const avatarCount = 6;
  const totalWidth = avatarGap * (avatarCount - 1);
  const startX = (W - totalWidth) / 2;
  const avatarColors = [COLORS.turf, COLORS.electric, COLORS.whistle, COLORS.electric, COLORS.turf, COLORS.electric];

  let links = "";
  for (let i = 0; i < avatarCount - 1; i++) {
    const x1 = startX + i * avatarGap + avatarR;
    const x2 = startX + (i + 1) * avatarGap - avatarR;
    links += `<line x1="${x1}" y1="${avatarY}" x2="${x2}" y2="${avatarY}" stroke="${COLORS.border}" stroke-width="6" stroke-linecap="round"/>`;
  }

  let avatars = "";
  for (let i = 0; i < avatarCount; i++) {
    const cx = startX + i * avatarGap;
    const color = avatarColors[i % avatarColors.length];
    avatars += `
      <circle cx="${cx}" cy="${avatarY}" r="${avatarR}" fill="${COLORS.cream}" stroke="${color}" stroke-width="8"/>
      <circle cx="${cx}" cy="${avatarY - 8}" r="10" fill="${color}"/>
      <path d="M ${cx - 15} ${avatarY + 16} a 15 13 0 0 1 30 0 z" fill="${color}"/>
    `;
  }

  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
    <rect width="${W}" height="${H}" fill="${COLORS.cream}"/>

    <!-- corner accent blocks, flat colour only -->
    <rect x="0" y="0" width="18" height="${H}" fill="${COLORS.turf}"/>
    <rect x="${W - 18}" y="0" width="18" height="${H}" fill="${COLORS.electric}"/>

    <!-- wordmark -->
    <text x="${margin}" y="${wordmarkY1}" font-family="${FONT_FAMILY}" font-weight="900" font-size="${wordmarkSize}" fill="${COLORS.turf}" letter-spacing="-2">FOOTY</text>
    <circle cx="${chainCx1}" cy="${chainCy}" r="${chainR}" fill="none" stroke="${COLORS.turf}" stroke-width="${chainStroke}"/>
    <circle cx="${chainCx2}" cy="${chainCy}" r="${chainR}" fill="none" stroke="${COLORS.electric}" stroke-width="${chainStroke}"/>
    <text x="${margin}" y="${wordmarkY2}" font-family="${FONT_FAMILY}" font-weight="900" font-size="${wordmarkSize}" fill="${COLORS.electric}" letter-spacing="-2">CONNECTIONS</text>

    <!-- tagline -->
    <text x="${margin}" y="${taglineY}" font-family="${FONT_FAMILY}" font-weight="600" font-size="${taglineSize}" fill="${COLORS.inkGray}">Six degrees of football — link players through shared teammates</text>

    <!-- chain-of-avatars motif -->
    ${links}
    ${avatars}
  </svg>`;
}

writePng("og.png", ogSvg(), 1200);

console.log("done");
