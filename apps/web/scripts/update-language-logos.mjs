#!/usr/bin/env node
// Copies the language logos ForkYou shows from Devicon (https://devicon.dev, MIT) into
// apps/web/public/languages/, with Devicon's licence. Only these few files are kept in the repo,
// so installing the project never downloads Devicon's 2,000+ icons. See docs/brand.md → Motifs.
//
//   node apps/web/scripts/update-language-logos.mjs
//
// To add a logo: add it to LOGOS below, point a language at it in apps/web/src/lib/languages.ts,
// and run this. To update Devicon, change VERSION and run this.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const VERSION = "2.18.0";

/** Our file name (public/languages/<name>.svg) → the file in Devicon's icons/ folder. */
const LOGOS = {
  astro: "astro/astro-original.svg",
  bash: "bash/bash-original.svg",
  c: "c/c-original.svg",
  clojure: "clojure/clojure-original.svg",
  cplusplus: "cplusplus/cplusplus-original.svg",
  csharp: "csharp/csharp-original.svg",
  css3: "css3/css3-original.svg",
  dart: "dart/dart-original.svg",
  docker: "docker/docker-original.svg",
  elixir: "elixir/elixir-original.svg",
  erlang: "erlang/erlang-original.svg",
  fsharp: "fsharp/fsharp-original.svg",
  go: "go/go-original.svg",
  graphql: "graphql/graphql-plain.svg",
  groovy: "groovy/groovy-original.svg",
  haskell: "haskell/haskell-original.svg",
  html5: "html5/html5-original.svg",
  java: "java/java-original.svg",
  javascript: "javascript/javascript-original.svg",
  json: "json/json-original.svg",
  julia: "julia/julia-original.svg",
  kotlin: "kotlin/kotlin-original.svg",
  latex: "latex/latex-original.svg",
  lua: "lua/lua-original.svg",
  markdown: "markdown/markdown-original.svg",
  nixos: "nixos/nixos-original.svg",
  objectivec: "objectivec/objectivec-plain.svg",
  ocaml: "ocaml/ocaml-original.svg",
  perl: "perl/perl-original.svg",
  php: "php/php-original.svg",
  powershell: "powershell/powershell-original.svg",
  prisma: "prisma/prisma-original.svg",
  python: "python/python-original.svg",
  r: "r/r-original.svg",
  react: "react/react-original.svg",
  ruby: "ruby/ruby-original.svg",
  rust: "rust/rust-original.svg",
  sass: "sass/sass-original.svg",
  scala: "scala/scala-original.svg",
  solidity: "solidity/solidity-original.svg",
  svelte: "svelte/svelte-original.svg",
  swift: "swift/swift-original.svg",
  terraform: "terraform/terraform-original.svg",
  toml: "toml/toml-original.svg",
  typescript: "typescript/typescript-original.svg",
  vim: "vim/vim-original.svg",
  vuejs: "vuejs/vuejs-original.svg",
  xml: "xml/xml-original.svg",
  yaml: "yaml/yaml-original.svg",
  zig: "zig/zig-original.svg",
};

const out = fileURLToPath(new URL("../public/languages/", import.meta.url));
const work = mkdtempSync(join(tmpdir(), "devicon-"));

try {
  console.error(`Downloading devicon@${VERSION}…`);
  execFileSync("npm", ["pack", `devicon@${VERSION}`, "--silent"], { cwd: work, stdio: "ignore" });
  const tarball = readdirSync(work).find((f) => f.endsWith(".tgz"));
  if (!tarball) throw new Error("npm pack produced no tarball");
  execFileSync("tar", ["xzf", tarball], { cwd: work });

  // Start from an empty folder, so logos removed from LOGOS don't linger.
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const [name, source] of Object.entries(LOGOS)) {
    copyFileSync(join(work, "package", "icons", source), join(out, `${name}.svg`));
  }
  copyFileSync(join(work, "package", "LICENSE"), join(out, "LICENSE"));
  console.error(`Copied ${Object.keys(LOGOS).length} logos and the licence to ${out}`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
