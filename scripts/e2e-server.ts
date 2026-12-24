import { rmSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { spawn } from "node:child_process";
const folder = resolve(process.cwd(), ".data/e2e");
rmSync(folder, { recursive: true, force: true });
mkdirSync(folder, { recursive: true });
const children = [
  ["apps/web", "shopper", "3100"],
  ["apps/seller", "seller", "3101"],
].map(([app, portal, port]) =>
  spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "dev",
      app,
      "--hostname",
      "127.0.0.1",
      "--port",
      port,
    ],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        OUTFYND_E2E: "1",
        OUTFYND_MODE: "demo",
        OUTFYND_SERVICES_ENV: "off",
        OUTFYND_PORTAL: portal,
        OUTFYND_DATA_DIR: folder,
      },
    },
  ),
);
let closing = false;
function close(signal: NodeJS.Signals = "SIGTERM") {
  if (closing) return;
  closing = true;
  for (const child of children) child.kill(signal);
}
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.on(signal, () => close(signal));
for (const child of children) {
  child.on("error", () => {
    process.exitCode = 1;
    close();
  });
  child.on("exit", (code) => {
    if (!closing) {
      process.exitCode = code ?? 1;
      close();
    }
  });
}
