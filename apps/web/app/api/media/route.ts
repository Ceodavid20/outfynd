import { NextRequest } from "next/server";
import sharp from "sharp";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { dataDir } from "../../../../../packages/domain/src/database";
import { DomainError } from "@outfynd/domain/server";
import {
  actor,
  market,
  originGuard,
  rateLimit,
  errorResponse,
} from "../../../lib/market";
export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  try {
    originGuard(request);
    const u = market().auth(actor(request));
    rateLimit("upload:" + u.id, 20);
    if (Number(request.headers.get("content-length") || 0) > 10500000)
      throw new DomainError("Photos must be under 10 MB.", 413);
    const form = await request.formData();
    const file = form.get("photo");
    if (
      !(file instanceof File) ||
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 10000000
    )
      throw new DomainError(
        "Choose a JPEG, PNG or WebP photograph under 10 MB.",
      );
    const buf = Buffer.from(await file.arrayBuffer());
    const image = sharp(buf, { limitInputPixels: 25000000 })
      .rotate()
      .resize({
        width: 1600,
        height: 2000,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 88 });
    const id = market().id("media"),
      path = resolve(dataDir, "media", id + ".webp");
    await mkdir(resolve(dataDir, "media"), { recursive: true });
    await writeFile(path, await image.toBuffer());
    market().store.run(
      "INSERT INTO media VALUES(?,?,?,?,?)",
      id,
      u.id,
      "private",
      path,
      market().now(),
    );
    return Response.json({ id, url: "/api/media/" + id });
  } catch (error) {
    return errorResponse(error);
  }
}
