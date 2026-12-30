import {
  Activity,
  Droplets,
  FlaskConical,
  Map as MapIcon,
  MessageCircle,
  Radio,
  SlidersHorizontal,
  Waves,
} from "lucide-react";

export const NAV = [
  { to: "/command-centre", label: "Command Centre", icon: Radio },
  { to: "/aquifer-intelligence", label: "Aquifer Intelligence", icon: MapIcon },
  { to: "/forecast-lab", label: "Forecast Lab", icon: Activity },
  { to: "/stress-intelligence", label: "Stress Intelligence", icon: Waves },
  { to: "/scenario-simulator", label: "Scenario Simulator", icon: SlidersHorizontal },
  { to: "/extraction-optimiser", label: "Extraction Optimiser", icon: Droplets },
  { to: "/research-observatory", label: "Research Observatory", icon: FlaskConical },
  { to: "/assistant", label: "AI Assistant", icon: MessageCircle },
] as const;

export type DashboardPath = (typeof NAV)[number]["to"];

export const DASHBOARD_PATHS = new Set<string>(NAV.map((item) => item.to));
