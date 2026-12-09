import { Cast, LogOut, MonitorPlay } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useCastStore } from "@/lib/store/castStore";
import { DevicePicker } from "./DevicePicker";

/** Header button: connect to a television, or manage the connection. */
export function CastMenu() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const device = useCastStore((s) => s.device);
  const hasMedia = useCastStore((s) => !!s.media);
  const [picking, setPicking] = useState(false);

  if (!device) {
    return (
      <>
        <Button
          variant="ghost"
          size="icon-lg"
          aria-label={t("cast.connect")}
          title={t("cast.connect")}
          onClick={() => setPicking(true)}
        >
          <Cast />
        </Button>
        {picking && (
          <DevicePicker
            onClose={() => setPicking(false)}
            onPick={(chosen) => {
              useCastStore.getState().connect(chosen);
              setPicking(false);
            }}
          />
        )}
      </>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="secondary" size="lg">
          <Cast className="text-primary-hover" />
          {device.name}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuLabel>{t("cast.connected", { name: device.name })}</DropdownMenuLabel>
        {hasMedia && (
          <DropdownMenuItem onSelect={() => navigate("/remote")}>
            <MonitorPlay />
            {t("cast.remote")}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => useCastStore.getState().disconnect()}>
          <LogOut />
          {t("cast.disconnect")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
