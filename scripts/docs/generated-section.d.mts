// Types for generated-section.mjs, which apps/api/scripts/gen-api-docs.ts imports.
export function replaceSection(doc: string, name: string, body: string): string;
export function formatMarkdown(text: string, file: string, root: string): string;
export function updateDoc(options: {
  file: string;
  root: string;
  sections: Record<string, string>;
  check: boolean;
  format?: (text: string, file: string, root: string) => string;
}): boolean;
