import sharp from "sharp";
import { readFile, mkdir, writeFile } from "node:fs/promises";
const out = new URL("../apps/web/public/images/", import.meta.url);
await mkdir(out, { recursive: true });
const source = new URL(
  "../outfynd-codex/references/lookbook.png",
  import.meta.url,
);
const meta = await sharp(source.pathname).metadata();
const w = Math.floor(meta.width / 3),
  h = Math.floor(meta.height / 2);
const regions = [
  [
    [65, 27],
    [49, 35],
    [57, 59],
    [41, 94],
  ],
  [
    [52, 25],
    [54, 56],
    [33, 60],
    [51, 94],
  ],
  [
    [63, 29],
    [48, 32],
    [56, 57],
    [64, 93],
  ],
  [
    [64, 28],
    [50, 30],
    [55, 62],
    [42, 96],
  ],
  [
    [48, 31],
    [42, 62],
    [52, 95],
  ],
  [
    [62, 27],
    [52, 36],
    [55, 60],
    [49, 95],
    [33, 67],
  ],
];
for (let i = 0; i < 6; i++) {
  const photo = await sharp(source.pathname)
    .extract({
      left: (i % 3) * w,
      top: Math.floor(i / 3) * h,
      width: w,
      height: h,
    })
    .toBuffer();
  await sharp(photo)
    .webp({ quality: 90 })
    .toFile(new URL(`look-${i + 1}.webp`, out).pathname);
  await sharp(photo)
    .resize({ width: 240 })
    .webp({ quality: 80 })
    .toFile(new URL(`look-${i + 1}-small.webp`, out).pathname);
  for (let j = 0; j < regions[i].length; j++) {
    const [x, y] = regions[i][j],
      ch = Math.floor(h * 0.3),
      cw = Math.min(w, Math.floor(ch));
    await sharp(photo)
      .extract({
        left: Math.max(0, Math.min(w - cw, Math.floor((x / 100) * w - cw / 2))),
        top: Math.max(0, Math.min(h - ch, Math.floor((y / 100) * h - ch / 2))),
        width: cw,
        height: ch,
      })
      .resize(240, 240)
      .webp({ quality: 84 })
      .toFile(new URL(`piece-${i + 1}-${j + 1}.webp`, out).pathname);
  }
}
// The first four product photographs come from the supplied shop reference.
const html = await readFile(
  new URL("../outfynd-codex/references/outfynd.html", import.meta.url),
  "utf8",
);
const pack = html.match(/--pack:url\('data:image\/[^;]+;base64,([^']+)/)?.[1];
if (pack) {
  const buf = Buffer.from(pack, "base64");
  const m = await sharp(buf).metadata();
  // Reference pack is the supplied mobile screen artwork. Crop only the isolated garment panels.
  const boxes = [
    [1055, 355, 106, 104],
    [1055, 475, 106, 102],
    [1055, 592, 106, 106],
    [1055, 717, 106, 99],
  ];
  for (let j = 0; j < 4; j++) {
    const [x, y, bw, bh] = boxes[j],
      sx = m.width / 1536,
      sy = m.height / 1024;
    await sharp(buf)
      .extract({
        left: Math.round(x * sx),
        top: Math.round(y * sy),
        width: Math.round(bw * sx),
        height: Math.round(bh * sy),
      })
      .resize(240, 240, { fit: "contain", background: "#ecdfd3" })
      .webp({ quality: 90 })
      .toFile(new URL(`piece-1-${j + 1}.webp`, out).pathname);
  }
}
// Scalable identity: a purpose-drawn sliced o plus forward-leaning lowercase lettering.
const icon =
  '<path fill-rule="evenodd" d="M61 10C32 10 9 30 6 57S20 100 47 100s50-21 53-48c1-10-1-18-6-25L70 45c2 4 2 8 1 12-2 13-11 23-23 23S30 70 32 57s12-23 24-23c4 0 8 1 11 3L91 20C83 13 73 10 61 10Z"/>';
await writeFile(
  new URL("../brand/icon.svg", out),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 110 110"><rect width="110" height="110" rx="26" fill="#3D0A20"/><g transform="translate(5 5) scale(.9)" fill="#E1FF53">${icon}</g></svg>`,
);
await writeFile(
  new URL("../brand/wordmark.svg", out),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 414 112" aria-label="outfynd"><g fill="#E1FF53"><g transform="translate(0 25) scale(.72)">${icon}</g><text x="74" y="97" font-family="Arial, sans-serif" font-weight="900" font-size="110" letter-spacing="-7" transform="skewX(-10)">utfynd</text></g></svg>`,
);
console.log(
  "Prepared six separate photographs, garment reference crops and brand assets.",
);
