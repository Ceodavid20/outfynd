"use client";
import { useEffect, useRef, useState, type InputHTMLAttributes } from "react";
import {
  countryCodes,
  countryName,
  localDateInput,
  accountingCurrency,
} from "../../../packages/domain/src/international";
import { useMarket } from "./market-context";
import { Field } from "./ui";

// The visible amount is local; the submitted value stays an integer source amount.
export function MoneyInput({
  name,
  defaultMinor,
  valueMinor,
  onValueChange,
  ...props
}: Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "defaultValue" | "value" | "onChange" | "type" | "step"
> & {
  defaultMinor?: number;
  valueMinor?: number;
  onValueChange?: (value: number | undefined) => void;
}) {
  const market = useMarket();
  const initial = valueMinor ?? defaultMinor;
  const canonical = useRef<number | undefined>(initial);
  const external = useRef(valueMinor);
  const [raw, setRaw] = useState(
    initial === undefined ? "" : market.priceInput(initial),
  );
  const [submitted, setSubmitted] = useState(initial);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setRaw(
      canonical.current === undefined
        ? ""
        : market.priceInput(canonical.current),
    );
    input.current?.setCustomValidity("");
  }, [market]); // Canonical amounts survive regional changes.
  useEffect(() => {
    if (onValueChange && valueMinor !== external.current) {
      external.current = valueMinor;
      if (valueMinor === canonical.current) return;
      canonical.current = valueMinor;
      setSubmitted(valueMinor);
      setRaw(valueMinor === undefined ? "" : market.priceInput(valueMinor));
    }
  }, [valueMinor, onValueChange, market]);
  return (
    <>
      <input
        {...props}
        ref={input}
        type="number"
        step={market.priceStep}
        value={raw}
        onChange={(event) => {
          const text = event.target.value;
          setRaw(text);
          try {
            const amount = text ? market.parsePrice(text) : undefined;
            canonical.current = amount;
            setSubmitted(amount);
            event.target.setCustomValidity("");
            onValueChange?.(amount);
          } catch (error) {
            event.target.setCustomValidity(
              error instanceof Error ? error.message : "Enter a valid amount.",
            );
          }
        }}
      />
      {name && <input type="hidden" name={name} value={submitted ?? ""} />}
      {market.converted && submitted !== undefined && (
        <small className="money-source">
          Original-currency value: {accountingCurrency}{" "}
          {market.sourceMoney(submitted)}
        </small>
      )}
    </>
  );
}
export function CountrySelect({
  name = "country",
  value,
  onChange,
  ...props
}: {
  name?: string;
  value: string;
  onChange?: (country: string) => void;
  id?: string;
  "aria-label"?: string;
}) {
  return (
    <select
      {...props}
      name={name}
      value={value}
      onChange={(event) => onChange?.(event.target.value)}
    >
      {countryCodes
        .map((code) => ({ code, name: countryName(code) }))
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((country) => (
          <option key={country.code} value={country.code}>
            {country.name}
          </option>
        ))}
    </select>
  );
}
export function CityInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      type="text"
      autoComplete="address-level2"
      maxLength={120}
      {...props}
    />
  );
}
export function LocationFields({
  country,
  city,
  cityLabel = "City",
  onCountryChange,
  onCityChange,
}: {
  country?: string;
  city?: string;
  cityLabel?: string;
  onCountryChange?: (country: string) => void;
  onCityChange?: (city: string) => void;
}) {
  const market = useMarket();
  const [selected, setSelected] = useState(country || market.country);
  const touched = useRef(false);
  useEffect(() => {
    if (!country && !touched.current) setSelected(market.country);
  }, [country, market.country]);
  return (
    <>
      <Field label="Country or region">
        <CountrySelect
          value={onCountryChange ? country! : selected}
          onChange={(value) => {
            touched.current = true;
            setSelected(value);
            onCountryChange?.(value);
          }}
        />
      </Field>
      <Field label={cityLabel}>
        <CityInput
          key={onCountryChange ? country : selected}
          name="city"
          required
          {...(onCityChange
            ? {
                value: city || "",
                onChange: (event) => onCityChange(event.target.value),
              }
            : {
                defaultValue:
                  !country || selected === country ? city || "" : "",
              })}
        />
      </Field>
    </>
  );
}
export function DateTimeInput({
  name,
  defaultISO,
  ...props
}: { name: string; defaultISO: string } & Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "defaultValue" | "value" | "type" | "onChange"
>) {
  const market = useMarket();
  const [iso, setISO] = useState(defaultISO),
    [raw, setRaw] = useState(market.dateInput(defaultISO));
  const canonicalISO = useRef(defaultISO);
  const input = useRef<HTMLInputElement>(null);
  const timeZone = market.timeZone;
  useEffect(() => {
    setRaw(localDateInput(canonicalISO.current, timeZone));
    input.current?.setCustomValidity("");
  }, [timeZone]);
  return (
    <>
      <input
        {...props}
        ref={input}
        type="datetime-local"
        value={raw}
        onChange={(event) => {
          setRaw(event.target.value);
          try {
            const next = market.parseDate(event.target.value);
            canonicalISO.current = next;
            setISO(next);
            event.target.setCustomValidity("");
          } catch (error) {
            event.target.setCustomValidity(
              error instanceof Error
                ? error.message
                : "Choose a valid date and time.",
            );
          }
        }}
      />
      <input type="hidden" name={name} value={iso} />
    </>
  );
}
