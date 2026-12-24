import {
  serviceEnvironment,
  serviceReadiness,
} from "../packages/domain/src/services/config";
console.log("Outfynd provider environment:", serviceEnvironment());
for (const service of serviceReadiness()) {
  console.log(
    `${service.name} / ${service.provider}: ${service.available ? "ready for provider testing" : "not ready"}`,
  );
  console.log("  " + service.detail);
  if (service.missing.length)
    console.log("  Missing settings: " + service.missing.join(", "));
}
console.log(
  "This check inspects configuration only. No provider calls were made.",
);
