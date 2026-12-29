"use client";
import { createContext, useContext } from "react";
import { LayoutGrid } from "lucide-react";

export const AppMenuContext = createContext<{
  open: () => void;
  expanded: boolean;
} | null>(null);

export function AppMenuButton({ className = "" }: { className?: string }) {
  const menu = useContext(AppMenuContext);
  if (!menu) return null;
  return (
    <button
      type="button"
      className={"app-menu-trigger " + className}
      aria-label="Open app menu"
      aria-haspopup="dialog"
      aria-expanded={menu.expanded}
      onClick={menu.open}
    >
      <LayoutGrid size={21} aria-hidden="true" />
    </button>
  );
}
