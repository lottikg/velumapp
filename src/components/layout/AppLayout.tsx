import { Suspense } from "react";
import { Outlet, useLocation } from "react-router";
import { CastBar } from "@/components/cast/CastBar";
import { MusicBar } from "@/components/music/MusicBar";
import { UpdateNotice } from "@/components/update/UpdateNotice";
import { useScrollRestoration } from "@/hooks/useScrollRestoration";
import { useSyncProgress } from "@/hooks/useSyncProgress";
import { useAuthStore } from "@/lib/store/authStore";
import { Header } from "./Header";
import { PageTransition } from "./PageTransition";
import { Sidebar } from "./Sidebar";

export function AppLayout() {
  const { pathname } = useLocation();
  const userId = useAuthStore((s) => s.user?.id);
  const scroll = useScrollRestoration<HTMLElement>();
  useSyncProgress();
  return (
    <div className="flex h-full">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header />
        <UpdateNotice />
        <main {...scroll} className="flex-1 overflow-y-auto p-6">
          {/* Remount on route or user change so no state leaks between them. */}
          <PageTransition key={`${userId}:${pathname}`} className="min-h-full">
            {/* Keeps the sidebar in place while a screen loads. */}
            <Suspense fallback={null}>
              <Outlet />
            </Suspense>
          </PageTransition>
        </main>
        <CastBar />
        <MusicBar />
      </div>
    </div>
  );
}
