/**
 * Disables pinch zoom of the page itself in Safari, so pinching on the canvas
 * zooms the design instead of the whole app. `touch-action` in the CSS covers
 * other browsers. The editor has its own zoom controls.
 */
export function disablePageZoom(): void {
  const stop = (e: Event) => e.preventDefault();
  document.addEventListener("gesturestart", stop, { passive: false });
  document.addEventListener("gesturechange", stop, { passive: false });
  document.addEventListener("gestureend", stop, { passive: false });
}
