import { Suspense } from "react";
import { notFound } from "next/navigation";
import Application from "../../components/application";
export default async function Page({
  params,
}: {
  params: Promise<{ route?: string[] }>;
}) {
  const { route } = await params;
  if (
    route &&
    ["workspace", "seller", "vendor", "admin", "operations"].includes(route[0])
  )
    notFound();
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
