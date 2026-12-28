import { z } from "zod";
import { validCountry } from "./international";

const line = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .regex(
      /^[^\u0000-\u001f\u007f]*$/,
      "Enter text without control characters",
    );
export const addressInputSchema = z.object({
  label: line(1, 40),
  recipient: line(1, 100),
  country: z.string().refine(validCountry, "Choose a valid country"),
  city: line(1, 120),
  region: line(0, 120).default(""),
  postalCode: line(0, 24).default(""),
  address: z
    .string()
    .trim()
    .min(3)
    .max(500)
    .regex(
      /^[^\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]+$/,
      "Enter valid address lines",
    ),
});
export type AddressInput = z.infer<typeof addressInputSchema>;
export type DeliveryAddress = AddressInput & {
  id: string;
  version: number;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
};
// City and country travel separately in the immutable order snapshot.
export function deliveryAddressText(value: AddressInput) {
  return [
    value.recipient,
    value.address,
    [value.region, value.postalCode].filter(Boolean).join(" · "),
  ]
    .filter(Boolean)
    .join("\n");
}
