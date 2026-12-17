import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointer } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button, Chip, Field, Icon, TextArea } from "../kit";
import { DesignPreview } from "@/components/design-preview";
import { ensureDocumentFonts } from "@/lib/fonts/loader";
import { pagesToBlobs } from "@/lib/image-export";
import { safeFileName, shareFiles, download, canShareFiles, zip } from "@/lib/deliver";
import { STARTER_TEMPLATES } from "@/lib/templates/starters";
import { frameImageRect } from "@/lib/v06-geometry";
import type { FrameElement, PageData } from "@/lib/types";
import { customTemplates } from "../data/templates";
import { uploadMedia, downscaleImage } from "../data/media";
import { exportImageSize } from "../data/import";
import { saveDesign, readDesignRow, createDesign } from "../data/designs";
import { buildQuickPages, photoSlotCount, photoOf, isPhotoSlot, MAX_QUICK_PAGES, CENTERED_CROP, ALL_PAGES, quickTextFields, type QuickPhoto, type PhotoCrop } from "../data/quick";
import { Page } from "../ui/page";
import { notify, tryOrNotify } from "../ui/notify";
import "./quick.css";

const SIZE_FORMATS = [
  { id: "story", label: "Story", w: 1080, h: 1920 },
  { id: "post", label: "Post 4:5", w: 1080, h: 1350 },
  { id: "square", label: "Square", w: 1080, h: 1080 },
] as const;

interface TemplateOption { id: string; name: string; w: number; h: number; page: PageData }
const BUILTIN: TemplateOption[] = STARTER_TEMPLATES.filter((t) => t.pages.length === 1).map((t) => ({ id: t.slug, name: t.name, w: t.width, h: t.height, page: t.pages[0]! }));
const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));
/** Roughly twice what a story needs, so zooming in stays sharp. */
const PHOTO_SIDE = 2560;
const LOADING_PHOTOS = "Loading photos";
const SAVING = "Saving";

/** Add photos, tap a template, fill in the text, share. Without opening the editor. */
export function Quick() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const format = SIZE_FORMATS.find((f) => f.id === params.get("format")) ?? SIZE_FORMATS[0];
  const [custom, setCustom] = useState<TemplateOption[]>([]);
  const [chosen, setChosen] = useState<string | null>(params.get("template"));
  const [photos, setPhotos] = useState<QuickPhoto[]>([]);
  const [texts, setTexts] = useState<Record<string, Record<string, string>>>({});
  const [crops, setCrops] = useState<Record<string, PhotoCrop>>({});
  const [pageIndex, setPageIndex] = useState(0);
  const [everywhere, setEverywhere] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [ready, setReady] = useState<File[] | null>(null);
  const [failed, setFailed] = useState(false);
  const saved = useRef<{ id: string; at: string; state: PageData[] } | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void tryOrNotify(customTemplates, "Couldn't load your templates").then((l) => setCustom((l ?? [])
      .filter((s) => s.pages.length === 1)
      .map((s) => ({ id: s.id, name: s.name, w: s.width, h: s.height, page: s.pages[0]! }))));
  }, []);

  // A custom template from the link decides the format itself.
  const fromLink = custom.find((k) => k.id === params.get("template"));
  const size = fromLink && !params.get("format") ? fromLink : format;
  const options = useMemo(() => [...custom, ...BUILTIN].filter((k) => k.w === size.w && k.h === size.h), [custom, size.w, size.h]);
  const option = options.find((k) => k.id === chosen) ?? options[0] ?? BUILTIN[0]!;
  const base = option.page;
  const pages = useMemo(() => buildQuickPages({ base, photos, texts, crops }), [base, photos, texts, crops]);
  const current = Math.min(pageIndex, pages.length - 1);
  const shown = pages[current]!;
  const fields = useMemo(() => quickTextFields(base), [base]);
  useEffect(() => { void ensureDocumentFonts(options.map((k) => k.page)); }, [options]);

  // Blob URLs keep the photos in memory until they are released.
  const allPhotos = useRef(photos);
  allPhotos.current = photos;
  useEffect(() => () => allPhotos.current.forEach((f) => URL.revokeObjectURL(f.src)), []);

  const addPhotos = useCallback(async (files: File[]) => {
    const images = files.filter((b) => b.type.startsWith("image/") || /\.hei[cf]$/i.test(b.name));
    if (!images.length) return;
    setBusy(LOADING_PHOTOS);
    const added: QuickPhoto[] = [];
    for (const b of images) {
      const blob = await downscaleImage(b, PHOTO_SIDE, 1_000_000);
      const src = URL.createObjectURL(blob);
      try {
        const { w, h } = await exportImageSize(src);
        added.push({ id: crypto.randomUUID(), src, blob, w, h });
      } catch {
        URL.revokeObjectURL(src);
        notify("Skipped", `${b.name} can't be read.`);
      }
    }
    setPhotos((l) => [...l, ...added]);
    setBusy(null);
  }, []);

  const removePhoto = (id: string) => setPhotos((l) => l.filter((f) => {
    if (f.id === id) URL.revokeObjectURL(f.src);
    return f.id !== id;
  }));

  // The file is ready before you tap Share: iOS only opens the share sheet right
  // after a tap, not when there is still work to do first.
  useEffect(() => {
    setReady(null);
    setFailed(false);
    let alive = true;
    const t = setTimeout(() => void (async () => {
      try {
        const blobs = await pagesToBlobs(pages, option.w, option.h);
        const name = safeFileName(option.name);
        if (alive) setReady(blobs.map((b, i) => new File([b], `${name}${blobs.length > 1 ? `-${i + 1}` : ""}.jpg`, { type: "image/jpeg" })));
      } catch (e) {
        console.error("Rendering image failed", e);
        if (alive) setFailed(true);
      }
    })(), 600);
    return () => { alive = false; clearTimeout(t); };
  }, [pages, option]);

  /** Save to Designs, photos included. A second time updates the same design. */
  const saveToDesigns = async (): Promise<string> => {
    if (saved.current?.state === pages) return saved.current.id;
    const urls = new Map<string, string>();
    for (const f of photos) urls.set(f.src, (await uploadMedia(f.blob, "Photo", { hidden: true })).url);
    const content = pages.map((p) => ({
      ...p, elements: p.elements.map((e) => (e.type === "frame" && urls.has(e.src) ? { ...e, src: urls.get(e.src)! } : e)),
    }));
    const heading = Object.values(texts[ALL_PAGES] ?? texts[0] ?? {}).find((t) => t.trim())?.replace(/\s+/g, " ").trim();
    const name = heading || `${size === format ? format.label : option.name} ${new Intl.DateTimeFormat(undefined, { day: "numeric", month: "long" }).format(new Date())}`;
    const previous = saved.current;
    // Deleted for good in the meantime? Then just create a new design.
    const id = previous && (await readDesignRow(previous.id))
      ? (await saveDesign(previous.id, { name, pages: content, width: option.w, height: option.h, baseUpdatedAt: null }), previous.id)
      : await createDesign({ name: name, width: option.w, height: option.h, pages: content });
    saved.current = { id, at: new Date().toISOString(), state: pages };
    return id;
  };

  const deliver = async () => {
    if (!ready) return;
    try {
      if (canShareFiles(ready)) { if (!(await shareFiles(ready))) return; }
      else {
        const out = ready.length > 1 ? await zip(ready, safeFileName(option.name)) : ready[0]!;
        download(out, out.name);
      }
    } catch (e) {
      console.error("Sharing failed", e);
      notify("Couldn't share", "Please try again.");
      return;
    }
    if (await tryOrNotify(saveToDesigns, "Couldn't save to Designs")) notify("Done", "It's also saved in Designs.");
  };

  const openInEditor = async () => {
    setBusy(SAVING);
    const id = await tryOrNotify(saveToDesigns, "Couldn't open");
    setBusy(null);
    if (id) navigate(`/design/${id}`);
  };

  const multiple = pages.length > 1;
  const target = multiple && !everywhere ? String(current) : ALL_PAGES;
  const writeText = (key: string, text: string) => setTexts((t) => {
    const out = { ...t, [target]: { ...t[target], [key]: text } };
    // When it applies everywhere, an earlier per-page text has to make way.
    if (target === ALL_PAGES) for (const k of Object.keys(out)) if (k !== ALL_PAGES && out[k]?.[key] !== undefined) { const { [key]: _removed, ...rest } = out[k]!; out[k] = rest; }
    return out;
  });

  const perPage = photoSlotCount(base);
  const tooMany = perPage > 0 && photos.length > perPage * MAX_QUICK_PAGES;
  const empty = perPage > 0 && photos.length < perPage * pages.length ? perPage * pages.length - photos.length : 0;
  const canShare = typeof navigator !== "undefined" && typeof navigator.canShare === "function" && matchMedia("(pointer: coarse)").matches;

  return (
    <Page label="Create" title="Quick post">
      <input ref={picker} type="file" multiple hidden accept="image/*" onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ""; void addPhotos(l); }} />
      <div className="cm-folders" role="group" aria-label="Format">
        {SIZE_FORMATS.map((f) => <Chip key={f.id} active={size.w === f.w && size.h === f.h} onClick={() => { setParams({ format: f.id }, { replace: true }); setPageIndex(0); }}>{f.label}</Chip>)}
      </div>

      <div className="qp" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void addPhotos([...e.dataTransfer.files]); }}>
        <div className="qp__image">
          <DraggablePreview page={shown} w={option.w} h={option.h} onPick={() => picker.current?.click()} onCrop={(slot, c) => {
            const f = photoOf(base, photos, current, slot);
            if (f) setCrops((m) => ({ ...m, [`${f.id}:${slot}`]: c }));
          }} />
          {multiple && (
            <div className="cm-folders qp__pages" role="group" aria-label="Page to preview">
              {pages.map((p, i) => <Chip key={p.id} active={i === current} onClick={() => setPageIndex(i)}>{i + 1}</Chip>)}
            </div>
          )}
        </div>

        <div className="qp__buttons">
          {perPage > 0 && (
            <section>
              <h2 className="qp__head">Photos</h2>
              <div className="qp__photos">
                <button type="button" className="qp__extra" onClick={() => picker.current?.click()} disabled={busy !== null}>
                  <Icon name="plus" size={18} />{busy === LOADING_PHOTOS ? "Loading" : "Photos"}
                </button>
                {photos.map((f, i) => (
                  <button key={f.id} type="button" className="qp__photo" style={{ backgroundImage: `url("${f.src}")` }} onClick={() => removePhoto(f.id)} aria-label={`Remove photo ${i + 1}`} title="Remove">
                    <Icon name="close" size={14} />
                  </button>
                ))}
              </div>
              <p className="cm-dim t-meta">
                {tooMany ? `Only the first ${perPage * MAX_QUICK_PAGES} photos are used.`
                  : !photos.length ? (perPage === 1 ? "Pick several at once to get a separate version for each photo." : `This template has room for ${perPage} photos.`)
                  : empty ? `${empty} ${empty === 1 ? "frame is" : "frames are"} still empty.` : "Drag the photo to adjust the crop."}
              </p>
            </section>
          )}

          <section>
            <h2 className="qp__head">Template</h2>
            <div className="qp__templates">
              {options.map((k) => (
                <button key={k.id} type="button" className="qp__template" aria-pressed={k.id === option.id} onClick={() => setChosen(k.id)}>
                  <span className="qp__mini cv" style={{ aspectRatio: `${k.w} / ${k.h}` }}><DesignPreview page={k.page} width={k.w} height={k.h} /></span>
                  <span className="qp__name">{k.name}</span>
                </button>
              ))}
            </div>
          </section>

          {fields.length > 0 && (
            <section className="qp__text">
              <h2 className="qp__head">Text</h2>
              {multiple && (
                <div className="cm-folders" role="group" aria-label="Where the text goes" style={{ marginBottom: 0 }}>
                  <Chip active={everywhere} onClick={() => setEverywhere(true)}>On all {pages.length}</Chip>
                  <Chip active={!everywhere} onClick={() => setEverywhere(false)}>Only on {current + 1}</Chip>
                </div>
              )}
              {fields.map((v) => {
                const value = texts[current]?.[v.key] ?? texts[ALL_PAGES]?.[v.key] ?? "";
                const isSet = texts[current]?.[v.key] !== undefined || texts[ALL_PAGES]?.[v.key] !== undefined;
                const props = {
                  label: v.label, value: isSet ? value : v.initial,
                  onFocus: (e: { currentTarget: { select: () => void } }) => { if (!isSet) e.currentTarget.select(); },
                };
                return v.multiline
                  ? <TextArea key={v.key} {...props} rows={2} onChange={(e) => writeText(v.key, e.target.value)} />
                  : <Field key={v.key} {...props} onChange={(e) => writeText(v.key, e.target.value)} />;
              })}
              <p className="cm-dim t-meta">Clear a field to leave that text out.</p>
            </section>
          )}
        </div>
      </div>

      <div className="qp__bar">
        <Button onClick={() => void openInEditor()} disabled={busy !== null}><Icon name="edit" size={16} /> {busy === SAVING ? "Saving…" : "Edit"}</Button>
        <Button variant="primary" onClick={() => void deliver()} disabled={!ready || busy !== null}>
          {failed ? "Couldn't render" : !ready ? "Rendering…" : `${canShare ? "Share" : "Download"}${ready.length > 1 ? ` (${ready.length})` : ""}`}
        </Button>
      </div>
    </Page>
  );
}

/** The preview. Dragging moves the photo within its frame; pinching or scrolling zooms. */
function DraggablePreview({ page, w, h, onCrop, onPick }: { page: PageData; w: number; h: number; onCrop: (slot: string, c: PhotoCrop) => void; onPick: () => void }) {
  const el = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ slot: FrameElement; c: PhotoCrop; x: number; y: number; spread: number; moved: boolean } | null>(null);
  const slots = page.elements.filter((e): e is FrameElement => isPhotoSlot(e) && e.type === "frame");
  // Only capture the finger when there is something to move vertically;
  // otherwise you need to be able to scroll past it on a phone.
  const capture = slots.some((v) => v.src && frameImageRect(v).height > v.height * 1.01);

  const toPoint = (e: { clientX: number; clientY: number }) => {
    const r = el.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * w, y: ((e.clientY - r.top) / r.height) * h };
  };
  const slotAt = (p: { x: number; y: number }) => [...slots].reverse().find((v) => p.x >= v.x && p.x <= v.x + v.width && p.y >= v.y && p.y <= v.y + v.height);
  const cropOf = (v: FrameElement): PhotoCrop => ({ focusX: v.focusX ?? 0.5, focusY: v.focusY ?? 0.5, zoom: v.zoom ?? 1 });
  const spreadOf = () => { const [a, b] = [...pointers.current.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
  const start = (slot: FrameElement, p: { x: number; y: number }, moved = false) => { gesture.current = { slot, c: cropOf(slot), ...p, spread: spreadOf(), moved }; };

  const down = (e: RPointer) => {
    const p = toPoint(e);
    pointers.current.set(e.pointerId, p);
    const slot = slotAt(p);
    if (!slot) return;
    el.current!.setPointerCapture(e.pointerId);
    start(slot, p);
  };
  const move = (e: RPointer) => {
    if (!pointers.current.has(e.pointerId)) return;
    const p = toPoint(e);
    pointers.current.set(e.pointerId, p);
    const g = gesture.current;
    if (!g?.slot.src) return;
    const spread = spreadOf();
    const zoom = g.spread && spread ? clamp((g.c.zoom * spread) / g.spread, 1, 4) : g.c.zoom;
    const m = frameImageRect({ ...g.slot, zoom });
    const [roomX, roomY] = [g.slot.width - m.width, g.slot.height - m.height];
    const [dx, dy] = g.spread ? [0, 0] : [p.x - g.x, p.y - g.y];
    if (Math.hypot(p.x - g.x, p.y - g.y) > 12) g.moved = true;
    onCrop(g.slot.id, {
      zoom,
      focusX: roomX < -1 ? clamp(g.c.focusX + dx / roomX, 0, 1) : 0.5,
      focusY: roomY < -1 ? clamp(g.c.focusY + dy / roomY, 0, 1) : 0.5,
    });
  };
  const up = (e: RPointer) => {
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    gesture.current = null;
    // A tap on an empty frame picks a photo.
    if (g && !g.slot.src && !g.moved && e.type === "pointerup") onPick();
  };

  // Not via onWheel: React listens passively there, and then the page scrolls along.
  const latest = useRef({ slotAt, cropOf, onCrop, toPoint });
  latest.current = { slotAt, cropOf, onCrop, toPoint };
  useEffect(() => {
    const node = el.current!;
    const wheel = (e: WheelEvent) => {
      const s = latest.current;
      const slot = s.slotAt(s.toPoint(e));
      if (!slot?.src || !(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const c = s.cropOf(slot);
      s.onCrop(slot.id, { ...c, zoom: clamp(c.zoom * Math.exp(-e.deltaY / 200), 1, 4) });
    };
    node.addEventListener("wheel", wheel, { passive: false });
    return () => node.removeEventListener("wheel", wheel);
  }, []);

  const withPhoto = slots.filter((v) => v.src);
  return (
    <>
      <div ref={el} className="qp__box cv" style={{ aspectRatio: `${w} / ${h}`, ["--ratio" as string]: w / h, touchAction: capture ? "none" : "pan-y" }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <DesignPreview page={page} width={w} height={h} />
      </div>
      {withPhoto.length === 1 && (
        <label className="qp__zoom">
          <span>Zoom</span>
          <input type="range" min={1} max={4} step={0.01} value={withPhoto[0]!.zoom ?? 1} onChange={(e) => onCrop(withPhoto[0]!.id, { ...cropOf(withPhoto[0]!), zoom: Number(e.target.value) })} />
          <button type="button" className="qp__middle" onClick={() => onCrop(withPhoto[0]!.id, CENTERED_CROP)}>Center</button>
        </label>
      )}
    </>
  );
}
