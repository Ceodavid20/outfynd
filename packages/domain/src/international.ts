import geography from "./countries.json";

// Existing catalogue prices and ledger entries retain their original unit.
export const accountingCurrency = "NGN";
export const countries = geography.countries as Record<
  string,
  { currency: string; timeZone: string }
>;
export const countryCodes = Object.keys(countries);
let canonicalZones: Record<string, string> | undefined;
export type RegionalSettings = {
  country: string;
  currency: string;
  locale: string;
  timeZone: string;
};
export type ExchangeRate = {
  base: string;
  quote: string;
  rate: number;
  date: string;
  fetchedAt: string;
  stale?: boolean;
};
export const validCountry = (code: string) => Object.hasOwn(countries, code);
export function validLocale(locale: string) {
  try {
    return Intl.getCanonicalLocales(locale)[0] || "en";
  } catch {
    return "en";
  }
}
export function validTimeZone(zone: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone }).format();
    return true;
  } catch {
    return false;
  }
}
export function countryName(country: string, locale = "en") {
  return (
    new Intl.DisplayNames([validLocale(locale)], { type: "region" }).of(
      country,
    ) || country
  );
}
export function settingsForCountry(country: string): RegionalSettings {
  const code = validCountry(country) ? country : "US";
  const language = new Intl.Locale("und-" + code).maximize().language;
  return {
    country: code,
    currency: countries[code].currency,
    locale: language + "-" + code,
    timeZone: countries[code].timeZone,
  };
}
export function detectCountry(
  languages: readonly string[],
  timeZone: string,
  edgeCountry?: string,
) {
  if (edgeCountry && validCountry(edgeCountry)) return edgeCountry;
  const zones = geography.timeZones as Record<string, string>;
  let zoneCountry = zones[timeZone];
  if (!zoneCountry && validTimeZone(timeZone)) {
    const canonical = new Intl.DateTimeFormat("en", {
      timeZone,
    }).resolvedOptions().timeZone;
    zoneCountry = zones[canonical];
    if (!zoneCountry) {
      canonicalZones ??= Object.fromEntries(
        Object.entries(zones).flatMap(([name, country]) => {
          try {
            return [
              [
                new Intl.DateTimeFormat("en", {
                  timeZone: name,
                }).resolvedOptions().timeZone,
                country,
              ],
            ];
          } catch {
            return [];
          }
        }),
      );
      zoneCountry = canonicalZones[canonical];
    }
  }
  if (zoneCountry && validCountry(zoneCountry)) return zoneCountry;
  for (const language of languages) {
    try {
      const region = new Intl.Locale(language).region;
      if (region && validCountry(region)) return region;
    } catch {
      /* Try the next browser preference. */
    }
  }
  for (const language of languages) {
    try {
      const region = new Intl.Locale(language).maximize().region;
      if (region && validCountry(region)) return region;
    } catch {
      /* Invalid browser locale. */
    }
  }
  return "US";
}
export function minorDigits(currency: string) {
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency,
  }).resolvedOptions().maximumFractionDigits!;
}
function fraction(value: number) {
  if (!Number.isFinite(value) || value <= 0)
    throw new Error("A valid exchange rate is required.");
  const [mantissa, exponentText = "0"] = value
    .toString()
    .toLowerCase()
    .split("e");
  const decimals = (mantissa.split(".")[1] || "").length;
  const exponent = Number(exponentText) - decimals;
  const integer = BigInt(mantissa.replace(".", ""));
  return exponent >= 0
    ? [integer * 10n ** BigInt(exponent), 1n]
    : [integer, 10n ** BigInt(-exponent)];
}
function rounded(numerator: bigint, denominator: bigint) {
  const negative = numerator < 0n;
  const absolute = negative ? -numerator : numerator;
  const result =
    Number((absolute + denominator / 2n) / denominator) * (negative ? -1 : 1);
  if (!Number.isSafeInteger(result))
    throw new Error("This amount is too large.");
  return result;
}
export function convertMinor(
  amount: number,
  from: string,
  to: string,
  rate: number,
  inverse = false,
) {
  if (!Number.isSafeInteger(amount))
    throw new Error("Use integer minor units.");
  const [numerator, denominator] = fraction(rate);
  const fromUnit = 10n ** BigInt(minorDigits(from)),
    toUnit = 10n ** BigInt(minorDigits(to));
  return inverse
    ? rounded(BigInt(amount) * denominator * toUnit, numerator * fromUnit)
    : rounded(BigInt(amount) * numerator * toUnit, denominator * fromUnit);
}
export function formatMoney(
  amount: number,
  currency = accountingCurrency,
  locale = "en",
  trim = false,
  currencyDisplay: "symbol" | "narrowSymbol" = "symbol",
) {
  const unit = 10 ** minorDigits(currency);
  return new Intl.NumberFormat(validLocale(locale), {
    style: "currency",
    currency,
    currencyDisplay,
    ...(trim && amount % unit === 0
      ? { minimumFractionDigits: 0, maximumFractionDigits: 0 }
      : {}),
  }).format(amount / unit);
}
export function parseMajor(value: string, currency: string) {
  const digits = minorDigits(currency);
  if (!new RegExp(`^\\d+(?:\\.\\d{0,${digits}})?$`).test(value.trim()))
    throw new Error(
      `Enter a valid ${currency} amount with at most ${digits} decimal places.`,
    );
  const [whole, decimal = ""] = value.trim().split(".");
  const result = Number(
    BigInt(whole) * 10n ** BigInt(digits) +
      BigInt(decimal.padEnd(digits, "0") || "0"),
  );
  if (!Number.isSafeInteger(result))
    throw new Error("This amount is too large.");
  return result;
}
export function localDateInput(iso: string, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}
export function localDateToISO(value: string, timeZone: string) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value))
    throw new Error("Choose a valid date and time.");
  const target = Date.parse(value + ":00Z");
  if (!Number.isFinite(target))
    throw new Error("Choose a valid date and time.");
  let guess = target;
  for (let i = 0; i < 4; i++) {
    const actual = Date.parse(
      localDateInput(new Date(guess).toISOString(), timeZone) + ":00Z",
    );
    guess += target - actual;
  }
  if (localDateInput(new Date(guess).toISOString(), timeZone) !== value)
    throw new Error(
      "That time does not exist in this time zone. Choose another time.",
    );
  if (
    [-86400000, 86400000].some((delta) => {
      const sample = guess + delta;
      const offset =
        Date.parse(
          localDateInput(new Date(sample).toISOString(), timeZone) + ":00Z",
        ) - sample;
      const alternative = target - offset;
      return (
        alternative !== guess &&
        localDateInput(new Date(alternative).toISOString(), timeZone) === value
      );
    })
  )
    throw new Error(
      "That time occurs twice because the clocks change. Choose another time.",
    );
  return new Date(guess).toISOString();
}
export function regionalFormat(
  settings: RegionalSettings,
  quote: ExchangeRate | null = null,
) {
  const rate =
    quote?.base === accountingCurrency &&
    quote.quote === settings.currency &&
    quote.rate > 0
      ? quote.rate
      : null;
  const currency =
    settings.currency === accountingCurrency || rate
      ? settings.currency
      : accountingCurrency;
  const converted = currency !== accountingCurrency;
  const toLocal = (amount: number) =>
    converted
      ? convertMinor(amount, accountingCurrency, currency, rate!)
      : amount;
  const fromLocal = (amount: number) =>
    converted
      ? convertMinor(amount, currency, accountingCurrency, rate!, true)
      : amount;
  const digits = minorDigits(currency);
  const priceInput = (amount: number) => {
    const value = (toLocal(amount) / 10 ** digits).toFixed(digits);
    return value.includes(".")
      ? value.replace(/0+$/, "").replace(/\.$/, "")
      : value;
  };
  return {
    ...settings,
    currency,
    requestedCurrency: settings.currency,
    converted,
    quote,
    priceStep: 1 / 10 ** digits,
    money: (amount: number) =>
      (converted ? "≈ " : "") +
      formatMoney(
        toLocal(amount),
        currency,
        settings.locale,
        currency === accountingCurrency,
      ),
    sourceMoney: (amount: number) =>
      formatMoney(
        amount,
        accountingCurrency,
        settings.locale,
        true,
        "narrowSymbol",
      ),
    localDate: (iso: string) =>
      new Intl.DateTimeFormat(settings.locale, {
        timeZone: settings.timeZone,
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(iso)),
    dateInput: (iso: string) => localDateInput(iso, settings.timeZone),
    parseDate: (value: string) => localDateToISO(value, settings.timeZone),
    priceInput,
    parsePrice: (value: string) => fromLocal(parseMajor(value, currency)),
  };
}
