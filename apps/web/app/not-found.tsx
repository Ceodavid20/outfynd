import type { Metadata } from "next";
import NotFoundPage from "../components/not-found-page";

export const metadata: Metadata = {
  title: "Page not found · outfynd",
  description: "This look got away. Fynd your next favourite look on outfynd.",
};

export default function NotFound() {
  return <NotFoundPage />;
}
