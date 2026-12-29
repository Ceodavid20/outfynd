import type { Metadata, Viewport } from "next";
import PageAccess from "../../web/components/page-access";
import MarketProvider from "../../web/components/market-provider";
import "../../web/app/globals.css";
import "../../web/app/palette.css";
import "../../web/app/regional.css";
import "./studio.css";
import "../../web/app/app-menu.css";
import "../../web/app/liquid-glass.css";
export const metadata: Metadata = {
  title: "outfynd sellers — Your business, in good company.",
  description:
    "The independent outfynd website for sellers and fulfilment teams.",
  robots: { index: false, follow: false },
  icons: { icon: "/brand/icon.svg" },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#3D0A20",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-portal="seller" data-theme="brand">
      <body>
        <MarketProvider>
          <PageAccess />
          {children}
        </MarketProvider>
      </body>
    </html>
  );
}
