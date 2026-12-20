import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fixedClock } from "@pagewell/core/ports";
import { DB_CONTRACT } from "@pagewell/core/testing";
import { afterEach, describe, expect, it } from "vitest";
import { sqliteKv } from "./kv.js";
import { openDatabase } from "./sqlite.js";

const dirs: string[] = [];
async function dbFile() {
  const dir = await mkdtemp(join(tmpdir(), "pw-sqlite-"));
  dirs.push(dir);
  return join(dir, "pagewell.db");
}

afterEach(async () => {
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true });
});

describe("openDatabase", () => {
  it("opens the file in WAL mode with foreign keys on and the core tables made", async () => {
    const { conn } = await openDatabase(await dbFile());
    expect(conn.prepare("PRAGMA journal_mode").get()).toEqual({ journal_mode: "wal" });
    expect(conn.prepare("PRAGMA foreign_keys").get()).toEqual({ foreign_keys: 1 });
    expect(conn.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name = 'users'").get()).toEqual({
      n: 1,
    });
    conn.close();
  });

  it("opens the same file again without applying the migrations twice", async () => {
    const file = await dbFile();
    (await openDatabase(file)).conn.close();
    const { conn } = await openDatabase(file);
    expect(conn.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name = 'users'").get()).toEqual({
      n: 1,
    });
    conn.close();
  });
});

describe("the Db contract on a SQLite file", () => {
  it.each(DB_CONTRACT.map((check) => [check.name, check] as const))("%s", async (_name, check) => {
    const { conn, db } = await openDatabase(await dbFile());
    try {
      await check.run(db);
    } finally {
      conn.close();
    }
  });
});

describe("sqliteKv", () => {
  it("keeps values across a restart and forgets them after their time", async () => {
    const file = await dbFile();
    const clock = fixedClock();
    const first = await openDatabase(file);
    await sqliteKv(first.conn, clock).put("code", "123", { expirationTtl: 60 });
    await sqliteKv(first.conn, clock).put("forever", "yes");
    first.conn.close();
    const again = await openDatabase(file);
    const kv = sqliteKv(again.conn, clock);
    expect(await kv.get("code")).toBe("123");
    clock.advance(60_000);
    expect(await kv.get("code")).toBeNull();
    expect(await kv.get("forever")).toBe("yes");
    await kv.delete("forever");
    expect(await kv.get("forever")).toBeNull();
    again.conn.close();
  });

  it("refuses a time to live under a minute", async () => {
    const { conn } = await openDatabase(await dbFile());
    await expect(sqliteKv(conn, fixedClock()).put("k", "v", { expirationTtl: 5 })).rejects.toThrow(
      RangeError,
    );
    conn.close();
  });
});
