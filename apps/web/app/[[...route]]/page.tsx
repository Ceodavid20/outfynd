import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Application from "../../components/application";

type RouteProps = {
  params: Promise<{ route?: string[] }>;
};

function isShopperRoute(route?: string[]) {
  const segments = route || [];
  const singlePages = [
    "home",
    "shop",
    "explore",
    "saved",
    "bag",
    "review",
    "profile",
    "addresses",
    "orders",
    "activity",
    "find",
    "requests",
    "post",
  ];
  return (
    segments.length === 0 ||
    (segments.length === 1 && singlePages.includes(segments[0])) ||
    (segments.length === 2 &&
      ["look", "creators", "orders", "product"].includes(segments[0]))
  );
}

export async function generateMetadata({
  params,
}: RouteProps): Promise<Metadata> {
  const { route } = await params;
  if (!isShopperRoute(route)) notFound();
  return {};
}

export default async function Page({ params }: RouteProps) {
  const { route } = await params;
  if (!isShopperRoute(route)) notFound();
  return (
    <Suspense
      fallback={
        <div className="initial">
          <img src="/brand/wordmark.svg?v=2" alt="outfynd" />
        </div>
      }
    >
      <Application />
    </Suspense>
  );
}
