// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { forgetAccount, lastAccount, rememberAccount } from "./last-account";

afterEach(() => window.localStorage.clear());

const stored = (value: string) => window.localStorage.setItem("fy-last-account", value);

describe("last account", () => {
  it("remembers and forgets the last account signed in on this browser", () => {
    rememberAccount({ username: "ada", avatarUrl: "https://a.example/ada.png" });
    expect(lastAccount()).toEqual({ username: "ada", avatarUrl: "https://a.example/ada.png" });

    forgetAccount();
    expect(lastAccount()).toBeNull();
  });

  it("ignores a stored value that isn't a GitHub username, or isn't JSON", () => {
    for (const value of [
      "{",
      "null",
      "{}",
      '{"username":""}',
      '{"username":7}',
      '{"username":"a b"}',
    ]) {
      stored(value);
      expect(lastAccount()).toBeNull();
    }
  });

  it("drops an avatar that isn't a secure web address, keeping the name", () => {
    stored(JSON.stringify({ username: "ada", avatarUrl: "javascript:alert(1)" }));

    expect(lastAccount()).toEqual({ username: "ada", avatarUrl: null });
  });
});
