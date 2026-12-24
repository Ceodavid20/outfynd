import { NextRequest, NextResponse } from "next/server";
import {
  actor,
  market,
  originGuard,
  rateLimit,
  errorResponse,
  currentPortal,
} from "../../../lib/market";
import { DomainError } from "@outfynd/domain/server";
import { writeFile, readFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";
import { dataDir, json } from "../../../../../packages/domain/src/database";
import {
  executeForPortal,
  portalCookie,
} from "../../../../../packages/domain/src/portals";
export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  try {
    originGuard(request);
    const u = actor(request);
    rateLimit("command:" + (u?.id || "guest"));
    const text = await request.text();
    if (text.length > 64000)
      throw new DomainError("Request is too large.", 413);
    let command;
    try {
      command = JSON.parse(text);
    } catch {
      throw new DomainError("Check the submitted fields and try again.");
    }
    if (
      ["signIn", "recover", "signUp", "sellerSignUp", "demoLogin"].includes(
        command.action,
      )
    )
      rateLimit("auth", 60);
    const m = market(),
      result = executeForPortal(m, u, command, currentPortal());
    // Derive a separate, metadata-free image per garment region. Vendors never receive the source upload.
    if (command.action === "createRequest" && command.mediaId && result.id) {
      const r = m.request(result.id);
      const media = m.store.get<{ path: string }>(
        "SELECT path FROM media WHERE id=?",
        command.mediaId,
      )!;
      const input = await readFile(media.path),
        meta = await sharp(input).metadata();
      await mkdir(resolve(dataDir, "media"), { recursive: true });
      for (const region of r.regions) {
        const id = m.id("region"),
          path = resolve(dataDir, "media", id + ".webp");
        const width = Math.min(
            meta.width! - Math.round(region.x * meta.width!),
            Math.max(1, Math.round(region.width * meta.width!)),
          ),
          height = Math.min(
            meta.height! - Math.round(region.y * meta.height!),
            Math.max(1, Math.round(region.height * meta.height!)),
          );
        await writeFile(
          path,
          await sharp(input)
            .extract({
              left: Math.round(region.x * meta.width!),
              top: Math.round(region.y * meta.height!),
              width,
              height,
            })
            .resize({
              width: 800,
              height: 1000,
              fit: "inside",
              withoutEnlargement: true,
            })
            .webp()
            .toBuffer(),
        );
        m.store.run(
          "INSERT INTO media VALUES(?,?,?,?,?)",
          id,
          u!.id,
          "region:" + r.id,
          path,
          m.now(),
        );
        region.mediaId = id;
      }
      m.store.run("UPDATE requests SET data=? WHERE id=?", json(r), r.id);
    }
    const { session, logout, ...body } = result;
    const response = NextResponse.json(body, {
      headers: { "Cache-Control": "no-store" },
    });
    if (session)
      response.cookies.set(portalCookie(currentPortal()), session, {
        httpOnly: true,
        sameSite: "strict",
        secure: new URL(request.url).protocol === "https:",
        maxAge: 86400,
        path: "/",
      });
    if (logout) response.cookies.delete(portalCookie(currentPortal()));
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
