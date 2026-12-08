import { Outlet, useLocation } from "react-router";
import { useAuthStore } from "@/lib/store/authStore";
import { Header } from "./Header";
import { PageTransition } from "./PageTransition";
import { Sidebar } from "./Sidebar";

export function AppLayout() {
  const { pathname } = useLocation();
  const userId = useAuthStore((s) => s.user?.id);
  return (
    <div className="flex h-full">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header />
        <main className="flex-1 overflow-y-auto p-6">
          {/* Remount on route or user change so no state leaks between them. */}
          <PageTransition key={`${userId}:${pathname}`} className="h-full">
            <Outlet />
          </PageTransition>
        </main>
      </div>
    </div>
  );
}
