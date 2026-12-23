import { rmSync } from "node:fs";
import { resolve } from "node:path";
import { dataDir, Store } from "../packages/domain/src/database";
import { seed } from "../packages/domain/src/seed";
for (const suffix of ["", "-wal", "-shm"])
  rmSync(resolve(dataDir, "outfynd.sqlite" + suffix), { force: true });
rmSync(resolve(dataDir, "media"), { recursive: true, force: true });
const store = new Store();
seed(store);
store.close();
console.log(
  "Reset synthetic demo accounts, six looks, vendor inventory and local database.",
);
