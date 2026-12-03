// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Checkbox, Select, Switch, TextArea, TextField } from "./form";

afterEach(cleanup);

describe("TextField", () => {
  it("is named by its label", () => {
    render(<TextField label="Key name" />);

    expect(screen.getByRole("textbox", { name: "Key name" })).toBeDefined();
  });

  it("reads its hint out with the field", () => {
    render(<TextField label="Key name" hint="Up to 64 characters." />);
    const input = screen.getByRole("textbox", { name: "Key name" });

    const note = document.getElementById(input.getAttribute("aria-describedby") ?? "");

    expect(note?.textContent).toBe("Up to 64 characters.");
    expect(input.hasAttribute("aria-invalid")).toBe(false);
  });

  it("shows the error instead of the hint and marks the field invalid", () => {
    render(<TextField label="Username" hint="Your GitHub name." error="Type a GitHub username." />);
    const input = screen.getByRole("textbox", { name: "Username" });

    const note = document.getElementById(input.getAttribute("aria-describedby") ?? "");

    expect(note?.textContent).toBe("Type a GitHub username.");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(screen.queryByText("Your GitHub name.")).toBeNull();
  });

  it("has no description when there's no hint or error", () => {
    render(<TextField label="Key name" />);

    expect(screen.getByRole("textbox").hasAttribute("aria-describedby")).toBe(false);
  });

  it("keeps an id passed in", () => {
    render(<TextField id="key-name" label="Key name" />);

    expect(screen.getByLabelText("Key name").id).toBe("key-name");
  });
});

describe("TextArea and Select", () => {
  it("are named by their labels", () => {
    render(
      <>
        <TextArea label="Reason" />
        <Select label="Time window" defaultValue="week">
          <option value="day">Today</option>
          <option value="week">This week</option>
        </Select>
      </>,
    );

    expect(screen.getByRole("textbox", { name: "Reason" })).toBeDefined();
    expect((screen.getByRole("combobox", { name: "Time window" }) as HTMLSelectElement).value).toBe(
      "week",
    );
  });
});

describe("Checkbox", () => {
  it("is named by its label and toggles when the label is clicked", () => {
    render(<Checkbox label="Show the reason to them" />);
    const box = screen.getByRole("checkbox", {
      name: "Show the reason to them",
    }) as HTMLInputElement;

    fireEvent.click(screen.getByText("Show the reason to them"));

    expect(box.checked).toBe(true);
  });
});

describe("Switch", () => {
  it("reports its state and asks for the opposite when pressed", () => {
    const onCheckedChange = vi.fn();
    render(<Switch checked label="Show when I'm online" onCheckedChange={onCheckedChange} />);
    const sw = screen.getByRole("switch", { name: "Show when I'm online" });

    fireEvent.click(sw);

    expect(sw.getAttribute("aria-checked")).toBe("true");
    expect(onCheckedChange).toHaveBeenCalledWith(false);
  });

  it("is described by its description", () => {
    render(
      <Switch
        checked={false}
        label="Show when I'm online"
        description="A green dot next to your name while you're coding."
        onCheckedChange={() => {}}
      />,
    );
    const sw = screen.getByRole("switch", { name: "Show when I'm online" });

    const desc = document.getElementById(sw.getAttribute("aria-describedby") ?? "");

    expect(desc?.textContent).toBe("A green dot next to your name while you're coding.");
  });

  it("does nothing when disabled", () => {
    const onCheckedChange = vi.fn();
    render(
      <Switch
        checked={false}
        disabled
        label="Show what I'm coding in"
        onCheckedChange={onCheckedChange}
      />,
    );

    fireEvent.click(screen.getByRole("switch", { name: "Show what I'm coding in" }));

    expect(onCheckedChange).not.toHaveBeenCalled();
  });
});
