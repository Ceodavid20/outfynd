import { Marketplace } from "../packages/domain/src/service";
const market = new Marketplace();
market.processJobs();
console.log("Processed due jobs at", market.now());
