export type ServiceName =
  "payments" | "payouts" | "verification" | "email" | "sms" | "delivery";
export type ServiceEnvironment = "off" | "test" | "live";
export type ServiceConfig = Record<string, string | undefined>;
export type PaymentProvider = "opay" | "paystack";
export function paymentProvider(
  config: ServiceConfig = process.env,
): PaymentProvider {
  const value = config.OUTFYND_PAYMENT_PROVIDER || "opay";
  if (value !== "opay" && value !== "paystack")
    throw new ServiceError(
      "OUTFYND_PAYMENT_PROVIDER must be opay or paystack.",
    );
  return value;
}
export type ServiceReadiness = {
  name: ServiceName;
  provider: string;
  configured: boolean;
  available: boolean;
  missing: string[];
  detail: string;
};
export class ServiceError extends Error {
  constructor(
    message: string,
    public status = 503,
    public ambiguous = false,
  ) {
    super(message);
  }
}

const requirements: Record<ServiceName, { provider: string; keys: string[] }> =
  {
    payments: {
      provider: "Paystack",
      keys: ["PAYSTACK_SECRET_KEY", "OUTFYND_ORIGIN"],
    },
    payouts: { provider: "Paystack", keys: ["PAYSTACK_SECRET_KEY"] },
    verification: {
      provider: "Dojah",
      keys: ["DOJAH_SECRET_KEY", "DOJAH_APP_ID"],
    },
    email: {
      provider: "Resend",
      keys: ["RESEND_API_KEY", "OUTFYND_EMAIL_FROM"],
    },
    sms: {
      provider: "Termii",
      keys: ["TERMII_API_KEY", "TERMII_BASE_URL", "TERMII_SENDER_ID"],
    },
    delivery: { provider: "Shipbubble", keys: ["SHIPBUBBLE_API_KEY"] },
  };

export function serviceEnvironment(
  config: ServiceConfig = process.env,
): ServiceEnvironment {
  const value = config.OUTFYND_SERVICES_ENV || "off";
  if (!["off", "test", "live"].includes(value))
    throw new ServiceError("OUTFYND_SERVICES_ENV must be off, test or live.");
  return value as ServiceEnvironment;
}

export function serviceReadiness(
  config: ServiceConfig = process.env,
): ServiceReadiness[] {
  const environment = serviceEnvironment(config);
  return (
    Object.entries(requirements) as [
      ServiceName,
      (typeof requirements)[ServiceName],
    ][]
  ).map(([name, entry]) => {
    if (name === "payments" && paymentProvider(config) === "opay")
      entry = {
        provider: "OPay",
        keys: [
          "OPAY_MERCHANT_ID",
          "OPAY_PUBLIC_KEY",
          "OPAY_SECRET_KEY",
          "OUTFYND_ORIGIN",
          "OPAY_TEST_KEYS_CONFIRMED",
        ],
      };
    const missing = entry.keys.filter((key) => !config[key]?.trim());
    let detail = missing.length
      ? "Provider account settings are required."
      : "Credentials supplied; provider acceptance has not been checked.";
    let available = !missing.length && environment !== "off";
    if (environment === "off") detail = "External services are switched off.";
    if (environment === "live") {
      available = false;
      detail =
        "Production activation remains blocked while marketplace payment protection and deployment are unfinished. Use provider test mode first.";
    }
    if (
      (name === "payouts" ||
        (name === "payments" && paymentProvider(config) === "paystack")) &&
      config.PAYSTACK_SECRET_KEY &&
      !config.PAYSTACK_SECRET_KEY.startsWith("sk_test_")
    ) {
      available = false;
      detail = "Provider testing requires a Paystack test secret key.";
    }
    if (
      name === "payments" &&
      paymentProvider(config) === "opay" &&
      environment === "test" &&
      config.OPAY_TEST_KEYS_CONFIRMED !== "true"
    ) {
      available = false;
      detail =
        "Confirm that the OPay credentials belong to a test merchant before starting checkout.";
    }
    if (
      name === "payments" &&
      paymentProvider(config) === "opay" &&
      environment === "test"
    ) {
      try {
        serviceOrigin(config);
        const callback = serviceOrigin({
          ...config,
          OUTFYND_ORIGIN: config.OPAY_CALLBACK_ORIGIN || config.OUTFYND_ORIGIN,
        });
        if (new URL(callback).protocol !== "https:")
          throw new Error("HTTPS required");
      } catch {
        available = false;
        if (!missing.includes("OPAY_CALLBACK_ORIGIN"))
          missing.push("OPAY_CALLBACK_ORIGIN");
        detail =
          "OPay needs a valid shopper origin and a public HTTPS callback origin for provider testing.";
      }
    }
    if (
      name === "sms" &&
      environment === "test" &&
      !config.OUTFYND_TEST_SMS_TO
    ) {
      available = false;
      missing.push("OUTFYND_TEST_SMS_TO");
      detail =
        "Termii can charge for SMS. Set your approved test recipient explicitly.";
    }
    if (
      name === "delivery" &&
      environment === "test" &&
      config.SHIPBUBBLE_TEST_KEY_CONFIRMED !== "true"
    ) {
      available = false;
      missing.push("SHIPBUBBLE_TEST_KEY_CONFIRMED");
      detail =
        "Confirm that this is the Shipbubble test key before requesting shipments.";
    }
    if (
      name === "delivery" &&
      config.SHIPBUBBLE_API_KEY &&
      !config.SHIPBUBBLE_API_KEY.startsWith("sb_sandbox_")
    ) {
      available = false;
      detail = "Provider testing requires a Shipbubble sandbox API key.";
    }
    return {
      name,
      provider: entry.provider,
      configured: missing.length === 0,
      available,
      missing,
      detail,
    };
  });
}

export function requireService(
  name: ServiceName,
  config: ServiceConfig = process.env,
) {
  const readiness = serviceReadiness(config).find(
    (service) => service.name === name,
  )!;
  if (!readiness.available)
    throw new ServiceError(
      `${readiness.provider}: ${readiness.detail}${readiness.missing.length ? " Missing: " + readiness.missing.join(", ") + "." : ""}`,
    );
}

export function serviceOrigin(config: ServiceConfig = process.env) {
  let url: URL;
  try {
    url = new URL(config.OUTFYND_ORIGIN || "");
  } catch {
    throw new ServiceError(
      "Configure the shopper origin before starting hosted checkout.",
    );
  }
  const local =
    serviceEnvironment(config) === "test" &&
    ["127.0.0.1", "localhost"].includes(url.hostname);
  if (
    (url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    throw new ServiceError(
      "OUTFYND_ORIGIN must be an HTTPS origin, or loopback for provider testing.",
    );
  return url.origin;
}
