import { z } from "zod";
const id = z.string().min(1).max(128);
export const serviceCommandSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("startPayment"), orderId: id }),
  z.object({ action: z.literal("checkPayment"), orderId: id }),
  z.object({
    action: z.literal("startVerification"),
    consent: z.literal(true),
  }),
  z.object({ action: z.literal("checkVerification"), operationId: id }),
  z.object({
    action: z.literal("setDestination"),
    accountNumber: z.string().regex(/^\d{10}$/),
    bankCode: z.string().regex(/^\d{3,6}$/),
    consent: z.literal(true),
  }),
  z.object({ action: z.literal("approveDestination"), ownerId: id }),
  z.object({ action: z.literal("startPayout"), payoutId: id }),
  z.object({ action: z.literal("checkPayout"), operationId: id }),
  z.object({
    action: z.literal("testMessage"),
    channel: z.enum(["email", "sms"]),
    key: id,
  }),
  z.object({
    action: z.literal("quoteShipment"),
    packageId: id,
    key: id,
    senderAddressCode: z.number().int().positive(),
    receiverAddressCode: z.number().int().positive(),
    categoryId: z.number().int().positive(),
    pickupDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    dimensions: z.object({
      length: z.number().positive().max(300),
      width: z.number().positive().max(300),
      height: z.number().positive().max(300),
    }),
    weights: z
      .array(
        z.object({ lineId: id, weightKg: z.number().positive().max(1000) }),
      )
      .min(1)
      .max(50),
  }),
  z.object({
    action: z.literal("bookShipment"),
    quoteId: id,
    serviceCode: id,
    courierId: id,
    expectedAmount: z.number().int().nonnegative().max(1e10),
  }),
]);
export type ServiceCommand = z.infer<typeof serviceCommandSchema>;
export function serviceActionAllowed(
  portal: "shopper" | "seller",
  action: ServiceCommand["action"],
) {
  const shopping = action === "startPayment" || action === "checkPayment";
  return portal === "shopper" ? shopping : !shopping;
}
