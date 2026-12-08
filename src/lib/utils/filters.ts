import { SORTS, type Filters, type Sort } from "@/lib/jellyfin/items";

const positive = (value: string | null) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : undefined;
};

/** Reads library filters from the URL, ignoring invalid values. */
export function parseFilters(params: URLSearchParams): Filters {
  const requested = params.get("sort") as Sort | null;
  const sort = requested && SORTS.includes(requested) ? requested : "name";
  const order = params.get("order");
  return {
    sort,
    // Names read A to Z; years, ratings and dates are best newest/highest first.
    descending: order ? order === "desc" : sort !== "name",
    genre: params.get("genre") ?? undefined,
    year: positive(params.get("year")),
    minRating: positive(params.get("rating")),
  };
}
