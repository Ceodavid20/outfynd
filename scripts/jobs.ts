import { Marketplace } from "../packages/domain/src/service";
import { ServiceCoordinator } from "../packages/domain/src/services/coordinator";
async function main() {
  const market = new Marketplace();
  try {
    market.processJobs();
    await new ServiceCoordinator(market).processEvents();
    console.log("Processed due jobs at", market.now());
  } finally {
    market.store.close();
  }
}
void main().catch(() => {
  console.error("Job processing could not complete. Review the saved queue.");
  process.exitCode = 1;
});
