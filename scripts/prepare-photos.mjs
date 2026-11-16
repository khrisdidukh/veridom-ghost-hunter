/**
 * T11.2 — Copy the Creative-Commons source photos into public/demo/photos and
 * stamp each with the EXIF capture date the demo project expects.
 *
 *   node scripts/prepare-photos.mjs
 *
 * Reads scripts/../public/demo/photo-manifest.json (written by
 * generate-project.mjs): a list of { src, fileName, capturedAt }. For each
 * entry it loads demo-src/photos-src/<src> (repo root, outside public/ so the
 * originals are not deployed), applies the EXIF orientation, downscales so the
 * long edge is at most 1600 px (JPEG quality 82, sharp 0.33.5), sets EXIF
 * DateTimeOriginal (and DateTimeDigitized) to `capturedAt` using piexifjs 1.0.6,
 * and writes the result to public/demo/photos/<fileName>.
 *
 * sharp drops the source EXIF, so the rotation is baked into the pixels and no
 * Orientation tag is left to be applied twice.
 *
 * The manifest has 17 rows (design §7.3): each Creative-Commons source file in
 * demo-src/photos-src is used once and written as `pNN-<subject>.jpg`. Run
 * `npm run demo:project` first so the manifest exists. The EXIF dates must
 * match project.json's `capturedAt` so the demo's source-contradiction ghost
 * (and only that ghost) behaves as designed.
 *
 * NB: the browser app reads EXIF with `exifr` at import time; for the bundled
 * demo we instead trust project.json's photo metadata directly. Stamping EXIF
 * here keeps the JPEGs self-consistent for anyone who re-imports them manually.
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import piexif from "piexifjs";
import sharp from "sharp";

const MAX_EDGE = 1600;
const JPEG_QUALITY = 82;

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DEMO = resolve(__dirname, "../public/demo");
const SRC_DIR = resolve(__dirname, "../demo-src/photos-src");
const OUT_DIR = resolve(PUBLIC_DEMO, "photos");
const MANIFEST = resolve(PUBLIC_DEMO, "photo-manifest.json");

/**
 * Convert an ISO date-time ("2025-09-24T10:30:00.000Z") to the EXIF datetime
 * format "YYYY:MM:DD HH:MM:SS" (local-ish; the demo uses a fixed clock time).
 */
function toExifDateTime(iso) {
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, "0");
  return (
    `${d.getUTCFullYear()}:${p(d.getUTCMonth() + 1)}:${p(d.getUTCDate())} ` +
    `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`
  );
}

function stampExifDate(jpegBuffer, capturedAtIso) {
  // piexifjs works on "binary strings" (one byte per char).
  const binary = jpegBuffer.toString("binary");
  const dataUrl = `data:image/jpeg;base64,${jpegBuffer.toString("base64")}`;

  let exifObj;
  try {
    exifObj = piexif.load(dataUrl);
  } catch {
    // No/!invalid existing EXIF — start from an empty structure.
    exifObj = { "0th": {}, Exif: {}, GPS: {}, Interop: {}, "1st": {}, thumbnail: null };
  }

  const dt = toExifDateTime(capturedAtIso);
  exifObj.Exif[piexif.ExifIFD.DateTimeOriginal] = dt;
  exifObj.Exif[piexif.ExifIFD.DateTimeDigitized] = dt;
  exifObj["0th"][piexif.ImageIFD.DateTime] = dt;

  const exifBytes = piexif.dump(exifObj);
  const newBinary = piexif.insert(exifBytes, binary);
  return Buffer.from(newBinary, "binary");
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });

  let manifest;
  try {
    manifest = JSON.parse(await readFile(MANIFEST, "utf8"));
  } catch (err) {
    console.error(
      `Could not read ${MANIFEST}. Run "npm run demo:project" first.\n${err}`,
    );
    process.exit(1);
  }

  let stamped = 0;
  for (const { src, fileName, capturedAt } of manifest) {
    const srcPath = resolve(SRC_DIR, src);
    const outPath = resolve(OUT_DIR, fileName);
    const original = await readFile(srcPath);

    // rotate() with no argument applies the EXIF orientation to the pixels.
    const buf = await sharp(original)
      .rotate()
      .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: JPEG_QUALITY })
      .toBuffer();

    let out = buf;
    if (capturedAt) {
      try {
        out = stampExifDate(buf, capturedAt);
        stamped++;
      } catch (err) {
        console.warn(`EXIF stamp failed for ${fileName}, copying as-is: ${err}`);
      }
    }
    await writeFile(outPath, out);
  }

  console.log(
    `prepared ${manifest.length} demo photos in ${OUT_DIR} (${stamped} EXIF-stamped)`,
  );

  // Files of an older demo (the 30-photo version) are not removed here. Report
  // them; tests/demo/project-json-matches.test.ts fails while they exist.
  const expected = new Set(manifest.map((m) => m.fileName));
  const stale = (await readdir(OUT_DIR)).filter((f) => !f.startsWith(".") && !expected.has(f));
  if (stale.length > 0) {
    console.warn(
      `${stale.length} file(s) in ${OUT_DIR} are not in the manifest. Remove them (git rm):\n  ` +
        stale.join("\n  "),
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
