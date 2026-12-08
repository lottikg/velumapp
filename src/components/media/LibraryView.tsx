import { ArrowDownWideNarrow, ArrowUpNarrowWide, LayoutGrid, List } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { usePagedQuery, useQuery } from "@/hooks/useQuery";
import { fetchFilterOptions, fetchLibrary, type LibraryKind } from "@/lib/jellyfin/items";
import { useUiStore } from "@/lib/store/uiStore";
import { parseFilters } from "@/lib/utils/filters";
import { PagedMedia } from "./PagedMedia";

const ANY = "any";
const RATINGS = [9, 8, 7, 6, 5];

function FilterSelect({
  label,
  value,
  options,
  onChange,
  allowAny = true,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  allowAny?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label}>
        <span className="text-muted-foreground">{label}:</span>
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" className="max-h-80">
        {allowAny && <SelectItem value={ANY}>{t("library.any")}</SelectItem>}
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Sortable, filterable library listing. Filters live in the URL. */
export function LibraryView({ kind }: { kind: LibraryKind }) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const view = useUiStore((s) => s.libraryView);
  const setView = useUiStore((s) => s.setLibraryView);
  const filters = parseFilters(params);

  const options = useQuery(`filters|${kind}`, (context) => fetchFilterOptions(context, kind));
  const items = usePagedQuery(`${kind}|${JSON.stringify(filters)}`, (context, start, limit) =>
    fetchLibrary(context, kind, filters, start, limit),
  );

  const set = (name: string, value: string | null) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value === null || value === ANY) next.delete(name);
        else next.set(name, value);
        return next;
      },
      { replace: true },
    );

  const directionLabel = t(filters.descending ? "library.descending" : "library.ascending");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect
          label={t("library.sort")}
          value={filters.sort}
          allowAny={false}
          options={[
            { value: "name", label: t("library.sortName") },
            { value: "year", label: t("library.sortYear") },
            { value: "rating", label: t("library.sortRating") },
            { value: "added", label: t("library.sortAdded") },
          ]}
          onChange={(value) =>
            setParams(
              (current) => {
                const next = new URLSearchParams(current);
                next.set("sort", value);
                // Each criterion has its own natural direction.
                next.delete("order");
                return next;
              },
              { replace: true },
            )
          }
        />
        <Button
          variant="outline"
          size="icon"
          aria-label={directionLabel}
          title={directionLabel}
          onClick={() => set("order", filters.descending ? "asc" : "desc")}
        >
          {filters.descending ? <ArrowDownWideNarrow /> : <ArrowUpNarrowWide />}
        </Button>
        <FilterSelect
          label={t("library.genre")}
          value={filters.genre ?? ANY}
          options={(options.data?.genres ?? []).map((g) => ({ value: g, label: g }))}
          onChange={(value) => set("genre", value)}
        />
        <FilterSelect
          label={t("library.year")}
          value={filters.year ? String(filters.year) : ANY}
          options={(options.data?.years ?? []).map((y) => ({ value: String(y), label: String(y) }))}
          onChange={(value) => set("year", value)}
        />
        <FilterSelect
          label={t("library.minRating")}
          value={filters.minRating ? String(filters.minRating) : ANY}
          options={RATINGS.map((r) => ({ value: String(r), label: `${r}+` }))}
          onChange={(value) => set("rating", value)}
        />

        <div className="ml-auto flex items-center gap-2">
          {items.total !== undefined && (
            <span className="text-sm text-muted-foreground">
              {t("library.count", { count: items.total })}
            </span>
          )}
          {(["grid", "list"] as const).map((mode) => (
            <Button
              key={mode}
              variant={view === mode ? "secondary" : "ghost"}
              size="icon"
              aria-pressed={view === mode}
              aria-label={t(`library.${mode}`)}
              title={t(`library.${mode}`)}
              onClick={() => setView(mode)}
            >
              {mode === "grid" ? <LayoutGrid /> : <List />}
            </Button>
          ))}
        </div>
      </div>

      <PagedMedia query={items} view={view} />
    </div>
  );
}
