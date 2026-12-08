import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BadgeSamples } from "./badge-samples";
import { BoardSamples } from "./board-samples";
import { ChartSamples } from "./chart-samples";
import { Showcase } from "./showcase";

export const metadata: Metadata = { title: "Components", robots: { index: false } };

/**
 * Every shared primitive in both themes, for checking changes against docs/brand.md. Only in
 * development: production answers 404.
 */
export default function ComponentsPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-5xl font-extrabold tracking-[-0.04em]">Components</h1>
        <p className="max-w-3xl text-[15px] text-muted">
          The primitives in <code className="font-mono text-sm">src/components/ui</code> the profile
          charts and the board, light and dark, with made-up data. Development only.
        </p>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Showcase theme="light" />
        <Showcase theme="dark" />
      </div>
      <ChartSamples theme="light" />
      <ChartSamples theme="dark" />
      <div className="grid gap-5 lg:grid-cols-2">
        <BoardSamples theme="light" />
        <BoardSamples theme="dark" />
      </div>
      <BadgeSamples theme="light" />
      <BadgeSamples theme="dark" />
    </div>
  );
}
