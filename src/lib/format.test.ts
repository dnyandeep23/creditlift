import { describe, expect, it } from "vitest";
import { caretFor, formatNumber, groupIndian, normalizeInput } from "./format";

describe("number formatting", () => {
  it("groups digits the Indian way", () => {
    expect(groupIndian("150000")).toBe("1,50,000");
    expect(groupIndian("12345678")).toBe("1,23,45,678");
    expect(groupIndian("999")).toBe("999");
  });
  it("formats stored numbers", () => {
    expect(formatNumber(0)).toBe("0");
    expect(formatNumber(2500000)).toBe("25,00,000");
    expect(formatNumber(8.5)).toBe("8.5");
  });
  it("removes leading zeros and adds commas while typing", () => {
    expect(normalizeInput("05", 2)).toEqual({ display: "5", value: 5 });
    expect(normalizeInput("1500000", 2).display).toBe("15,00,000");
    expect(normalizeInput("12,34,5", 0).value).toBe(12345);
  });
  it("handles decimals and empty input", () => {
    expect(normalizeInput(".", 2)).toEqual({ display: "0.", value: 0 });
    expect(normalizeInput("8.256", 2).display).toBe("8.25");
    expect(normalizeInput("8.5.1", 2).display).toBe("8.51");
    expect(normalizeInput("", 2).value).toBeNaN();
    expect(normalizeInput("abc", 2).display).toBe("");
  });
  it("keeps the caret after the same digit", () => {
    expect(caretFor("1,50,000", 3)).toBe(4);
    expect(caretFor("1,50,000", 0)).toBe(0);
  });
});
