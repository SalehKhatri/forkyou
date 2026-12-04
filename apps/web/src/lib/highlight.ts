/**
 * A tiny TypeScript highlighter for the landing page's editor mock, in VS Code's Dark+ scopes.
 * It only needs to look right for the few lines people type there, not to parse TypeScript.
 */
export type TokenKind =
  | "comment"
  | "string"
  | "number"
  | "keyword"
  | "storage"
  | "type"
  | "function"
  | "variable"
  | "plain";

export type Token = { kind: TokenKind; text: string };

/** Control flow and modules: purple in Dark+. */
const KEYWORDS = new Set([
  "if",
  "else",
  "for",
  "while",
  "do",
  "return",
  "break",
  "continue",
  "switch",
  "case",
  "default",
  "throw",
  "try",
  "catch",
  "finally",
  "export",
  "import",
  "from",
  "await",
  "yield",
]);
/** Declarations and operators-as-words: blue in Dark+. */
const STORAGE = new Set([
  "function",
  "const",
  "let",
  "var",
  "of",
  "in",
  "new",
  "class",
  "type",
  "interface",
  "enum",
  "async",
  "typeof",
  "instanceof",
  "extends",
  "true",
  "false",
  "null",
  "undefined",
  "this",
]);
const TYPES = new Set(["string", "number", "boolean", "void", "never", "unknown", "any", "object"]);

const PATTERN =
  /(\/\/[^\n]*)|("(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?|`(?:[^`\\]|\\.)*`?)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_$][\w$]*)/g;

export function highlight(code: string): Token[] {
  const tokens: Token[] = [];
  let last = 0;
  for (const m of code.matchAll(PATTERN)) {
    const index = m.index ?? 0;
    if (index > last) tokens.push({ kind: "plain", text: code.slice(last, index) });
    const [text, comment, string, number, word] = m;
    let kind: TokenKind = "plain";
    if (comment) kind = "comment";
    else if (string) kind = "string";
    else if (number) kind = "number";
    else if (word) {
      if (KEYWORDS.has(word)) kind = "keyword";
      else if (STORAGE.has(word)) kind = "storage";
      else if (TYPES.has(word)) kind = "type";
      else if (/^\s*\(/.test(code.slice(index + word.length))) kind = "function";
      else kind = "variable";
    }
    tokens.push({ kind, text });
    last = index + text.length;
  }
  if (last < code.length) tokens.push({ kind: "plain", text: code.slice(last) });
  return tokens;
}
