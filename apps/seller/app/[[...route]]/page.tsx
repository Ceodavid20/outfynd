import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect, notFound } from "next/navigation";
import SellerApplication from "../../components/seller-application";
import { market } from "../../../web/lib/market";
import {
  portalCookie,
  roleAllowed,
} from "../../../../packages/domain/src/portals";
export default async function Page({
  params,
}: {
  params: Promise<{ route?: string[] }>;
}) {
  const { route } = await params,
    path = route?.[0] || "";
  if (
    ![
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
    ].includes(path) ||
    (route && route.length > 1)
  )
    notFound();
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
