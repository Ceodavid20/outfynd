import type { ImageRect, Region } from "../../domain/src/index";
export type Detection = {
  score: number;
  label: string;
  box: { xmin: number; ymin: number; xmax: number; ymax: number };
};
export const garmentPrompts: Record<string, Region["category"]> = {
  jacket: "Jackets",
  "t-shirt": "Tops",
  shirt: "Tops",
  "tank top": "Tops",
  jeans: "Jeans",
  trousers: "Trousers",
  skirt: "Skirts",
  shoe: "Shoes",
  sneakers: "Shoes",
  "high heel shoe": "Shoes",
  handbag: "Bags",
};
export type DetectedGarment = ImageRect & {
  category: Region["category"];
  label: string;
  score: number;
};
export function referenceRegion(
  detections: DetectedGarment[],
  category: string,
  point: { x: number; y: number },
): ImageRect | undefined {
  const sameCategory = (value: string) =>
    value === category ||
    (["Jeans", "Trousers"].includes(value) &&
      ["Jeans", "Trousers"].includes(category));
  const selected = detections
    .filter((d) => sameCategory(d.category))
    .map((region) => {
      const dx = Math.max(
          region.x - point.x,
          0,
          point.x - region.x - region.width,
        ),
        dy = Math.max(
          region.y - point.y,
          0,
          point.y - region.y - region.height,
        );
      return {
        region,
        distance: Math.hypot(dx, dy),
        centre: Math.hypot(
          region.x + region.width / 2 - point.x,
          region.y + region.height / 2 - point.y,
        ),
      };
    })
    .filter((item) => item.distance < 0.22)
    .sort((a, b) => a.distance - b.distance || a.centre - b.centre)[0]?.region;
  return (
    selected && {
      x: selected.x,
      y: selected.y,
      width: selected.width,
      height: selected.height,
    }
  );
}
const clamp = (v: number) => Math.min(1, Math.max(0, v));
export function overlap(a: ImageRect, b: ImageRect) {
  const intersection =
    Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
    Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  return (
    intersection / (a.width * a.height + b.width * b.height - intersection)
  );
}
export function usableDetections(
  detections: Detection[],
  width: number,
  height: number,
): DetectedGarment[] {
  if (width <= 0 || height <= 0) throw new Error("Invalid photo dimensions");
  const candidates = detections
    .flatMap((d) => {
      const category = garmentPrompts[d.label];
      if (
        !category ||
        !Number.isFinite(d.score) ||
        d.score < 0.04 ||
        !Object.values(d.box).every(Number.isFinite)
      )
        return [];
      const x = clamp(d.box.xmin / width),
        y = clamp(d.box.ymin / height),
        right = clamp(d.box.xmax / width),
        bottom = clamp(d.box.ymax / height),
        w = right - x,
        h = bottom - y;
      if (w < 0.035 || h < 0.025 || w * h < 0.003 || w * h > 0.9) return [];
      return [
        { x, y, width: w, height: h, category, label: d.label, score: d.score },
      ];
    })
    .sort((a, b) => b.score - a.score);
  const selected: DetectedGarment[] = [];
  for (const candidate of candidates) {
    const duplicate = selected.some(
      (other) =>
        ((other.category === candidate.category ||
          (["Jeans", "Trousers"].includes(candidate.category) &&
            ["Jeans", "Trousers"].includes(other.category))) &&
          overlap(other, candidate) > 0.5) ||
        (["Jackets", "Tops"].includes(other.category) &&
          ["Jackets", "Tops"].includes(candidate.category) &&
          overlap(other, candidate) > 0.85),
    );
    if (!duplicate) selected.push(candidate);
    if (selected.length >= 8) break;
  }
  const shoes = selected.filter((item) => item.category === "Shoes");
  if (shoes.length > 1) {
    const top = Math.min(...shoes.map((s) => s.y)),
      bottom = Math.max(...shoes.map((s) => s.y + s.height));
    if (bottom - top < 0.25) {
      const x = Math.min(...shoes.map((s) => s.x)),
        right = Math.max(...shoes.map((s) => s.x + s.width));
      for (const shoe of shoes) selected.splice(selected.indexOf(shoe), 1);
      selected.push({
        ...shoes[0],
        x,
        y: top,
        width: right - x,
        height: bottom - top,
        label: "shoes",
      });
    }
  }
  return selected.sort((a, b) => a.y - b.y);
}
