"use client";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  countries,
  countryCodes,
  countryName,
  detectCountry,
  settingsForCountry,
  validCountry,
  validLocale,
  validTimeZone,
  accountingCurrency,
  regionalFormat,
  type RegionalSettings,
  type ExchangeRate,
} from "../../../packages/domain/src/international";
import { MarketContext, useMarket } from "./market-context";
import { Modal, Field } from "./ui";
import { Globe2, ArrowUpRight } from "lucide-react";

const storageKey = "outfynd-region-v1";
const currencies = [
  ...new Set(Object.values(countries).map((country) => country.currency)),
].sort();
function validSettings(value: RegionalSettings) {
  return (
    value &&
    validCountry(value.country) &&
    currencies.includes(value.currency) &&
    validTimeZone(value.timeZone) &&
    validLocale(value.locale) === value.locale
  );
}
function initialSettings() {
  if (typeof navigator === "undefined") return settingsForCountry("US");
  try {
    const preference = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (validSettings(preference)) return preference as RegionalSettings;
  } catch {
    /* Browser preferences work without storage. */
  }
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return {
    ...settingsForCountry(detectCountry(navigator.languages, zone)),
    timeZone: zone,
  };
}
async function resolveRegion(settings: RegionalSettings, automatic = false) {
  let next = settings,
    rate: ExchangeRate | null = null;
  try {
    const load = async (currency: string) => {
      const response = await fetch("/api/region?currency=" + currency, {
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error("Regional prices are unavailable.");
      return response.json();
    };
    let result = await load(next.currency);
    if (
      automatic &&
      result.detectedCountry &&
      validCountry(result.detectedCountry) &&
      result.detectedCountry !== next.country
    ) {
      next = settingsForCountry(result.detectedCountry);
      result = await load(next.currency);
    }
    if (
      result.rate?.base === accountingCurrency &&
      result.rate.quote === next.currency &&
      Number.isFinite(result.rate.rate) &&
      result.rate.rate > 0
    )
      rate = result.rate;
  } catch {
    /* Original-currency prices remain available when rates are offline. */
  }
  return { settings: next, rate };
}
export default function MarketProvider({ children }: { children: ReactNode }) {
  const generation = useRef(0);
  const [state, setState] = useState(() => ({
    settings: initialSettings(),
    rate: null as ExchangeRate | null,
  }));
  const [ready, setReady] = useState(false),
    [changing, setChanging] = useState(false),
    [open, setOpen] = useState(false);
  useEffect(() => {
    let active = true;
    const current = ++generation.current;
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const country = detectCountry(navigator.languages, timeZone);
    let settings = {
      ...settingsForCountry(country),
      timeZone: validTimeZone(timeZone)
        ? timeZone
        : countries[country].timeZone,
    };
    let stored = false;
    try {
      const preference = JSON.parse(localStorage.getItem(storageKey) || "null");
      if (validSettings(preference)) {
        settings = preference;
        stored = true;
      }
    } catch {
      /* Storage may be disabled. */
    }
    void resolveRegion(settings, !stored).then((result) => {
      if (!active || current !== generation.current) return;
      setState(result);
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);
  const changeRegion = useCallback(async (settings: RegionalSettings) => {
    if (!validSettings(settings)) return;
    const current = ++generation.current;
    setChanging(true);
    try {
      const resolved = await resolveRegion(settings);
      if (current !== generation.current) return;
      setState(resolved);
      setReady(true);
      try {
        localStorage.setItem(storageKey, JSON.stringify(resolved.settings));
      } catch {
        /* Settings still work in memory. */
      }
      setOpen(false);
    } finally {
      setChanging(false);
    }
  }, []);
  const value = useMemo(
    () => ({
      ...regionalFormat(state.settings, state.rate),
      ready,
      changing,
      changeRegion,
      openRegion: () => setOpen(true),
    }),
    [state, ready, changing, changeRegion],
  );
  return (
    <MarketContext.Provider value={value}>
      {children}
      {open && <RegionDialog onClose={() => setOpen(false)} />}
    </MarketContext.Provider>
  );
}
function RegionDialog({ onClose }: { onClose: () => void }) {
  const market = useMarket();
  const [draft, setDraft] = useState<RegionalSettings>({
    country: market.country,
    currency: market.requestedCurrency,
    locale: market.locale,
    timeZone: market.timeZone,
  });
  return (
    <Modal title="Your country & currency" onClose={onClose}>
      <p className="muted">
        Make outfynd feel local. Prices and dates adapt to your preferences;
        listings keep their original price currency. Checkout shows the
        confirmed billing currency.
      </p>
      <form
        className="region-form"
        onSubmit={(event) => {
          event.preventDefault();
          void market.changeRegion(draft);
        }}
      >
        <Field label="Country or region">
          <select
            value={draft.country}
            onChange={(event) =>
              setDraft(settingsForCountry(event.target.value))
            }
          >
            {countryCodes
              .map((code) => (
                <option value={code} key={code}>
                  {countryName(code)}
                </option>
              ))
              .sort((a, b) =>
                String(a.props.children).localeCompare(
                  String(b.props.children),
                ),
              )}
          </select>
        </Field>
        <Field label="Display currency">
          <select
            value={draft.currency}
            onChange={(event) =>
              setDraft({ ...draft, currency: event.target.value })
            }
          >
            {currencies.map((currency) => (
              <option key={currency}>{currency}</option>
            ))}
          </select>
        </Field>
        <Field label="Time zone">
          <select
            value={draft.timeZone}
            onChange={(event) =>
              setDraft({ ...draft, timeZone: event.target.value })
            }
          >
            {[
              ...new Set([
                draft.timeZone,
                ...Intl.supportedValuesOf("timeZone"),
              ]),
            ]
              .sort()
              .map((zone) => (
                <option key={zone}>{zone}</option>
              ))}
          </select>
        </Field>
        <p className="small-note">
          Regional format: {draft.locale}. Your device supplies the initial
          region; you can change it at any time. Shipping and payment
          availability depend on the seller and destination.
        </p>
        <button type="submit" className="primary" disabled={market.changing}>
          {market.changing ? "Updating preferences…" : "Save preferences"}
          <ArrowUpRight size={18} />
        </button>
      </form>
      <PriceNote />
    </Modal>
  );
}
export function CountryButton({ compact = false }: { compact?: boolean }) {
  const market = useMarket();
  return (
    <button
      type="button"
      className={"country-button " + (compact ? "compact-country" : "")}
      aria-label={
        "Country and currency: " +
        countryName(market.country) +
        ", " +
        market.requestedCurrency
      }
      onClick={market.openRegion}
    >
      <Globe2 size={18} />
      {!compact && (
        <span>
          {market.country} · {market.requestedCurrency}
        </span>
      )}
    </button>
  );
}
export function PriceNote({ total }: { total?: number }) {
  const market = useMarket();
  if (!market.ready || market.requestedCurrency === accountingCurrency)
    return null;
  return (
    <p className="region-price-note" role="note">
      {market.converted ? (
        <>
          Local prices are estimates.{" "}
          {total !== undefined ? (
            <>
              Listing-currency total: {accountingCurrency}{" "}
              {market.sourceMoney(total)}.{" "}
            </>
          ) : (
            <>Listing currency: {accountingCurrency}. </>
          )}
          Reference rates as of {market.quote?.date}
          {market.quote?.stale ? " (last available)" : ""}.{" "}
          <a href="https://frankfurter.dev" target="_blank" rel="noreferrer">
            Exchange rates: Frankfurter
          </a>
          .
        </>
      ) : (
        <>
          {market.requestedCurrency} conversion is temporarily unavailable.
          Prices are shown in their original currency, {accountingCurrency}.
        </>
      )}
    </p>
  );
}
