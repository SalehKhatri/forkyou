/**
 * Writes the generated parts of docs/api.md from the code, so the reference can't drift from it:
 * the endpoint index (method, path, auth, what's validated) read from the route files, every
 * request shape from its Zod schema in packages/shared, and the limits from its constants.ts. It
 * also checks the hand-written error table lists exactly the error codes the API can send.
 *
 *   pnpm --filter @forkyou/api docs:gen    # rewrite the sections
 *   pnpm --filter @forkyou/api docs:check  # exit 1 if the doc is out of date (pnpm lint:ci)
 *
 * Reads TypeScript source, never `dist`: `pnpm lint:ci` runs before the build.
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";
import { z } from "zod";
import * as shared from "../../../packages/shared/src/index.js";
import { updateDoc } from "../../../scripts/generated-section.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const SRC = join(ROOT, "apps/api/src");
const DOC = join(ROOT, "docs/api.md");

export interface Endpoint {
  method: string;
  path: string;
  auth: string;
  /** What `validate()` checks, as `[target, schema name]`; "inline" for a schema built in place. */
  inputs: [string, string][];
}

const read = (file: string) => readFileSync(file, "utf8");

/** `prefix` + `path` without a doubled or trailing slash. */
const joinPath = (prefix: string, path: string) =>
  `${prefix}/${path}`.replace(/\/+/g, "/").replace(/(.)\/$/, "$1");

/** The routers a file mounts: `.route("/prefix", fooRoutes)` with `fooRoutes`' import path. */
function mounts(file: string): { prefix: string; file: string }[] {
  const source = read(file);
  const imports = new Map(
    [...source.matchAll(/import \{ (\w+) \} from "(\.[^"]+)\.js"/g)].map((m) => [
      m[1],
      join(dirname(file), `${m[2]}.ts`),
    ]),
  );
  return [...source.matchAll(/\.route\(\s*"([^"]*)",\s*(\w+)\s*\)/g)].map((m) => {
    const target = imports.get(m[2] ?? "");
    if (!target)
      throw new Error(`${relative(ROOT, file)}: can't find where ${m[2]} is imported from`);
    return { prefix: m[1] ?? "", file: target };
  });
}

const AUTH: Record<string, string> = {
  apiKey: "API key",
  session: "cookie",
  "apiKey,session": "API key or cookie",
  "session,apiKey": "API key or cookie",
};

/** The endpoints one route file declares, read from its `.get("/path", …)` style calls. */
export function routesIn(source: string, prefix: string): Endpoint[] {
  // A path starts with "/", which tells a route apart from `c.get("requestId")`.
  const calls = [...source.matchAll(/\.(get|post|put|patch|delete)\(\s*"(\/[^"]*)"/g)];
  const routes = calls.map((call, i): Endpoint => {
    // The middleware sits between the path and the handler, the argument that starts `(c) =>` or
    // `async (c) =>` (not an option like `onError: (c) =>`).
    const rest = source.slice(call.index, calls[i + 1]?.index ?? source.length);
    const head = rest.slice(0, rest.search(/,\s*(async\s+)?\(c\)\s*=>/));
    const auth = head.match(/requireAuth\(([^)]*)\)/);
    const staff = head.match(/requireStaff\("(\w+)"\)/);
    const inputs = [...head.matchAll(/validate\(\s*"(\w+)",\s*(\w+)/g)].map(
      (m): [string, string] => [m[1] ?? "", m[2] === "z" ? "inline" : (m[2] ?? "")],
    );
    const kinds = auth?.[1]?.replace(/["\s]/g, "") ?? "";
    return {
      method: (call[1] ?? "").toUpperCase(),
      path: joinPath(prefix, call[2] ?? ""),
      auth: staff ? `staff: \`${staff[1]}\`` : auth ? (AUTH[kinds] ?? kinds) : "public",
      inputs,
    };
  });
  // `.on(["GET", "POST"], ["/a", "/b"], handler)`: every method on every path, no middleware.
  const strings = (list = "") => [...list.matchAll(/"([^"]+)"/g)].map((m) => m[1] ?? "");
  for (const on of source.matchAll(/\.on\(\s*\[([^\]]*)\],\s*\[([^\]]*)\]/g)) {
    for (const path of strings(on[2])) {
      for (const method of strings(on[1])) {
        routes.push({
          method,
          path: joinPath(prefix, path),
          auth: "public",
          inputs: [],
        });
      }
    }
  }
  return routes;
}

/** Every endpoint the app serves, in the order the app mounts its routers. */
export function endpoints(): Endpoint[] {
  const walk = (file: string, prefix: string): Endpoint[] => [
    ...routesIn(read(file), prefix),
    ...mounts(file).flatMap((m) => walk(m.file, joinPath(prefix, m.prefix))),
  ];
  return walk(join(SRC, "app.ts"), "");
}

const cell = (text: string) => text.replaceAll("|", "\\|");

export function endpointIndex(list: Endpoint[]): string {
  const input = (e: Endpoint) =>
    e.inputs
      .map(([target, name]) =>
        name === "inline" ? target : `${target}: [\`${name}\`](#${name.toLowerCase()})`,
      )
      .join(", ");
  return [
    "| Method | Path | Auth | Validates |",
    "| ------ | ---- | ---- | --------- |",
    ...list.map((e) => `| ${e.method} | \`${e.path}\` | ${e.auth} | ${input(e) || "—"} |`),
  ].join("\n");
}

type JsonSchema = {
  type?: string | string[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  enum?: unknown[];
  anyOf?: JsonSchema[];
  oneOf?: JsonSchema[];
  [rule: string]: unknown;
};

const RULES: [string, string][] = [
  ["minLength", "min length"],
  ["maxLength", "max length"],
  ["minimum", "≥"],
  ["exclusiveMinimum", ">"],
  ["maximum", "≤"],
  ["exclusiveMaximum", "<"],
  ["minItems", "min items"],
  ["maxItems", "max items"],
  ["format", "format"],
  ["pattern", "pattern"],
  ["default", "default"],
];

function typeOf(s: JsonSchema): string {
  // Long lists (badge ids) would swamp the table: their source is the schema.
  if (s.enum && s.enum.length > 6) return `${typeof s.enum[0]}, one of ${s.enum.length} values`;
  if (s.enum) return s.enum.map((v) => JSON.stringify(v)).join(" \\| ");
  if (s.anyOf) return s.anyOf.map(typeOf).join(" \\| ");
  if (s.type === "array" && s.items) return `${typeOf(s.items)}[]`;
  if (s.type === "integer") return "integer";
  return Array.isArray(s.type) ? s.type.join(" \\| ") : (s.type ?? "any");
}

/** Rules worth reading: not a format's regex, nor the integer bounds every `z.int()` carries. */
const shown = (s: JsonSchema, key: string) =>
  s[key] !== undefined &&
  !(key === "pattern" && s.format !== undefined) &&
  !(key === "maximum" && s.maximum === Number.MAX_SAFE_INTEGER) &&
  !(key === "minimum" && s.minimum === Number.MIN_SAFE_INTEGER);

function rulesOf(s: JsonSchema): string {
  const own = RULES.filter(([key]) => shown(s, key)).map(
    ([key, label]) =>
      `${label} ${typeof s[key] === "string" && key !== "format" ? JSON.stringify(s[key]) : String(s[key])}`,
  );
  const items = s.type === "array" && s.items?.type === "object" ? ["see fields below"] : [];
  return [...own, ...items].join(", ");
}

/** One row per field, nested object fields as `parent.child` and array items as `parent[].child`. */
function fieldRows(s: JsonSchema, path = ""): string[] {
  const required = new Set(s.required ?? []);
  return Object.entries(s.properties ?? {}).flatMap(([name, field]) => {
    const full = `${path}${name}`;
    const row = `| \`${full}\` | ${typeOf(field)} | ${required.has(name) ? "yes" : "no"} | ${cell(rulesOf(field))} |`;
    const nested =
      field.type === "object"
        ? fieldRows(field, `${full}.`)
        : field.type === "array" && field.items?.type === "object"
          ? fieldRows(field.items, `${full}[].`)
          : [];
    return [row, ...nested];
  });
}

/** Each validated schema's fields, from Zod's own JSON Schema output. */
export function requestShapes(list: Endpoint[]): string {
  const names = [...new Set(list.flatMap((e) => e.inputs.map(([, name]) => name)))]
    .filter((name) => name !== "inline")
    .sort();
  return names
    .map((name) => {
      const schema = (shared as Record<string, unknown>)[name];
      if (!(schema instanceof z.ZodType)) {
        throw new Error(
          `${name} is validated by a route but isn't a schema exported by packages/shared`,
        );
      }
      const json = z.toJSONSchema(schema, { io: "input", unrepresentable: "any" }) as JsonSchema;
      const used = list
        .filter((e) => e.inputs.some(([, n]) => n === name))
        .map((e) => `\`${e.method} ${e.path}\``);
      // A union (a request by name or by link) gets one table per form it accepts.
      const forms = json.anyOf ?? json.oneOf ?? [json];
      const tables = forms.map((form) => {
        const rows = fieldRows(form);
        if (rows.length === 0)
          throw new Error(`${name}: no fields to document in one of its forms`);
        return [
          "| Field | Type | Required | Rules |",
          "| ----- | ---- | -------- | ----- |",
          ...rows,
        ].join("\n");
      });
      const body =
        tables.length === 1
          ? tables
          : tables.map((table, i) => `Form ${i + 1} of ${tables.length}:\n\n${table}`);
      return [`### \`${name}\``, "", `Used by ${used.join(", ")}.`, "", body.join("\n\n")].join(
        "\n",
      );
    })
    .join("\n\n");
}

/** Every exported constant in packages/shared/src/constants.ts, with its value and doc comment. */
export function limits(file = join(ROOT, "packages/shared/src/constants.ts")): string {
  const source = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true);
  const doc = (node: ts.Node) =>
    ts
      .getJSDocCommentsAndTags(node)
      .map((d) => ts.getTextOfJSDocComment(d.comment) ?? "")
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
  const value = (path: string[]) => {
    const found = path.reduce<unknown>((v, key) => (v as Record<string, unknown>)[key], shared);
    if (found === undefined)
      throw new Error(`constants.ts: ${path.join(".")} isn't exported by index.ts`);
    return found;
  };
  const rows: string[] = [];
  for (const statement of source.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    if (!statement.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) continue;
    for (const decl of statement.declarationList.declarations) {
      const name = decl.name.getText(source);
      let init = decl.initializer;
      while (init && (ts.isAsExpression(init) || ts.isSatisfiesExpression(init)))
        init = init.expression;
      if (init && ts.isObjectLiteralExpression(init)) {
        for (const prop of init.properties) {
          if (!ts.isPropertyAssignment(prop) || !ts.isIdentifier(prop.name)) {
            throw new Error(`constants.ts: ${name} has a property the generator can't read`);
          }
          const key = prop.name.text;
          // A property without its own comment is explained by the object's (RANK_CHANGE_HOURS).
          const meaning = doc(prop) || doc(statement);
          rows.push(
            `| \`${name}.${key}\` | ${JSON.stringify(value([name, key]))} | ${cell(meaning)} |`,
          );
        }
      } else {
        rows.push(
          `| \`${name}\` | ${cell(JSON.stringify(value([name])))} | ${cell(doc(statement))} |`,
        );
      }
    }
  }
  return ["| Constant | Value | Meaning |", "| -------- | ----- | ------- |", ...rows].join("\n");
}

/** The error codes the API can send: every `AppError` and `errorBody` in apps/api/src. */
export function errorCodesInCode(dir = SRC): Set<string> {
  const files = (readdirSync(dir, { recursive: true }) as string[])
    .filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"))
    .map((f) => read(join(dir, f)));
  const codes = files.flatMap((source) => [
    ...[...source.matchAll(/new AppError\(\s*\d{3},\s*"([a-z_]+)"/g)].map((m) => m[1] ?? ""),
    ...[...source.matchAll(/errorBody\(\s*"([a-z_]+)"/g)].map((m) => m[1] ?? ""),
  ]);
  return new Set(codes);
}

/** The codes in the doc's hand-written error table (its second column). */
export function errorCodesInDoc(doc: string): Set<string> {
  const section = doc.slice(doc.indexOf("## Errors"), doc.indexOf("## Limits"));
  return new Set([...section.matchAll(/^\| \d{3}\s*\| `([a-z_]+)`/gm)].map((m) => m[1] ?? ""));
}

export function main(args: string[]): number {
  const check = args.includes("--check");
  const list = endpoints();
  const inCode = errorCodesInCode();
  const inDoc = errorCodesInDoc(read(DOC));
  const missing = [...inCode].filter((c) => !inDoc.has(c));
  const extra = [...inDoc].filter((c) => !inCode.has(c));
  const upToDate = updateDoc({
    file: DOC,
    root: ROOT,
    check,
    sections: {
      "api-limits": limits(),
      "api-endpoints": endpointIndex(list),
      "api-requests": requestShapes(list),
    },
  });
  if (missing.length || extra.length) {
    console.error(
      `docs/api.md → Errors doesn't match the code. Add: ${missing.join(", ") || "none"}. Remove: ${extra.join(", ") || "none"}.`,
    );
    return 1;
  }
  if (!upToDate) {
    console.error("docs/api.md is out of date with the code: run `pnpm docs:gen`.");
    return 1;
  }
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exit(main(process.argv.slice(2)));
}
