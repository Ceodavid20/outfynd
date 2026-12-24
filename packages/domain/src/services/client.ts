import type { ServiceReadiness } from "./config";
export type PublicServiceOperation = {
  id: string;
  kind: string;
  subjectId: string;
  environment: string;
  status: string;
  error: string | null;
  createdAt: string;
  updatedAt: string;
};
export type ServicesSnapshot = {
  environment: "off" | "test" | "live";
  services: ServiceReadiness[];
  operations: PublicServiceOperation[];
  destinations: {
    owner_id: string;
    account_name: string;
    bank_code: string;
    last4: string;
    status: string;
  }[];
};
export type DeliveryQuote = {
  id: string;
  quote?: {
    rates: {
      courierId: string;
      courier: string;
      serviceCode: string;
      amount: number;
      walletAmount: number;
      eta: string;
    }[];
  };
};
