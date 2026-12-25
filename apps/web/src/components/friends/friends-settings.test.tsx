// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { FriendsSettings } from "./friends-settings";

afterEach(cleanup);

describe("FriendsSettings", () => {
  it("points to the Friends page, where everything about friends lives", () => {
    render(<FriendsSettings />);

    expect(screen.getByRole("heading", { name: "Friends" })).toBeDefined();
    expect(screen.getByRole("link", { name: "Go to Friends" }).getAttribute("href")).toBe(
      "/friends",
    );
  });
});
