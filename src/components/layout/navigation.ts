import { Clapperboard, Download, House, Music, Settings, Tv } from "lucide-react";

export const NAVIGATION = [
  { to: "/", icon: House, label: "nav.home" },
  { to: "/movies", icon: Clapperboard, label: "nav.movies" },
  { to: "/tv", icon: Tv, label: "nav.tvShows" },
  { to: "/music", icon: Music, label: "nav.music" },
  { to: "/downloads", icon: Download, label: "nav.downloads" },
  { to: "/settings", icon: Settings, label: "nav.settings" },
] as const;
