import { readFileSync } from "node:fs";
import { join } from "node:path";
import { inspectRoutes } from "hono/dev";
import { describe, expect, it } from "vitest";
import { repoRoot } from "../../../scripts/repo-root.mjs";
import {
  endpointIndex,
  endpoints,
  errorCodesInCode,
  errorCodesInDoc,
  limits,
  routesIn,
} from "../scripts/gen-api-docs.js";
import { makeApp, setupTestDb } from "./helpers.js";

const db = setupTestDb();

describe("gen-api-docs", () => {
  it("finds exactly the routes the app serves", () => {
    const served = inspectRoutes(makeApp(db))
      .filter((r) => !r.isMiddleware && r.method !== "ALL")
      .map((r) => `${r.method} ${r.path}`)
      .sort();
    const found = endpoints()
      .map((e) => `${e.method} ${e.path}`)
      .sort();

    expect(found).toEqual(served);
  });

  it("marks an endpoint public only if it answers without credentials", async () => {
    const app = makeApp(db);
    const answers = await Promise.all(
      endpoints().map(async (e) => {
        const path = e.path
          .replace(":id", "00000000-0000-4000-8000-000000000000")
          .replace(":username", "ada");
        const body = e.method === "GET" || e.method === "DELETE" ? undefined : "{}";
        const res = await app.request(path, {
          method: e.method,
          body,
          headers: { "content-type": "application/json" },
        });
        await res.body?.cancel();
        return `${e.method} ${e.path}: ${e.auth === "public" ? "public" : "needs credentials"}, ${res.status === 401 ? "401" : "answered"}`;
      }),
    );

    expect(
      answers.filter((a) => a.endsWith("public, 401") || a.endsWith("credentials, answered")),
    ).toEqual([]);
  });

  it("reads auth and validation from the middleware, not from options or c.get()", () => {
    const source = `
      export const r = new Hono()
        .post(
          "/things",
          bodyLimit({ onError: (c) => c.json({}, 413) }),
          requireAuth("apiKey", "session"),
          validate("json", thingSchema),
          async (c) => c.json({ id: c.get("requestId") }),
        )
        .get("/staff/things", requireStaff("review"), validate("param", z.object({})), (c) => c.json([]))
        .on(["GET", "POST"], ["/old"], (c) => c.json({}, 410));
    `;

    expect(routesIn(source, "/v1")).toEqual([
      {
        method: "POST",
        path: "/v1/things",
        auth: "API key or cookie",
        inputs: [["json", "thingSchema"]],
      },
      {
        method: "GET",
        path: "/v1/staff/things",
        auth: "staff: `review`",
        inputs: [["param", "inline"]],
      },
      { method: "GET", path: "/v1/old", auth: "public", inputs: [] },
      { method: "POST", path: "/v1/old", auth: "public", inputs: [] },
    ]);
  });

  it("links each validated schema to its request shape", () => {
    const table = endpointIndex([
      {
        method: "POST",
        path: "/v1/keys",
        auth: "cookie",
        inputs: [["json", "apiKeyCreateSchema"]],
      },
    ]);

    expect(table.split("\n")[2]).toBe(
      "| POST | `/v1/keys` | cookie | json: [`apiKeyCreateSchema`](#apikeycreateschema) |",
    );
  });

  it("lists nested constants with their values and doc comments", () => {
    expect(limits()).toContain(
      "| `LIMITS.maxSessionsPerBatch` | 500 | Max sessions per POST /v1/sessions request. |",
    );
  });

  it("knows every error code the API sends, and the doc's table lists the same ones", () => {
    const inCode = errorCodesInCode();
    const inDoc = errorCodesInDoc(readFileSync(join(repoRoot(), "docs/api.md"), "utf8"));

    expect(inCode).toContain("payload_too_large");
    expect(inCode).toContain("friend_request_limit");
    expect([...inDoc].sort()).toEqual([...inCode].sort());
  });
});
