import { describe, expect, it } from "vitest";
import { calculator } from "@/lib/gemini/tools";

describe("calculator power", () => {
  it("evaluates 5^2", () => {
    expect(calculator("5^2").result).toBe(25);
  });

  it("evaluates 5**2 by coercing to ^", () => {
    expect(calculator("5**2").result).toBe(25);
  });

  it("evaluates expressions with units stripped", () => {
    expect(calculator("5^2 m").result).toBe(25);
  });
});
