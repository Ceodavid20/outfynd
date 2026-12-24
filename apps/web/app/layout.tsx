import type { Metadata, Viewport } from "next";
import PageAccess from "../components/page-access";
import "./globals.css";
import "./shopper.css";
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
  themeColor: "#3D0A20",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en-NG">
      <body>
        <PageAccess />
        {children}
      </body>
    </html>
  );
}
