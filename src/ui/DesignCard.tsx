import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Icon } from "../kit";
import type { PageData } from "@/lib/types";
import { thumbnailOf, readDesign, type DesignSummary } from "../data/designs";
import { retentionLabel } from "../data/retention";

// Pulls in the drawing library, so only load it when a card needs it.
const DesignPreview = lazy(() => import("@/components/design-preview").then((m) => ({ default: m.DesignPreview })));

const day = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" });
const time = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });
export function relativeTime(at: number): string {
  const d = new Date(at);
  return d.toDateString() === new Date().toDateString() ? `Today ${time.format(d)}` : day.format(d);
}

/**
 * The thumbnail only loads once the card scrolls into view. The editor stores one on
 * save; an import or template that hasn't been opened yet has none, so then we draw
 * the first page ourselves.
 */
export function ThumbnailImage({ o }: { o: DesignSummary }) {
  const el = useRef<HTMLDivElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [page, setPage] = useState<PageData | null>(null);
  useEffect(() => {
    let alive = true;
    const observer = new IntersectionObserver(([e]) => {
      if (!e?.isIntersecting) return;
      observer.disconnect();
      void (async () => {
        const b = await thumbnailOf(o.id, o.updatedAt);
        if (!alive) return;
        setSrc(b);
        if (b) { setPage(null); return; }
        const first = (await readDesign(o.id))?.pages[0];
        if (!first || !alive) return;
        const { ensureDocumentFonts } = await import("@/lib/fonts/loader");
        await ensureDocumentFonts([first]);
        if (alive) setPage(first);
      })().catch(() => undefined);
    }, { rootMargin: "300px" });
    if (el.current) observer.observe(el.current);
    return () => { alive = false; observer.disconnect(); };
  }, [o.id, o.updatedAt]);
  return (
    <div ref={el} className="cm-card__box">
      <div className="cm-card__image cv" style={{ aspectRatio: `${o.width} / ${o.height}`, ...(o.width > o.height ? { width: "100%" } : { height: "100%" }), backgroundImage: src ? `url("${src}")` : undefined }}>
        {!src && page && <Suspense fallback={null}><span className="cm-preview"><DesignPreview page={page} width={o.width} height={o.height} /></span></Suspense>}
      </div>
    </div>
  );
}

export function DesignCard({ o, menu, to }: { o: DesignSummary; menu: ReactNode; to?: string }) {
  const t = retentionLabel(o, o.updatedAt);
  const content = (
    <>
      <ThumbnailImage o={o} />
      {o.favorite && <span className="cm-card__star" title="Favorite"><Icon name="star" size={14} /></span>}
      {o.pageCount > 1 && <span className="cm-card__count">{o.pageCount}</span>}
    </>
  );
  return (
    <article className="cm-card">
      {to ? <Link to={to} className="cm-card__link" aria-label={`Open ${o.name}`}>{content}</Link> : <div className="cm-card__link">{content}</div>}
      <div className="cm-card__foot">
        <div className="cm-card__text"><p className="cm-card__name">{o.name}</p><p className="cm-card__meta">{relativeTime(o.updatedAt)}</p><p className="cm-card__meta" data-soon={t.soon || undefined}>{t.text}</p></div>
        {menu}
      </div>
    </article>
  );
}
