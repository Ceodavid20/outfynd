import type { Metadata } from "next";
import NotFoundPage from "../../web/components/not-found-page";

export const metadata: Metadata = {
  title: "Page not found · outfynd sellers",
  description: "Fynd your way back to your outfynd seller workspace.",
};

export default function NotFound() {
  return <NotFoundPage seller />;
}
