/**
 * What we know about each VS Code language id: its display name, and its official logo from
 * Devicon (a file in public/languages/, copied by scripts/update-language-logos.mjs). Ids not
 * listed here show the raw id and a neutral icon.
 */
type Language = {
  name: string;
  /** public/languages/<logo>.svg. Missing for languages without a fitting official logo. */
  logo?: string;
  /** The logo is mostly black, so it's inverted on dark LED panels to stay visible. */
  dark?: boolean;
};

const LANGUAGES: Record<string, Language> = {
  astro: { name: "Astro", logo: "astro" },
  c: { name: "C", logo: "c" },
  clojure: { name: "Clojure", logo: "clojure" },
  cpp: { name: "C++", logo: "cplusplus" },
  csharp: { name: "C#", logo: "csharp" },
  css: { name: "CSS", logo: "css3" },
  dart: { name: "Dart", logo: "dart" },
  dockerfile: { name: "Dockerfile", logo: "docker" },
  elixir: { name: "Elixir", logo: "elixir" },
  erlang: { name: "Erlang", logo: "erlang" },
  fsharp: { name: "F#", logo: "fsharp" },
  go: { name: "Go", logo: "go" },
  graphql: { name: "GraphQL", logo: "graphql" },
  groovy: { name: "Groovy", logo: "groovy" },
  haskell: { name: "Haskell", logo: "haskell" },
  html: { name: "HTML", logo: "html5" },
  java: { name: "Java", logo: "java" },
  javascript: { name: "JavaScript", logo: "javascript" },
  javascriptreact: { name: "JSX", logo: "react" },
  json: { name: "JSON", logo: "json" },
  julia: { name: "Julia", logo: "julia" },
  kotlin: { name: "Kotlin", logo: "kotlin" },
  latex: { name: "LaTeX", logo: "latex", dark: true },
  less: { name: "Less" },
  lua: { name: "Lua", logo: "lua" },
  markdown: { name: "Markdown", logo: "markdown", dark: true },
  nix: { name: "Nix", logo: "nixos" },
  "objective-c": { name: "Objective-C", logo: "objectivec" },
  ocaml: { name: "OCaml", logo: "ocaml" },
  perl: { name: "Perl", logo: "perl" },
  php: { name: "PHP", logo: "php" },
  powershell: { name: "PowerShell", logo: "powershell" },
  prisma: { name: "Prisma", logo: "prisma", dark: true },
  python: { name: "Python", logo: "python" },
  r: { name: "R", logo: "r" },
  ruby: { name: "Ruby", logo: "ruby" },
  rust: { name: "Rust", logo: "rust", dark: true },
  sass: { name: "Sass", logo: "sass" },
  scala: { name: "Scala", logo: "scala" },
  scss: { name: "SCSS", logo: "sass" },
  shellscript: { name: "Shell", logo: "bash" },
  solidity: { name: "Solidity", logo: "solidity", dark: true },
  // SQL has no vendor-neutral logo; a database's logo would claim which one you use.
  sql: { name: "SQL" },
  svelte: { name: "Svelte", logo: "svelte" },
  swift: { name: "Swift", logo: "swift" },
  terraform: { name: "Terraform", logo: "terraform" },
  toml: { name: "TOML", logo: "toml" },
  typescript: { name: "TypeScript", logo: "typescript" },
  typescriptreact: { name: "TSX", logo: "react" },
  viml: { name: "Vim script", logo: "vim" },
  vue: { name: "Vue", logo: "vuejs" },
  xml: { name: "XML", logo: "xml" },
  yaml: { name: "YAML", logo: "yaml" },
  zig: { name: "Zig", logo: "zig" },
};

/** "typescriptreact" → "TSX"; ids we don't list show as they are; a missing language as "—". */
export function languageName(id: string | null | undefined): string {
  if (!id) return "—";
  return LANGUAGES[id]?.name ?? id;
}

/** The logo to show for a language, or null for the neutral icon. */
export function languageLogo(id: string | null | undefined): { src: string; dark: boolean } | null {
  const logo = id ? LANGUAGES[id]?.logo : undefined;
  if (!logo) return null;
  return { src: `/languages/${logo}.svg`, dark: Boolean(id && LANGUAGES[id]?.dark) };
}

/** Every logo file the table points at, for the test that checks they exist. */
export function logoFiles(): string[] {
  return [...new Set(Object.values(LANGUAGES).flatMap((l) => (l.logo ? [l.logo] : [])))];
}

/** The first `max` languages, and how many more there are ("+3"). */
export function topLanguages<T>(languages: T[], max = 4): { shown: T[]; more: number } {
  return { shown: languages.slice(0, max), more: Math.max(0, languages.length - max) };
}
