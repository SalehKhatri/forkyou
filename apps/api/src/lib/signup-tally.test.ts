import { describe, expect, it } from "vitest";
import type { Db } from "../db/client.js";
import { memoryLogger } from "./log.js";
import { SignupTally } from "./signup-tally.js";

const NOW = new Date("2026-11-16T12:00:00.000Z");

/** A stand-in database whose insert fails once, then records what it was given. */
function flakyDb() {
  const written: unknown[] = [];
  let fail = true;
  const db = {
    insert: () => ({
      values: (rows: unknown) => ({
        onConflictDoUpdate: async () => {
          if (fail) {
            fail = false;
            throw Object.assign(new Error("insert values (2026-11-01, github, 2)"), {
              cause: { code: "ECONNREFUSED" },
            });
          }
          written.push(rows);
        },
      }),
    }),
  } as unknown as Db;
  return { db, written };
}

describe("SignupTally", () => {
  it("keeps the batch and logs when a write fails, then writes it with the next answer", async () => {
    const log = memoryLogger();
    const tally = new SignupTally(log, 2);
    const { db, written } = flakyDb();

    await tally.add(db, "github", NOW);
    await tally.add(db, "github", NOW);
    expect(tally.size).toBe(2);
    const line = log.lines.find((l) => l.msg === "signup tally write failed");
    expect(line).toMatchObject({ waiting: 2 });
    // Never the answers, which the database's message would carry.
    expect(JSON.stringify(line)).not.toContain("github");
    expect(JSON.stringify(line)).toContain("ECONNREFUSED");

    await tally.add(db, "reddit", NOW);
    expect(tally.size).toBe(0);
    expect(written).toEqual([
      [
        { month: "2026-11-01", source: "github", count: 2 },
        { month: "2026-11-01", source: "reddit", count: 1 },
      ],
    ]);
  });

  it("writes a batch that spans the end of a month under the month it's written in", async () => {
    const written: unknown[] = [];
    const db = {
      insert: () => ({
        values: (rows: unknown) => ({
          onConflictDoUpdate: async () => {
            written.push(rows);
          },
        }),
      }),
    } as unknown as Db;
    const tally = new SignupTally(memoryLogger(), 3);

    await tally.add(db, "reddit", new Date("2026-11-30T23:59:59.999Z"));
    await tally.add(db, "github", new Date("2026-12-01T00:00:00.000Z"));
    await tally.add(db, "github", new Date("2026-12-01T00:00:00.001Z"));

    expect(written).toEqual([
      [
        { month: "2026-12-01", source: "reddit", count: 1 },
        { month: "2026-12-01", source: "github", count: 2 },
      ],
    ]);
  });

  it("doesn't fail the request when the write fails", async () => {
    const tally = new SignupTally(memoryLogger(), 1);
    await expect(tally.add(flakyDb().db, "x", NOW)).resolves.toBeUndefined();
  });
});
