/**
 * Navigation items shared by the left rail and the bottom tab bar
 * (REQ-P1.1). Pure data: the icon is a name, drawn by `icons.tsx`.
 */
import type { Screen } from "../router";
import type { IconName } from "./icons";

export interface NavItem {
  screen: Screen;
  label: string;
  /** At most 8 characters, shown under the icon in the tab bar. */
  shortLabel: string;
  icon: IconName;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { screen: "diary", label: "Diary", shortLabel: "Diary", icon: "book" },
  { screen: "plan", label: "Plan", shortLabel: "Plan", icon: "plan" },
  { screen: "ghosts", label: "Ghosts", shortLabel: "Ghosts", icon: "ghost" },
  {
    screen: "evidence",
    label: "Evidence",
    shortLabel: "Evidence",
    icon: "camera",
  },
  {
    screen: "checklist",
    label: "Checklist",
    shortLabel: "Checks",
    icon: "check",
  },
  {
    screen: "settings",
    label: "Settings",
    shortLabel: "Settings",
    icon: "sliders",
  },
];

/**
 * The nav item to mark as active. While no project is loaded the landing
 * screen is shown, so no item is active.
 */
export function activeNavScreen(
  screen: Screen,
  hasProject: boolean,
): Screen | null {
  return hasProject ? screen : null;
}
