import { describe, expect, it } from "vitest";
import { friendEventDataSchema } from "./friends.js";

describe("friendEventDataSchema", () => {
  it("reads who and their avatar, and an event from an older server without one", () => {
    expect(
      friendEventDataSchema.parse({ username: "ada", avatarUrl: "https://a.example/1" }),
    ).toEqual({ username: "ada", avatarUrl: "https://a.example/1" });
    expect(friendEventDataSchema.parse({ username: "ada" })).toEqual({
      username: "ada",
      avatarUrl: null,
    });
  });
});
