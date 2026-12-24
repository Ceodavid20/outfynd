"use client";
import { createContext, useContext } from "react";
import type { Bootstrap, Command, CommandResult } from "@outfynd/domain";
import { useMarket } from "./market-context";
export type AppContextValue = {
  data: Bootstrap;
  send: (command: Command) => Promise<CommandResult | undefined>;
  go: (path: string) => void;
  back: () => void;
  notify: (text: string) => void;
  upload: (file: File) => Promise<{ id: string; url: string } | undefined>;
  busy: boolean;
  signIn: () => void;
  refresh: () => Promise<void>;
};
export const AppContext = createContext<AppContextValue | null>(null);
export function useApp() {
  const context = useContext(AppContext);
  const market = useMarket();
  if (!context) throw new Error("Missing app context");
  return { ...context, ...market };
}
