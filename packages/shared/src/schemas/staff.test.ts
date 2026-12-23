import { describe, expect, it } from "vitest";
import { staffUserSearchSchema } from "./staff.js";

describe("staffUserSearchSchema", () => {
  it("defaults to no query and 20 results", () => {
    expect(staffUserSearchSchema.parse({})).toEqual({ q: "", limit: 20 });
  });

  it("trims the query and reads the limit from a query string", () => {
    expect(staffUserSearchSchema.parse({ q: "  rook ", limit: "5" })).toEqual({
      q: "rook",
      limit: 5,
    });
  });

  it("refuses limits outside 1 to 50 and names longer than GitHub allows", () => {
    expect(staffUserSearchSchema.safeParse({ limit: "0" }).success).toBe(false);
    expect(staffUserSearchSchema.safeParse({ limit: "51" }).success).toBe(false);
    expect(staffUserSearchSchema.safeParse({ q: "x".repeat(40) }).success).toBe(false);
  });
});
