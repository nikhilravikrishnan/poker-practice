import { describe, test, expect } from "bun:test";
import { parseHash } from "../src/router";

describe("router.parseHash", () => {
  test("empty hash → home", () => {
    expect(parseHash("")).toBe("home");
    expect(parseHash("#")).toBe("home");
  });
  test("known routes parse", () => {
    expect(parseHash("#preflop")).toBe("preflop");
    expect(parseHash("#pot-odds")).toBe("pot-odds");
    expect(parseHash("#outs")).toBe("outs");
    expect(parseHash("#hand-ranking")).toBe("hand-ranking");
    expect(parseHash("#ranges")).toBe("ranges");
    expect(parseHash("#settings")).toBe("settings");
  });
  test("unknown route → home (404 fallback)", () => {
    expect(parseHash("#nonsense")).toBe("home");
  });
  test("query string ignored", () => {
    expect(parseHash("#preflop?seed=abc&q=12")).toBe("preflop");
  });
  test("leading #/ tolerated", () => {
    expect(parseHash("#/preflop")).toBe("preflop");
  });
});
