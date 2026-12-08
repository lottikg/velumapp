import { describe, expect, it } from "vitest";
import { parseFilters } from "./filters";

const parse = (query: string) => parseFilters(new URLSearchParams(query));

describe("library filters in the URL", () => {
  it("defaults to alphabetical order", () => {
    expect(parse("")).toMatchObject({ sort: "name", descending: false });
  });

  it("uses the natural direction of each criterion", () => {
    expect(parse("sort=rating").descending).toBe(true);
    expect(parse("sort=rating&order=asc").descending).toBe(false);
  });

  it("ignores invalid values", () => {
    expect(parse("sort=x&year=abc&rating=-1")).toMatchObject({
      sort: "name",
      year: undefined,
      minRating: undefined,
    });
  });
});
