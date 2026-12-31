import { createCanvas, loadImage } from "@napi-rs/canvas";
import type { Design } from "../../packages/shared/domain.ts";
const shades = ["#ffffff", "#303033", "#205142", "#255bcd", "#dfd2b9"];

// Side silhouettes are placement diagrams. The front and back use the V3 photographs.
export async function previews(d: Design, prints: Map<number, Buffer>) {
  const views = ["front", "back", "left", "right"];
  const images = [];
  for (const [index, view] of views.entries()) {
    const c = createCanvas(500, 500),
      ctx = c.getContext("2d");
    ctx.scale(0.5, 0.5);
    ctx.fillStyle = "#f4f4f4";
    ctx.fillRect(0, 0, 1000, 1000);
    if (index < 2) {
      const base = await loadImage(
        "apps/web/public/img/blank" + (2 * d.kind + index) + ".webp",
      );
      ctx.drawImage(base, 0, 0, 1000, 1000);
      const raw = ctx.getImageData(0, 0, 500, 500),
        px = raw.data;
      const color = shades[d.shade]
        .slice(1)
        .match(/../g)!
        .map((s) => parseInt(s, 16));
      const outside = new Uint8Array(500 * 500),
        queue = [0];
      outside[0] = 1;
      for (let n = 0; n < queue.length; n++) {
        const p = queue[n];
        for (const j of [p - 1, p + 1, p - 500, p + 500])
          if (j >= 0 && j < outside.length && !outside[j] && px[4 * j] >= 248) {
            outside[j] = 1;
            queue.push(j);
          }
      }
      for (let i = 0; i < px.length; i += 4) {
        const light = px[i] / 230;
        for (let j = 0; j < 3; j++)
          px[i + j] = outside[i / 4]
            ? 244
            : d.shade
              ? color[j] * light ** 2 + Math.max(0, light - 1) * 70
              : px[i + j];
      }
      ctx.putImageData(raw, 0, 0);
    } else {
      ctx.save();
      if (index === 3) {
        ctx.translate(1000, 0);
        ctx.scale(-1, 1);
      }
      ctx.fillStyle = shades[d.shade];
      ctx.strokeStyle = "#888";
      ctx.lineWidth = 3;
      function polygon(points: number[][]) {
        ctx.beginPath();
        for (const [x, y] of points) ctx.lineTo(x, y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      if (d.kind)
        polygon([
          [410, 205],
          [430, 78],
          [628, 70],
          [695, 210],
          [690, 318],
        ]);
      polygon([
        [420, 135],
        [583, 127],
        [692, 238],
        [702, 891],
        [311, 891],
        [290, 282],
      ]);
      polygon([
        [390, 196],
        [597, 169],
        [650, 232],
        [676, d.kind ? 856 : 525],
        [355, d.kind ? 856 : 525],
        [330, 300],
      ]);
      ctx.restore();
      ctx.fillStyle = "#444";
      ctx.font = "bold 28px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("WEARER · " + view.toUpperCase(), 500, 956);
    }
    const paint = async (
      side: number,
      x: number,
      y: number,
      w: number,
      h: number,
    ) => {
      const bytes = prints.get(side);
      if (bytes) ctx.drawImage(await loadImage(bytes), x, y, w, h);
    };
    if (index < 2) {
      const top = d.kind ? (index ? 358 : 292) : 235;
      await paint(index, 275, top, 450, (d.kind && !index ? 570 : 810) - top);
      if (index === 1 && prints.has(4)) {
        ctx.fillStyle = "#ddd";
        ctx.fillRect(18, 18, 218, 100);
        await paint(4, 27, 28, 200, 80);
      }
    } else await paint(index, 365, 290, 270, 216);
    images.push({ view, png: await c.encode("png") });
  }
  return images;
}
