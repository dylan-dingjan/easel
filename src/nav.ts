import type { IconName } from "./kit";

/**
 * The destinations of the app. Items marked `primary` sit in the bottom tab bar
 * on phones; the rest are behind "More".
 */
export interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  end?: boolean;
  primary?: boolean;
  body: string;
}

export const NAV: NavItem[] = [
  { to: "/designs", label: "Designs", icon: "grid", end: true, primary: true, body: "All your designs and folders." },
  { to: "/quick", label: "Quick post", icon: "camera", primary: true, body: "Drop in a photo, fill in the text, share." },
  { to: "/new", label: "New design", icon: "plus", body: "Pick a size or open a file." },
  { to: "/templates", label: "Templates", icon: "file", primary: true, body: "Start from an existing design." },
  { to: "/brand", label: "Brand kits", icon: "star", primary: true, body: "Logos, colours and fonts, for every brand you work for." },
  { to: "/media", label: "Media", icon: "image", body: "Photos, video and audio you uploaded." },
  { to: "/trash", label: "Trash", icon: "trash", body: "Deleted designs, recoverable for fourteen days." },
];

export const MORE: NavItem = { to: "/more", label: "More", icon: "menu", body: "New design, media and trash." };
export const SECONDARY = NAV.filter((n) => !n.primary);
