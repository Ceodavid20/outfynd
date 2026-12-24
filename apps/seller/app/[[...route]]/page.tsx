import { Suspense } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect, notFound } from "next/navigation";
import SellerApplication from "../../components/seller-application";
import { market } from "../../../web/lib/market";
import {
  portalCookie,
  roleAllowed,
} from "../../../../packages/domain/src/portals";

type RouteProps = {
  params: Promise<{ route?: string[] }>;
};

function isSellerRoute(route?: string[]) {
  return (
    [
      "",
      "login",
      "overview",
      "inventory",
      "requests",
      "offers",
      "fulfilment",
      "returns",
      "payouts",
      "application",
      "account",
      "workspace",
      "activity",
      "services",
    ].includes(route?.[0] || "") &&
    (!route || route.length <= 1)
  );
}

export async function generateMetadata({
  params,
}: RouteProps): Promise<Metadata> {
  const { route } = await params;
  if (!isSellerRoute(route)) notFound();
  return {};
}

export default async function Page({ params }: RouteProps) {
  const { route } = await params,
    path = route?.[0] || "";
  if (!isSellerRoute(route)) notFound();
  const jar = await cookies(),
    user = market().actor(jar.get(portalCookie("seller"))?.value, "seller");
  const signedIn = !!user && roleAllowed("seller", user.role);
  if (!signedIn && path !== "login") redirect("/login");
  if (signedIn && path === "login") redirect("/");
  return (
    <Suspense
      fallback={
        <div className="initial">
          <span className="loader" aria-label="Loading seller studio" />
        </div>
      }
    >
      <SellerApplication />
    </Suspense>
  );
}
