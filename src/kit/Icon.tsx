import {
  ArrowLeft, ArrowRight, Calendar, Camera, Check, ChevronDown, ChevronUp, Droplet, Download, File, Image, LayoutGrid,
  Menu, Palette, Pencil, Play, Plus, RefreshCw, Search, Star, Trash2, Upload, X, Blend, type LucideIcon,
} from "lucide-react";

const ICONS = {
  "arrow-left": ArrowLeft,
  "arrow-right": ArrowRight,
  calendar: Calendar,
  camera: Camera,
  check: Check,
  "chevron-down": ChevronDown,
  "chevron-up": ChevronUp,
  close: X,
  download: Download,
  droplet: Droplet,
  edit: Pencil,
  file: File,
  gradient: Blend,
  grid: LayoutGrid,
  image: Image,
  menu: Menu,
  palette: Palette,
  play: Play,
  plus: Plus,
  refresh: RefreshCw,
  search: Search,
  star: Star,
  trash: Trash2,
  upload: Upload,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;
export const ICON_NAMES = Object.keys(ICONS) as IconName[];

export interface IconProps {
  name: IconName;
  /** Defaults to 20px. */
  size?: number | string;
  className?: string;
  /** Set this when the icon carries meaning and has no text next to it. */
  label?: string;
}

export function Icon({ name, size = 20, className, label }: IconProps) {
  const Svg = ICONS[name];
  return (
    <Svg
      className={["ez-icon", className].filter(Boolean).join(" ")}
      size={size}
      strokeWidth={1.75}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    />
  );
}
