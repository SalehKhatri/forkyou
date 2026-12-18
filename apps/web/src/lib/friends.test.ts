import { describe, expect, it } from "vitest";
import { friendLinkLine, friendStatusLine } from "./friends";

describe("friendStatusLine", () => {
  it("says where you stand after each step", () => {
    expect(friendStatusLine("ada", "outgoing")).toBe("Request sent to ada.");
    expect(friendStatusLine("ada", "friends")).toBe("You and ada are friends.");
    expect(friendStatusLine("ada", "none")).toBe("No request between you and ada now.");
  });
});

describe("friendLinkLine", () => {
  it("doesn't name anyone before you sign in", () => {
    expect(friendLinkLine(null, "none")).toEqual({
      mood: "happy",
      text: "Sign in and I'll tell you who it is.",
    });
  });

  it("names the link's owner once you're signed in", () => {
    expect(friendLinkLine("eve", "none")).toEqual({
      mood: "happy",
      text: "eve wants to race you.",
    });
  });

  it("celebrates when you're friends", () => {
    expect(friendLinkLine("eve", "friends")).toEqual({
      mood: "party",
      text: "You and eve are friends. See you on the board.",
    });
  });
});
