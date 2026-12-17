import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Chip, Dialog, Icon, useConfirm } from "../kit";
import { TEMPLATES, type TemplateDef } from "@/lib/templates";
import { TEMPLATE_CATEGORIES, type PageData } from "@/lib/types";
import { DesignPreview } from "@/components/design-preview";
import { ensureDocumentFonts } from "@/lib/fonts/loader";
import { createDesign } from "../data/designs";
import { customTemplates, deleteTemplate, type CustomTemplate } from "../data/templates";
import { Empty, Page } from "../ui/page";
import { Menu, MenuItem } from "../ui/menu";
import { tryOrNotify } from "../ui/notify";

type Template = Pick<TemplateDef, "name" | "width" | "height" | "pages"> & { customId?: string; slug?: string };
/** Formats the quick post screen supports. */
const QUICK_SIZES = new Map([["1080x1920", "story"], ["1080x1350", "post"], ["1080x1080", "square"]]);
const PAGE_SIZE = 24;
const CUSTOM = "custom";

/** Only draws the page once it is in view; no phone can handle hundreds at once. */
function Preview({ page, width, height }: { page: PageData; width: number; height: number }) {
  const el = useRef<HTMLSpanElement>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const k = new IntersectionObserver(([e]) => setInView(e?.isIntersecting ?? false), { rootMargin: "200px" });
    if (el.current) k.observe(el.current);
    void ensureDocumentFonts([page]);
    return () => k.disconnect();
  }, [page]);
  return (
    <span ref={el} className="cm-card__box">
      <span className="cm-card__image cv" style={{ display: "block", aspectRatio: `${width} / ${height}`, ...(width > height ? { width: "100%" } : { height: "100%" }) }}>
        {inView && <span className="cm-preview"><DesignPreview page={page} width={width} height={height} /></span>}
      </span>
    </span>
  );
}

export function Templates() {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [custom, setCustom] = useState<CustomTemplate[]>([]);
  const [category, setCategory] = useState("starters");
  const [query, setQuery] = useState("");
  const [count, setCount] = useState(PAGE_SIZE);
  const [viewing, setViewing] = useState<Template | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { void tryOrNotify(customTemplates, "Couldn't load your templates").then((l) => { if (l) setCustom(l); }); }, []);
  useEffect(() => setCount(PAGE_SIZE), [category, query]);

  const list = useMemo<Template[]>(() => {
    const q = query.trim().toLowerCase();
    const builtIn: Template[] = category === CUSTOM && !q ? [] : TEMPLATES.filter((t) => (q ? t.name.toLowerCase().includes(q) : category === "starters" ? t.slug.startsWith("easel-") : t.category === category));
    const mine = custom.filter((e) => (q ? e.name.toLowerCase().includes(q) : category === CUSTOM || e.category === category)).map((e) => ({ name: e.name, width: e.width, height: e.height, pages: e.pages, customId: e.id }));
    return [...mine, ...builtIn];
  }, [category, query, custom]);

  const use = async (t: Template, edit = false) => {
    setBusy(true);
    const pages = structuredClone(t.pages).map((p) => ({ ...p, id: `page_${crypto.randomUUID().slice(0, 8)}` }));
    const id = await tryOrNotify(() => createDesign({ name: t.name, width: t.width, height: t.height, pages: pages, templateId: edit ? t.customId : null }), "Couldn't create design");
    setBusy(false);
    if (id) navigate(`/design/${id}`);
  };

  return (
    <Page label="Create" title="Templates">
      <div className="cm-bar"><div className="cm-search"><Icon name="search" size={16} /><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search all templates" aria-label="Search all templates" /></div></div>
      <div className="cm-folders">
        {[{ id: "starters", label: "Starters" }, { id: CUSTOM, label: "Saved by you" }, ...TEMPLATE_CATEGORIES].map((c) => <Chip key={c.id} active={!query && category === c.id} onClick={() => { setQuery(""); setCategory(c.id); }}>{c.label}</Chip>)}
      </div>
      {!list.length && <Empty title={category === CUSTOM ? "No templates of your own yet" : "Nothing found"}>{category === CUSTOM && <p>In Designs, open a design's menu and choose Save as template. Photos become empty frames; you fill in the text later.</p>}</Empty>}
      <div className="cm-grid">
        {list.slice(0, count).map((t, i) => (
          <article key={t.customId ?? `${t.name}${i}`} className="cm-card">
            <button type="button" className="cm-card__link" onClick={() => setViewing(t)} aria-label={`View ${t.name}`}>
              <Preview page={t.pages[0]!} width={t.width} height={t.height} />
              {t.pages.length > 1 && <span className="cm-card__count">{t.pages.length}</span>}
            </button>
            <div className="cm-card__foot">
              <div className="cm-card__text"><p className="cm-card__name">{t.name}</p><p className="cm-card__meta">{t.width} × {t.height} px</p></div>
              {t.customId && <Menu label={`Actions for ${t.name}`}><MenuItem icon="edit" onSelect={() => void use(t, true)}>Edit</MenuItem><MenuItem icon="trash" danger onSelect={() => void (async () => {
                if (!(await confirm({ title: `Delete template ${t.name}?`, text: "Designs you made with it are kept.", danger: true }))) return;
                if (await tryOrNotify(async () => { await deleteTemplate(t.customId!); return true; }, "Couldn't delete")) setCustom((l) => l.filter((e) => e.id !== t.customId));
              })()}>Delete</MenuItem></Menu>}
            </div>
          </article>
        ))}
      </div>
      {list.length > count && <div style={{ textAlign: "center", marginTop: "var(--s6)" }}><Button onClick={() => setCount((n) => n + PAGE_SIZE)}>Show more</Button></div>}
      <Dialog open={viewing !== null} onOpenChange={(o) => { if (!o) setViewing(null); }} title={viewing?.name ?? ""} wide
        footer={<>{viewing?.pages.length === 1 && QUICK_SIZES.has(`${viewing.width}x${viewing.height}`) && <Button onClick={() => navigate(`/quick?template=${viewing.customId ?? viewing.slug}&format=${QUICK_SIZES.get(`${viewing.width}x${viewing.height}`)}`)}>Quick fill</Button>}<Button variant="primary" disabled={busy} onClick={() => viewing && void use(viewing)}>{busy ? "Working…" : "Use this template"}</Button></>}>
        {viewing && <div className="cm-grid">{viewing.pages.slice(0, 12).map((p) => <Preview key={p.id} page={p} width={viewing.width} height={viewing.height} />)}</div>}
      </Dialog>
    </Page>
  );
}
