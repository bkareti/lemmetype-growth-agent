import { describe, expect, it } from "vitest";
import { loadFacts, parseFacts } from "../src/facts";

describe("product facts", () => {
  it("parses only F-numbered lines", () => {
    const f = parseFacts("# t\n- F01: one\n- not a fact\n- F02: two\n");
    expect([...f.keys()]).toEqual(["F01", "F02"]);
  });
  it("rejects duplicate ids", () => {
    expect(() => parseFacts("- F01: a\n- F01: b\n")).toThrow(/Duplicate/);
  });
  it("loads the real file", () => {
    const f = loadFacts();
    expect(f.size).toBeGreaterThanOrEqual(10);
    expect(f.get("F05")?.text).toMatch(/Kannada, Telugu, Hindi, Tamil or Malayalam/);
  });
});
