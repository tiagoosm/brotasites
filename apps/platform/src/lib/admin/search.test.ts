import { describe, expect, it } from "vitest";
import { searchTerm } from "./search";

describe("search term", () => {
  it("needs at least 2 characters", () => {
    expect(searchTerm("a")).toBeNull();
    expect(searchTerm("   ")).toBeNull();
    expect(searchTerm("")).toBeNull();
  });

  it("keeps only what is safe inside a PostgREST filter", () => {
    expect(searchTerm("Padaria%,(")).toBe("padaria");
    expect(searchTerm("  Zé do Pão ")).toBe("zé do pão");
    expect(searchTerm("ze@x.com")).toBe("ze@x.com");
    expect(searchTerm("*)")).toBeNull();
  });

  it("caps the length", () => {
    expect(searchTerm("a".repeat(200))?.length).toBe(80);
  });
});
