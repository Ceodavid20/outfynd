import { NextRequest } from "next/server";
import { readFile } from "node:fs/promises";
import { actor, market, errorResponse } from "../../../../lib/market";
import { DomainError } from "@outfynd/domain/server";
export const runtime = "nodejs";
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params,
      m = market(),
      u = actor(request);
    const media = m.store.get<{
      owner_id: string;
      purpose: string;
      path: string;
    }>("SELECT * FROM media WHERE id=?", id);
    if (!media) throw new DomainError("Photo not found.", 404);
    if (!m.canReadMedia(u, id)) throw new DomainError("Photo not found.", 404);
    return new Response(new Uint8Array(await readFile(media.path)), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
