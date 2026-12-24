import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const mode = process.argv[2] === "start" ? "start" : "dev";
const children = [
  ["apps/web", "shopper", "3000"],
  ["apps/seller", "seller", "3001"],
].map(([app, portal, port]) =>
  spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      mode,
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
        OUTFYND_MODE: "demo",
        OUTFYND_PORTAL: portal,
        ...(mode === "start" ? { OUTFYND_BUILD: "1" } : {}),
      },
    },
  ),
);
let closing = false;
function close(signal = "SIGTERM") {
  if (closing) return;
  closing = true;
  for (const child of children) child.kill(signal);
}
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => close(signal));
for (const child of children) {
  child.on("error", (error) => {
    console.error(error.message);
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
