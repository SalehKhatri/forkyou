import type { ApiKey } from "@forkyou/shared";
import { describe, expect, it } from "vitest";
import { editorTips } from "./editor-tips";

const NOW = new Date("2026-12-03T12:00:00Z");

function key(name: string, lastUsedAt: string | null, createdAt = "2026-03-12T09:00:00Z"): ApiKey {
  return { id: `id-${name}`, name, prefix: "fy_abcd", lastUsedAt, createdAt };
}

describe("editorTips", () => {
  it("tells you how to start when you have no keys", () => {
    expect(editorTips([], NOW)).toEqual([
      {
        mood: "sleep",
        text: "No keys yet. Create one, then paste it in VS Code with ForkYou: Configure API Key.",
      },
    ]);
  });

  it("names the key that uploaded most recently today", () => {
    const tips = editorTips(
      [key("Home desktop", "2026-12-03T09:00:00Z"), key("Work laptop", "2026-12-03T11:56:00Z")],
      NOW,
    );

    expect(tips[0]).toEqual({ mood: "focus", text: "Work laptop uploaded 4 minutes ago." });
  });

  it("points out the oldest key that hasn't uploaded for two months", () => {
    const tips = editorTips(
      [key("Old MacBook", "2026-09-01T12:00:00Z"), key("Spare", "2026-10-01T12:00:00Z")],
      NOW,
    );

    expect(tips[0]).toEqual({
      mood: "sleep",
      text: "Old MacBook last uploaded 3 months ago. Revoke it if that machine is gone.",
    });
  });

  it("points out a key that was never used a week after it was made", () => {
    const tips = editorTips([key("Studio PC", null, "2026-11-20T12:00:00Z")], NOW);

    expect(tips[0]).toEqual({
      mood: "sleep",
      text: "Studio PC has never been used. Revoke it if you don't need it.",
    });
  });

  it("doesn't nag about a key made today that isn't set up yet", () => {
    const tips = editorTips([key("Studio PC", null, "2026-12-03T11:00:00Z")], NOW);

    expect(tips).toEqual([
      { mood: "happy", text: "One key per editor. Lose a laptop, revoke just that one." },
    ]);
  });

  it("always ends with the general advice", () => {
    const tips = editorTips([key("Work laptop", "2026-12-03T11:56:00Z")], NOW);

    expect(tips.at(-1)).toEqual({
      mood: "happy",
      text: "One key per editor. Lose a laptop, revoke just that one.",
    });
    expect(tips).toHaveLength(2);
  });
});
