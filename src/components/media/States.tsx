import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { ErrorAlert } from "@/components/ErrorAlert";
import type { AppError } from "@/lib/utils/errors";

export function Loading() {
  const { t } = useTranslation();
  return (
    <p role="status" className="py-8 text-center text-muted-foreground">
      {t("common.loading")}
    </p>
  );
}

export function Empty({ message }: { message: string }) {
  return <p className="py-8 text-center text-muted-foreground">{message}</p>;
}

/** Error with retry, spinner, or the content, in that order of precedence. */
export function QueryState<T>({
  query,
  children,
}: {
  query: { data: T | undefined; error: AppError | null; retry: () => void };
  children: (data: T) => React.ReactNode;
}) {
  return (
    <>
      {query.error && <ErrorAlert error={query.error} onRetry={query.retry} />}
      {query.data !== undefined ? children(query.data) : !query.error && <Loading />}
    </>
  );
}

/** Calls `onReach` whenever this marker scrolls near the visible area. */
export function ScrollSentinel({ onReach }: { onReach: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const latest = useRef(onReach);
  latest.current = onReach;

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && latest.current(),
      // The margin only applies to the root, so it must be the scroll area.
      { root: ref.current!.closest("main"), rootMargin: "600px" },
    );
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);

  return <div ref={ref} className="h-px" />;
}
