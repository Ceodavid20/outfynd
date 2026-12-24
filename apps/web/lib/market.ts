import { Marketplace, DomainError } from "@outfynd/domain/server";
import { NextRequest } from "next/server";
import { Store } from "../../../packages/domain/src/database";
import {
  portalCookie,
  roleAllowed,
  type Portal,
} from "../../../packages/domain/src/portals";
export const currentPortal = (): Portal =>
  process.env.OUTFYND_PORTAL === "seller" ? "seller" : "shopper";
const globalMarket = globalThis as unknown as { outfyndStore?: Store };
// Keep the connection across hot reloads, while using the current domain code.
export const market = () =>
  new Marketplace(
    globalMarket.outfyndStore ?? (globalMarket.outfyndStore = new Store()),
  );
export const actor = (request: NextRequest) => {
  const portal = currentPortal(),
    user = market().actor(
      request.cookies.get(portalCookie(portal))?.value,
      portal,
    );
  return user && roleAllowed(portal, user.role) ? user : null;
};
export function originGuard(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  const localHost = host && /^(127\.0\.0\.1|localhost):\d+$/.test(host);
  // Next's internal URL can use localhost even when the browser used 127.0.0.1.
  // Only the explicit loopback Host is accepted for the local demo.
  const expected =
    (currentPortal() === "seller"
      ? process.env.OUTFYND_SELLER_ORIGIN
      : process.env.OUTFYND_ORIGIN) ||
    (process.env.OUTFYND_MODE === "demo" && localHost
      ? "http://" + host
      : new URL(request.url).origin);
  if (origin !== expected)
    throw new DomainError("This action requires a same-origin request.", 403);
}
export function rateLimit(key: string, max = 180) {
  const m = market(),
    now = m.now();
  const row = m.store.get<{ count: number; until_at: string }>(
    "SELECT * FROM rate_limits WHERE key=?",
    key,
  );
  if (row && row.until_at > now) {
    if (row.count >= max)
      throw new DomainError("Too many requests. Try again in a minute.", 429);
    m.store.run("UPDATE rate_limits SET count=count+1 WHERE key=?", key);
  } else
    m.store.run(
      "INSERT OR REPLACE INTO rate_limits VALUES(?,?,?)",
      key,
      1,
      m.later(1 / 60),
    );
}
export function errorResponse(error: unknown) {
  if (error instanceof DomainError)
    return Response.json({ error: error.message }, { status: error.status });
  return Response.json(
    {
      error:
        error instanceof Error && error.message.startsWith("Live integrations")
          ? error.message
          : "Something went wrong. Your previous choices are safe; refresh and try again.",
    },
    { status: 500 },
  );
}
