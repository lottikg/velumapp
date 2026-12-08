import { useTranslation } from "react-i18next";
import { ErrorAlert } from "@/components/ErrorAlert";
import type { usePagedQuery } from "@/hooks/useQuery";
import { MediaGrid, MediaList } from "./MediaGrid";
import { Empty, Loading, ScrollSentinel } from "./States";

export function PagedMedia({
  query,
  view = "grid",
}: {
  query: ReturnType<typeof usePagedQuery>;
  view?: "grid" | "list";
}) {
  const { t } = useTranslation();
  const { items, error, hasMore, loadMore } = query;
  const List = view === "grid" ? MediaGrid : MediaList;

  return (
    <div className="flex flex-col gap-4">
      {items && <List items={items} />}
      {items?.length === 0 && <Empty message={t("library.empty")} />}
      {error ? (
        <ErrorAlert error={error} onRetry={loadMore} />
      ) : (
        hasMore && (
          <>
            {/* Remounted after each page, so a tall screen keeps filling. */}
            <ScrollSentinel key={items?.length ?? 0} onReach={loadMore} />
            <Loading />
          </>
        )
      )}
    </div>
  );
}
