import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { MediaRow } from "@/components/media/MediaGrid";
import { Empty, QueryState } from "@/components/media/States";
import { useDebounced } from "@/hooks/useDebounced";
import { useQuery } from "@/hooks/useQuery";
import { search, SEARCH_GROUPS } from "@/lib/jellyfin/items";

function Results({ term }: { term: string }) {
  const { t } = useTranslation();
  const query = useQuery(`search|${term}`, (context) => search(context, term));
  return (
    <QueryState query={query}>
      {(results) =>
        SEARCH_GROUPS.every((group) => results[group].length === 0) ? (
          <Empty message={t("search.empty", { term })} />
        ) : (
          <div className="flex flex-col gap-8">
            {SEARCH_GROUPS.map((group) => (
              <MediaRow key={group} title={t(`search.${group}`)} items={results[group]} />
            ))}
          </div>
        )
      }
    </QueryState>
  );
}

export default function Search() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  // Wait for a pause in typing before querying the server.
  const term = useDebounced((params.get("q") ?? "").trim(), 300);
  return term ? <Results term={term} /> : <Empty message={t("search.prompt")} />;
}
