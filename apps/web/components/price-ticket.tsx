"use client";
import { useMarket } from "./market-context";

export default function PriceTicket({
  amount,
  label = "Item price",
  compact = false,
  className = "",
  id,
}: {
  amount: number;
  label?: string;
  compact?: boolean;
  className?: string;
  id?: string;
}) {
  const { money } = useMarket();
  const formatted = money(amount);
  return (
    <span
      id={id}
      className={`retail-price-ticket${compact ? " retail-ticket-compact" : ""}${formatted.length > 8 ? " retail-ticket-long" : ""} ${className}`}
    >
      <span className="visually-hidden">{label}: </span>
      <span className="retail-ticket-kicker" aria-hidden="true">
        <span>outfynd</span>
        <span>{label}</span>
      </span>
      <strong className="retail-ticket-amount">{formatted}</strong>
      <span className="retail-ticket-barcode" aria-hidden="true" />
    </span>
  );
}
