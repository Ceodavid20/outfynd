import type { Metadata, Viewport } from "next";
import PageAccess from "../components/page-access";
import MarketProvider from "../components/market-provider";
import "./globals.css";
import "./shopper.css";
import "./regional.css";
import "./discovery.css";
import "./app-menu.css";
export const metadata: Metadata = {
  title: "outfynd — See it. Fynd it. Wear it.",
  description: "Fynd the pieces. Make the look yours.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/brand/icon.svg", apple: "/brand/icon.svg" },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#F7F7F2",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" data-portal="shopper">
      <body>
        <MarketProvider>
          <PageAccess />
          {children}
        </MarketProvider>
      </body>
    </html>
  );
}
