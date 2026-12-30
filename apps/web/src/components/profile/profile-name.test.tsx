// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ProfileName } from "./profile-name";

afterEach(cleanup);

describe("ProfileName", () => {
  it("heads with the display name and keeps the username with it", () => {
    render(<ProfileName username="ada" displayName="עדה" className="" />);

    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading.textContent).toBe("עדה, @ada");
    expect(heading.querySelector("bdi")?.textContent).toBe("עדה");
    expect(screen.getByText("@ada", { selector: "p" })).toBeDefined();
  });

  it("is the username alone without one", () => {
    render(<ProfileName username="ada" displayName={null} className="" />);

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("ada");
    expect(screen.queryByText("@ada")).toBeNull();
  });
});
