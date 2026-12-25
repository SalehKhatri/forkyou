import { describe, expect, it } from "vitest";
import { friendStatusLine, privateProfileLine } from "./friends";

describe("friendStatusLine", () => {
  it("says where you stand after each step", () => {
    expect(friendStatusLine("ada", "outgoing")).toBe("Request sent to ada.");
    expect(friendStatusLine("ada", "friends")).toBe("You and ada are friends.");
    expect(friendStatusLine("ada", "none")).toBe("No request between you and ada now.");
    expect(friendStatusLine("ada", "blocked_you")).toBe("ada has blocked you.");
  });
});

describe("privateProfileLine", () => {
  it("gives the next step, since the page already says it's private", () => {
    expect(privateProfileLine("ada", "signed-out")).toEqual({
      mood: "happy",
      text: "Sign in and add ada to see their boards and streak.",
    });
    expect(privateProfileLine("ada", "none").text).toBe(
      "Friends see ada's boards, streak and badges.",
    );
    expect(privateProfileLine("ada", "outgoing").text).toBe(
      "Sent. Once ada says yes, you'll see their profile.",
    );
    expect(privateProfileLine("ada", "blocked")).toEqual({ mood: "sad", text: "You blocked ada." });
  });
});
