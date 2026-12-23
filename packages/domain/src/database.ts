import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
function workspaceRoot() {
  let p = process.cwd();
  while (!existsSync(resolve(p, "OUTFYND_CODEX.md")) && dirname(p) !== p)
    p = dirname(p);
  return p;
}
export const rootDir = workspaceRoot();
export const dataDir =
  process.env.OUTFYND_DATA_DIR || resolve(rootDir, ".data");
export class Store {
  db: DatabaseSync;
  constructor(path = resolve(dataDir, "outfynd.sqlite")) {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec(
      "PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;",
    );
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)",
    );
    const migrationsDir = resolve(rootDir, "packages/domain/migrations");
    for (const filename of readdirSync(migrationsDir)
      .filter((name) => /^\d+_.+\.sql$/.test(name))
      .sort()) {
      const version = Number(filename.split("_")[0]);
      this.tx(() => {
        if (this.get("SELECT version FROM migrations WHERE version=?", version))
          return;
        this.db.exec(readFileSync(resolve(migrationsDir, filename), "utf8"));
        this.run(
          "INSERT OR IGNORE INTO migrations VALUES(?,?)",
          version,
          new Date().toISOString(),
        );
      });
    }
  }
  all<T = Record<string, unknown>>(sql: string, ...args: SQLInputValue[]): T[] {
    return this.db.prepare(sql).all(...args) as T[];
  }
  get<T = Record<string, unknown>>(
    sql: string,
    ...args: SQLInputValue[]
  ): T | undefined {
    return this.db.prepare(sql).get(...args) as T | undefined;
  }
  run(sql: string, ...args: SQLInputValue[]) {
    return this.db.prepare(sql).run(...args);
  }
  tx<T>(fn: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }
  close() {
    this.db.close();
  }
}
export const json = (value: unknown) => JSON.stringify(value);
export const parse = <T>(value: string): T => JSON.parse(value) as T;
