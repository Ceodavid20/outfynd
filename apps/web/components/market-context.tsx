"use client";
import { createContext, useContext } from "react";
import {
  regionalFormat,
  type RegionalSettings,
} from "../../../packages/domain/src/international";
export type MarketPreferences = ReturnType<typeof regionalFormat> & {
  ready: boolean;
  changing: boolean;
  openRegion: () => void;
  changeRegion: (settings: RegionalSettings) => Promise<void>;
};
export const MarketContext = createContext<MarketPreferences | null>(null);
export function useMarket() {
  const value = useContext(MarketContext);
  if (!value) throw new Error("Regional settings are unavailable.");
  return value;
}
