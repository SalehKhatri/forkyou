// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button, ButtonLink } from "./button";

afterEach(cleanup);

describe("Button", () => {
  it("calls onClick when pressed", () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Save</Button>);

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("is disabled and marked busy while busy, so it can't be pressed twice", () => {
    const onClick = vi.fn();
    render(
      <Button busy onClick={onClick}>
        Saving
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Saving" });

    fireEvent.click(button);

    expect(button.hasAttribute("disabled")).toBe(true);
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(onClick).not.toHaveBeenCalled();
  });

  it("never submits a form unless it's a submit button", () => {
    const onSubmit = vi.fn((e: Event) => e.preventDefault());
    render(
      <form onSubmit={onSubmit as unknown as React.FormEventHandler}>
        <Button>Change</Button>
        <Button type="submit">Save</Button>
      </form>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("doesn't set aria-busy when it isn't busy", () => {
    render(<Button>Save</Button>);

    expect(screen.getByRole("button", { name: "Save" }).hasAttribute("aria-busy")).toBe(false);
  });
});

describe("ButtonLink", () => {
  it("renders a link to its href", () => {
    render(<ButtonLink href="/leaderboard">See the leaderboard</ButtonLink>);

    expect(screen.getByRole("link", { name: "See the leaderboard" }).getAttribute("href")).toBe(
      "/leaderboard",
    );
  });
});
