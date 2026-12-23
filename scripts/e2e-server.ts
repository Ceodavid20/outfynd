import { rmSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { spawn } from "node:child_process";
const folder = resolve(process.cwd(), ".data/e2e");
rmSync(folder, { recursive: true, force: true });
mkdirSync(folder, { recursive: true });
const child = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "dev",
    "apps/web",
    "--hostname",
    "127.0.0.1",
    "--port",
    "3100",
  ],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      OUTFYND_E2E: "1",
      OUTFYND_MODE: "demo",
      OUTFYND_DATA_DIR: folder,
    },
  },
);
for (const signal of ["SIGTERM", "SIGINT"] as const)
  process.on(signal, () => child.kill(signal));
child.on("exit", (code) => process.exit(code ?? 0));
