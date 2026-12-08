import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useTranslation } from "react-i18next";
import { NavLink } from "react-router";
import { ServerSwitcher } from "@/components/server/ServerSwitcher";
import { Button } from "@/components/ui/button";
import { useUiStore } from "@/lib/store/uiStore";
import { cn } from "@/lib/utils";
import { NAVIGATION } from "./navigation";

export function Sidebar() {
  const { t } = useTranslation();
  const collapsed = useUiStore((s) => s.sidebarCollapsed);
  const toggle = useUiStore((s) => s.toggleSidebar);
  const toggleLabel = t(collapsed ? "nav.expand" : "nav.collapse");

  return (
    <aside
      className={cn(
        "flex shrink-0 flex-col gap-1 border-r bg-card p-2 transition-[width] duration-200",
        collapsed ? "w-14" : "w-60",
      )}
    >
      <div className="flex h-10 items-center justify-between gap-2">
        {!collapsed && <span className="px-2 text-lg font-semibold tracking-tight">Velum</span>}
        <Button
          variant="ghost"
          size="icon-lg"
          onClick={toggle}
          aria-label={toggleLabel}
          aria-expanded={!collapsed}
          title={toggleLabel}
        >
          {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
        </Button>
      </div>

      <nav className="flex flex-1 flex-col gap-1">
        {NAVIGATION.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            aria-label={t(label)}
            title={collapsed ? t(label) : undefined}
            className={({ isActive }) =>
              cn(
                "flex h-9 items-center gap-3 rounded-lg px-2.5 text-sm font-medium transition-colors duration-150",
                isActive
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )
            }
          >
            <Icon className="size-4 shrink-0" />
            {!collapsed && <span className="truncate">{t(label)}</span>}
          </NavLink>
        ))}
      </nav>

      <ServerSwitcher collapsed={collapsed} />
    </aside>
  );
}
