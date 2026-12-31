import { createCanvas, loadImage, GlobalFonts } from "@napi-rs/canvas";
import { readFile } from "node:fs/promises";
import { imageSize } from "image-size";
import type { Design } from "../../packages/shared/domain.ts";
for (const [alias, file] of [
  ["Brand", "Montserrat_700Bold"],
  ["Poster", "BebasNeue_400Regular"],
]) {
  if (
    !GlobalFonts.registerFromPath(
      "apps/web/public/fonts/" + file + ".woff",
      alias,
    )
  )
    throw Error("Missing print font");
}
const fonts = {
  Bold: "bold 120px Brand",
  Condensed: "120px Poster",
  Serif: "bold 120px Georgia,serif",
  Mono: "bold 120px monospace",
};
export function validateRaster(bytes: Buffer, src: string) {
  if (bytes.length > 12 * 1024 * 1024) throw Error("Raster too large");
  const meta = imageSize(bytes);
  const mime = meta.type === "jpg" ? "jpeg" : meta.type;
  if (
    !mime ||
    !["png", "jpeg", "webp"].includes(mime) ||
    (!src.startsWith("img/") && !src.startsWith("data:image/" + mime + ";")) ||
    !meta.width ||
    !meta.height ||
    meta.width > 12000 ||
    meta.height > 12000 ||
    meta.width * meta.height > 12000000
  )
    throw Error("Invalid raster");
  return { width: meta.width, height: meta.height, mime: "image/" + mime };
}
export async function inspectUpload(src: string) {
  try {
    const bytes = Buffer.from(src.split(",")[1], "base64");
    const meta = validateRaster(bytes, src);
    const decoded = await loadImage(bytes);
    if (!decoded.width || !decoded.height) throw Error();
    return { bytes, meta };
  } catch {
    throw Object.assign(Error(), { status: 422 });
  }
}
export async function validateLayers(d: Design, draft = false) {
  let remaining = 48000000;
  for (const layer of d.layers.flat()) {
    if (!("src" in layer)) continue;
    for (const src of [layer.src, layer.original]) {
      if (!src || src.startsWith("img/")) continue;
      try {
        const meta = validateRaster(
          Buffer.from(src.split(",")[1], "base64"),
          src,
        );
        remaining -= meta.width * meta.height;
        if (remaining < 0) throw Error();
        if (draft || src === layer.original) await inspectUpload(src);
      } catch {
        throw Object.assign(Error(), { status: 422 });
      }
    }
  }
}
export async function render(d: Design, side: number) {
  // V3 board calibration: 450 units across = 30 cm. Origin at top left of print area.
  const top =
    side === 4 ? 360 : side >= 2 ? 310 : d.kind ? (side ? 358 : 292) : 235;
  const height =
    side === 4 ? 180 : side >= 2 ? 360 : (d.kind && !side ? 570 : 810) - top;
  const widthCm = side === 4 ? 8 : side >= 2 ? 10 : 30;
  const units = 450 / widthCm;
  const canvas = createCanvas(3600, height * 8),
    c = canvas.getContext("2d");
  c.scale(8, 8);
  c.translate(-275, -top);
  const placements = [];
  let dpi = Math.floor((3600 * 2.54) / widthCm);
  for (const a of d.layers[side]) {
    c.save();
    let img, ratio;
    if ("src" in a) {
      const bytes = a.src.startsWith("img/")
        ? await readFile("apps/web/public/" + a.src)
        : Buffer.from(a.src.split(",")[1], "base64");
      validateRaster(bytes, a.src);
      if (a.original)
        validateRaster(
          Buffer.from(a.original.split(",")[1], "base64"),
          a.original,
        );
      img = await loadImage(bytes);
      ratio = img.height / img.width;
    } else {
      c.font = fonts[a.face];
      ratio = 120 / Math.max(30, c.measureText(a.text).width);
    }
    const rad = (a.angle * Math.PI) / 180,
      cos = Math.abs(Math.cos(rad)),
      sin = Math.abs(Math.sin(rad));
    const w = Math.min(
        a.scale * 10,
        450 / (cos + ratio * sin),
        height / (sin + ratio * cos),
      ),
      h = w * ratio;
    const dx = (w * cos + h * sin) / 2,
      dy = (w * sin + h * cos) / 2;
    const x = Math.max(275 + dx, Math.min(725 - dx, a.x)),
      y = Math.max(top + dy, Math.min(top + height - dy, a.y));
    if (img) dpi = Math.min(dpi, Math.floor((img.width * 2.54 * units) / w));
    const cm = (u: number) => Number((u / units).toFixed(2));
    placements.push({
      centerX: cm(x - 275),
      centerY: cm(y - top),
      width: cm(w),
      height: cm(h),
      rotation: a.angle,
    });
    c.translate(x, y);
    c.rotate(rad);
    if (img) c.drawImage(img, -w / 2, -h / 2, w, h);
    else if ("text" in a) {
      c.fillStyle = a.ink;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.scale(h / 120, h / 120);
      c.fillText(a.text, 0, 4);
    }
    c.restore();
  }
  return {
    png: await canvas.encode("png"),
    spec: {
      widthCm,
      heightCm: Number((height / units).toFixed(2)),
      dpi,
      lowResolution: dpi < 300,
      placements,
    },
  };
}
