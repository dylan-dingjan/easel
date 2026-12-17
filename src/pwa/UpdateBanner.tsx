/** A small strip at the bottom of the screen when a new version of Easel is ready. */
import { Button, Icon } from "../kit";
import { useAppUpdate } from "./useAppUpdate";
import "./update.css";

export function UpdateBanner() {
  const { available, install } = useAppUpdate();
  if (!available) return null;
  return (
    <div className="pwa-update" role="status" aria-live="polite">
      <Icon name="refresh" size={18} />
      <span className="pwa-update__text">A new version of Easel is ready.</span>
      <Button variant="primary" onClick={install}>Update now</Button>
    </div>
  );
}
