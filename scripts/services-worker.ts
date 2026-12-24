import { setTimeout as delay } from "node:timers/promises";
import { Marketplace } from "../packages/domain/src/service";
import { ServiceCoordinator } from "../packages/domain/src/services/coordinator";
import { serviceEnvironment } from "../packages/domain/src/services/config";

async function main() {
  if (serviceEnvironment() !== "test")
    throw new Error(
      "Set OUTFYND_SERVICES_ENV=test before starting provider reconciliation.",
    );
  const market = new Marketplace();
  const stop = new AbortController();
  for (const signal of ["SIGINT", "SIGTERM"] as const)
    process.once(signal, () => stop.abort());
  console.log(
    "Outfynd provider-test reconciliation worker started. No new charges, transfers or shipments are initiated by this worker.",
  );
  try {
    while (!stop.signal.aborted) {
      await new ServiceCoordinator(market).processEvents();
      try {
        await delay(5000, undefined, { signal: stop.signal });
      } catch {
        break;
      }
    }
  } finally {
    market.store.close();
  }
}
void main().catch((error) => {
  console.error(
    error instanceof Error && error.message.startsWith("Set OUTFYND")
      ? error.message
      : "Provider reconciliation stopped. Review the saved queue before restarting.",
  );
  process.exitCode = 1;
});
