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

describe("TextArea", () => {
  it("is named by its label", () => {
    render(<TextArea label="Reason" />);

    expect(screen.getByRole("textbox", { name: "Reason" })).toBeDefined();
  });
});

const WINDOWS = [
  { value: "day", label: "Today" },
  { value: "week", label: "This week" },
];

describe("Select", () => {
  it("is a button named by its label and the current choice, not the browser's select", () => {
    render(<Select label="Time window" value="week" options={WINDOWS} onValueChange={() => {}} />);

    expect(screen.getByRole("button", { name: "Time window This week" })).toBeDefined();
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("opens a menu with the current choice checked, and says what was picked", () => {
    const picked = vi.fn();
    render(<Select label="Time window" value="week" options={WINDOWS} onValueChange={picked} />);

    fireEvent.keyDown(screen.getByRole("button", { name: "Time window This week" }), {
      key: "Enter",
    });
    expect(
      screen.getByRole("menuitemradio", { name: "This week" }).getAttribute("aria-checked"),
    ).toBe("true");
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Today" }));

    expect(picked).toHaveBeenCalledWith("day");
  });

  it("names the open menu after its label", () => {
    render(<Select label="Time window" value="week" options={WINDOWS} onValueChange={() => {}} />);

    fireEvent.keyDown(screen.getByRole("button", { name: "Time window This week" }), {
      key: "Enter",
    });

    expect(screen.getByRole("menu", { name: "Time window" })).toBeDefined();
  });

  it("doesn't report a pick of the choice already made, as a select wouldn't", () => {
    const picked = vi.fn();
    render(<Select label="Time window" value="week" options={WINDOWS} onValueChange={picked} />);

    fireEvent.keyDown(screen.getByRole("button", { name: "Time window This week" }), {
      key: "Enter",
    });
    fireEvent.click(screen.getByRole("menuitemradio", { name: "This week" }));

    expect(picked).not.toHaveBeenCalled();
  });

  it("reads its error out and marks itself invalid", () => {
    render(
      <Select
        label="Role"
        value="day"
        options={WINDOWS}
        onValueChange={() => {}}
        error="Pick a role."
      />,
    );
    const button = screen.getByRole("button", { name: "Role Today" });

    expect(button.getAttribute("aria-invalid")).toBe("true");
    expect(button.getAttribute("aria-describedby")).toBeTruthy();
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
