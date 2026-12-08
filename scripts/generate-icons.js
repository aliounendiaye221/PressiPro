/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * Générateur officiel des icônes PressiPro (Concept 1 — Bleu Royal & Blanc) via sharp :
 * - PWA : icon-192.png, icon-512.png (squircle arrondi), icon-maskable-512.png (opaque RGB, zone de sécurité 76%)
 * - Apple Touch : apple-touch-icon.png (180x180 opaque RGB)
 * - SVG vectoriels : icon-192.svg, icon-512.svg
 * - Android : mipmap-* (ic_launcher, ic_launcher_round, ic_launcher_foreground)
 * - iOS App Store : AppIcon-512@2x.png (1024x1024 opaque RGB 24-bit sans canal alpha)
 */
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");

const EMBLEM_PATHS = `
  <path d="M28.2 18.8C28.2 15.8 30.1 14 32.3 14C34.8 14 36.4 15.7 36.4 17.9C36.4 20.1 34.4 21.3 32 22.7V25.5" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M19.5 34.5L11.8 39.2C10.4 40.1 11 42.2 12.7 42.2H20.8" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M44.5 34.5L52.2 39.2C53.6 40.1 53 42.2 51.3 42.2H43.2" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M23.5 28.4C26.1 26.6 29 25.8 32 25.8C35 25.8 37.9 26.6 40.5 28.4L38.7 33.4C36.7 31.9 34.4 31.2 32 31.2C29.6 31.2 27.3 31.9 25.3 33.4L23.5 28.4Z" fill="#FFFFFF"/>
  <path d="M21.4 29.8L29.6 39.2L22.6 47.6L17.8 36.8C17.2 35.4 17.6 33.7 18.7 32.6L21.4 29.8Z" fill="#FFFFFF"/>
  <path d="M42.6 29.8L34.4 39.2L41.4 47.6L46.2 36.8C46.8 35.4 46.4 33.7 45.3 32.6L42.6 29.8Z" fill="#FFFFFF"/>
  <circle cx="32" cy="44.2" r="1.9" fill="#FFFFFF"/>
  <path d="M48.5 18.5L50.1 22.4L54 24L50.1 25.6L48.5 29.5L46.9 25.6L43 24L46.9 22.4L48.5 18.5Z" fill="#FFFFFF"/>
`.trim();

const GRADIENT_DEFS = `
  <defs>
    <linearGradient id="pp-bg" x1="8" y1="58" x2="58" y2="6" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#1E3A8A"/>
      <stop offset="52%" stop-color="#2563EB"/>
      <stop offset="100%" stop-color="#3B82F6"/>
    </linearGradient>
  </defs>
`.trim();

function buildSvg({ mode = "rounded", glyphScale = 1, width, height }) {
  const attrs = width && height ? ` width="${width}" height="${height}"` : "";
  const tx = 32 * (1 - glyphScale);
  const emblem =
    glyphScale === 1
      ? EMBLEM_PATHS
      : `<g transform="translate(${tx.toFixed(3)} ${tx.toFixed(3)}) scale(${glyphScale})">\n${EMBLEM_PATHS}\n  </g>`;

  let bg = "";
  if (mode === "rounded") {
    bg = `
  <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#pp-bg)"/>
  <rect x="2.75" y="2.75" width="58.5" height="58.5" rx="15.25" stroke="white" stroke-opacity="0.16" stroke-width="1.5"/>`;
  } else if (mode === "opaque") {
    bg = `\n  <rect x="0" y="0" width="64" height="64" fill="url(#pp-bg)"/>`;
  } else if (mode === "circle") {
    bg = `\n  <circle cx="32" cy="32" r="31" fill="url(#pp-bg)"/>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg"${attrs} viewBox="0 0 64 64" fill="none" role="img" aria-label="PressiPro">
  ${GRADIENT_DEFS}${bg}
  ${emblem}
</svg>
`;
}

async function renderPng({ size, mode, glyphScale = 1, outputPath }) {
  const svg = buildSvg({ mode, glyphScale });
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });

  let pipeline = sharp(Buffer.from(svg), { density: 512 }).resize(size, size);
  if (mode === "opaque") {
    pipeline = pipeline.flatten({ background: "#2563EB" }).removeAlpha();
  }
  const buffer = await pipeline.png({ compressionLevel: 9 }).toBuffer();
  fs.writeFileSync(outputPath, buffer);
  console.log(
    `Generated [${mode}${mode === "opaque" ? " RGB24" : " RGBA"}]: ${outputPath} (${size}x${size}, ${buffer.length} bytes)`
  );
}

async function renderFaviconIco(outputPath) {
  const svg = buildSvg({ mode: "rounded", glyphScale: 1.0 });
  const pngBuffer = await sharp(Buffer.from(svg), { density: 512 })
    .resize(48, 48)
    .png({ compressionLevel: 9 })
    .toBuffer();

  // Standard 1-image PNG-in-ICO header (6 bytes ICONDIR + 16 bytes ICONDIRENTRY)
  const header = Buffer.alloc(22);
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Type: 1 = ICO
  header.writeUInt16LE(1, 4); // Image count
  header.writeUInt8(48, 6); // Width
  header.writeUInt8(48, 7); // Height
  header.writeUInt8(0, 8); // Color count
  header.writeUInt8(0, 9); // Reserved
  header.writeUInt16LE(1, 10); // Color planes
  header.writeUInt16LE(32, 12); // Bits per pixel
  header.writeUInt32LE(pngBuffer.length, 14); // Image data size
  header.writeUInt32LE(22, 18); // Offset to image data

  const icoBuffer = Buffer.concat([header, pngBuffer]);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, icoBuffer);
  console.log(`Generated [ICO 48x48]: ${outputPath} (${icoBuffer.length} bytes)`);
}

async function main() {
  const rootDir = path.join(__dirname, "..");
  const publicDir = path.join(rootDir, "public");

  // 1. Icônes vectorielles publiques + favicon.ico
  fs.writeFileSync(
    path.join(publicDir, "icon-192.svg"),
    buildSvg({ mode: "rounded", glyphScale: 1, width: 192, height: 192 })
  );
  fs.writeFileSync(
    path.join(publicDir, "icon-512.svg"),
    buildSvg({ mode: "rounded", glyphScale: 1, width: 512, height: 512 })
  );
  await renderFaviconIco(path.join(publicDir, "favicon.ico"));

  // 2. Icônes PWA (noms originaux + nouveaux noms app-icon-* pour forcer le rafraîchissement OS/PWA) + Apple Touch
  await renderPng({
    size: 192,
    mode: "rounded",
    glyphScale: 1.0,
    outputPath: path.join(publicDir, "icon-192.png"),
  });
  await renderPng({
    size: 192,
    mode: "rounded",
    glyphScale: 1.0,
    outputPath: path.join(publicDir, "app-icon-192.png"),
  });
  await renderPng({
    size: 512,
    mode: "rounded",
    glyphScale: 1.0,
    outputPath: path.join(publicDir, "icon-512.png"),
  });
  await renderPng({
    size: 512,
    mode: "rounded",
    glyphScale: 1.0,
    outputPath: path.join(publicDir, "app-icon-512.png"),
  });
  await renderPng({
    size: 512,
    mode: "opaque",
    glyphScale: 0.76,
    outputPath: path.join(publicDir, "icon-maskable-512.png"),
  });
  await renderPng({
    size: 512,
    mode: "opaque",
    glyphScale: 0.76,
    outputPath: path.join(publicDir, "app-icon-maskable-512.png"),
  });
  await renderPng({
    size: 180,
    mode: "opaque",
    glyphScale: 0.88,
    outputPath: path.join(publicDir, "apple-touch-icon.png"),
  });

  // 3. Icône iOS App Store 1024x1024 opaque RGB 24-bit sans canal alpha
  const iosAssetsDir = path.join(
    rootDir,
    "ios",
    "App",
    "App",
    "Assets.xcassets",
    "AppIcon.appiconset"
  );
  if (fs.existsSync(path.join(rootDir, "ios", "App"))) {
    await renderPng({
      size: 1024,
      mode: "opaque",
      glyphScale: 0.88,
      outputPath: path.join(iosAssetsDir, "AppIcon-512@2x.png"),
    });
  }

  // 4. Icônes Android (mipmaps legacy + foreground adaptatif)
  const androidResDir = path.join(rootDir, "android", "app", "src", "main", "res");
  if (fs.existsSync(androidResDir)) {
    const androidDensities = [
      { folder: "mipmap-mdpi", legacy: 48, foreground: 108 },
      { folder: "mipmap-hdpi", legacy: 72, foreground: 162 },
      { folder: "mipmap-xhdpi", legacy: 96, foreground: 216 },
      { folder: "mipmap-xxhdpi", legacy: 144, foreground: 324 },
      { folder: "mipmap-xxxhdpi", legacy: 192, foreground: 432 },
    ];

    for (const density of androidDensities) {
      const dir = path.join(androidResDir, density.folder);
      await renderPng({
        size: density.legacy,
        mode: "rounded",
        glyphScale: 1.0,
        outputPath: path.join(dir, "ic_launcher.png"),
      });
      await renderPng({
        size: density.legacy,
        mode: "circle",
        glyphScale: 0.84,
        outputPath: path.join(dir, "ic_launcher_round.png"),
      });
      await renderPng({
        size: density.foreground,
        mode: "foreground",
        glyphScale: 0.6,
        outputPath: path.join(dir, "ic_launcher_foreground.png"),
      });
    }
  }

  console.log("All PWA, Apple Touch, iOS, and Android icons generated in Royal Blue & White!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
