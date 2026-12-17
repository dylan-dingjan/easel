import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Chip, Dialog, Icon, Select, useConfirm } from "../kit";
import { FONTS } from "@/lib/fonts/catalog";
import { ensureFontLoaded, registerCustomFont } from "@/lib/fonts/loader";
import { BUILTIN_LOGOS, DEFAULT_KIT, allBrandKits, saveBrandKit, deleteBrandKit, type SavedBrandKit as Kit, type BrandLogo } from "../data/brands";
import { customFonts, uploadFont, deleteFont, type StoredFont } from "../data/fonts";
import { LOGO_WIDTHS, downloadLogo, type LogoFormat } from "../data/logos";
import { uploadMedia } from "../data/media";
import { Empty, Page } from "../ui/page";
import { Menu, MenuItem } from "../ui/menu";
import { NameDialog } from "../ui/NameDialog";
import { notify, tryOrNotify } from "../ui/notify";

const FORMATS: LogoFormat[] = ["svg", "png", "jpg", "webp", "pdf"];

export function Brand() {
  const confirm = useConfirm();
  const [kits, setKits] = useState<Kit[]>([DEFAULT_KIT]);
  const [id, setId] = useState("default");
  const [fonts, setFonts] = useState<StoredFont[]>([]);
  const [logo, setLogo] = useState<BrandLogo | null>(null);
  const [format, setFormat] = useState<LogoFormat>("png");
  const [width, setWidth] = useState(2048);
  const [busy, setBusy] = useState(false);
  const [prompt, setPrompt] = useState<"new" | "rename" | null>(null);
  const fontPicker = useRef<HTMLInputElement>(null), logoPicker = useRef<HTMLInputElement>(null);

  const reload = useCallback(async () => {
    const l = await tryOrNotify(allBrandKits, "Couldn't load brand kits");
    if (l) setKits(l);
  }, []);
  useEffect(() => {
    void reload();
    void tryOrNotify(customFonts, "Couldn't load fonts").then((l) => { setFonts(l ?? []); l?.forEach((f) => void registerCustomFont(f)); });
  }, [reload]);

  const kit = kits.find((k) => k.id === id) ?? DEFAULT_KIT;
  useEffect(() => { ensureFontLoaded(kit.headingFont); ensureFontLoaded(kit.bodyFont); }, [kit.headingFont, kit.bodyFont]);

  const save = async (change: Partial<Kit>) => {
    const updated = { ...kit, ...change };
    setKits((l) => l.map((k) => (k.id === updated.id ? updated : k)));
    if (!(await tryOrNotify(() => saveBrandKit(updated), "Couldn't save brand kit"))) void reload();
  };
  const copy = (text: string) => void navigator.clipboard.writeText(text).then(() => notify("Copied", text)).catch(() => notify("Can't copy here", text));
  const fontOptions = [...fonts.map((l) => l.family), ...FONTS.map((f) => f.family)].filter((f, i, a) => a.indexOf(f) === i).map((f) => ({ value: f, label: f }));

  return (
    <Page label="Brand" title={kit.name} actions={!kit.builtIn && (
      <Menu label="Actions for this brand kit">
        <MenuItem icon="edit" onSelect={() => setPrompt("rename")}>Rename</MenuItem>
        <MenuItem icon="trash" danger onSelect={() => void (async () => {
          if (!(await confirm({ title: `Delete brand kit ${kit.name}?`, text: "Designs using these colors and logos won't change.", danger: true }))) return;
          if (await tryOrNotify(async () => { await deleteBrandKit(kit.id); return true; }, "Couldn't delete")) { setId("default"); void reload(); }
        })()}>Delete</MenuItem>
      </Menu>
    )}>
      <div className="cm-folders">
        {kits.map((k) => <Chip key={k.id} active={k.id === id} onClick={() => setId(k.id)}>{k.name}</Chip>)}
        <Chip onClick={() => setPrompt("new")}>+ Brand kit</Chip>
      </div>

      <section className="cm-group">
        <h2 className="cm-group__title">Logos {!kit.builtIn && <Button onClick={() => logoPicker.current?.click()}><Icon name="upload" size={16} /> Add</Button>}</h2>
        <div className="cm-logos">
          {kit.builtIn && BUILTIN_LOGOS.map((l) => (
            <div key={l.src} className="cm-logo">
              <div className="cm-logo__box" data-bg={l.background === "dark" ? "dark" : "light"} role="img" aria-label={l.name} style={{ backgroundImage: `url("${l.src}")` }} />
              <div className="cm-logo__foot"><span>{l.name}</span><Button onClick={() => setLogo(l)} aria-label={`Download ${l.name}`}><Icon name="download" size={16} /></Button></div>
            </div>
          ))}
          {!kit.builtIn && kit.logos.map((src, i) => (
            <div key={src} className="cm-logo">
              <div className="cm-logo__box" data-bg="light" role="img" aria-label={`Logo ${i + 1}`} style={{ backgroundImage: `url("${src}")` }} />
              <div className="cm-logo__foot"><span>Logo {i + 1}</span><Button aria-label={`Remove logo ${i + 1}`} onClick={() => void save({ logos: kit.logos.filter((x) => x !== src) })}><Icon name="trash" size={16} /></Button></div>
            </div>
          ))}
        </div>
        {!kit.builtIn && !kit.logos.length && <Empty title="No logos yet" />}
        <input ref={logoPicker} type="file" multiple hidden accept="image/*" onChange={(e) => {
          const l = [...(e.target.files ?? [])]; e.target.value = "";
          void tryOrNotify(async () => { const urls: string[] = []; for (const b of l) urls.push((await uploadMedia(b, b.name)).url); await save({ logos: [...new Set([...kit.logos, ...urls])] }); }, "Couldn't upload logo");
        }} />
      </section>

      <section className="cm-group">
        <h2 className="cm-group__title">Colors</h2>
        <div className="cm-colors">
          {kit.colors.map((c, i) => kit.builtIn
            ? <button key={c} type="button" className="cm-color" onClick={() => copy(c)} aria-label={`Copy ${c}`}><span className="cm-color__box" style={{ background: c }} /><span className="cm-color__code">{c}</span></button>
            : <ColorSwatch key={i} color={c} onDone={(n) => void save({ colors: kit.colors.map((x, j) => (j === i ? n : x)) })} onRemove={() => void save({ colors: kit.colors.filter((_, j) => j !== i) })} />)}
        </div>
        {!kit.builtIn && <Button className="cm-loose" onClick={() => void save({ colors: [...kit.colors, "#FF5A1F"] })}><Icon name="plus" size={16} /> Color</Button>}
      </section>

      <section className="cm-group">
        <h2 className="cm-group__title">Fonts</h2>
        {!kit.builtIn && <div className="cm-own">
          <Select label="Headings" value={kit.headingFont} options={fontOptions} onChange={(f) => void save({ headingFont: f })} />
          <Select label="Body text" value={kit.bodyFont} options={fontOptions} onChange={(f) => void save({ bodyFont: f })} />
        </div>}
        <div className="cm-fonts">
          {[["Headings", kit.headingFont, 700], ["Body text", kit.bodyFont, 400]].map(([role, f, w]) => (
            <div key={role} className="cm-font"><span className="cm-font__sample" style={{ fontFamily: `"${f}"`, fontWeight: w }}>{f}</span><span className="cm-dim t-meta">{role}</span></div>
          ))}
        </div>
      </section>

      <section className="cm-group">
        <h2 className="cm-group__title">Custom fonts <Button onClick={() => fontPicker.current?.click()}><Icon name="upload" size={16} /> Add</Button></h2>
        <p className="cm-dim">These can be picked in every design, alongside the {FONTS.length} built-in fonts. TTF and OTF also embed well in PDFs.</p>
        <div className="cm-fonts" style={{ marginTop: "var(--s3)" }}>
          {fonts.map((f) => (
            <div key={f.id} className="cm-font"><span className="cm-font__sample" style={{ fontFamily: `"${f.family}"` }}>{f.family}</span>
              <Button aria-label={`Delete ${f.family}`} onClick={() => void (async () => {
                if (!(await confirm({ title: `Delete ${f.family}?`, text: "Designs using this font will fall back to a default font.", danger: true }))) return;
                if (await tryOrNotify(async () => { await deleteFont(f.id); return true; }, "Couldn't delete")) setFonts((l) => l.filter((x) => x.id !== f.id));
              })()}><Icon name="trash" size={16} /></Button></div>
          ))}
        </div>
        <input ref={fontPicker} type="file" multiple hidden accept=".ttf,.otf,.woff,.woff2" onChange={(e) => {
          const l = [...(e.target.files ?? [])]; e.target.value = "";
          void (async () => { for (const b of l) { const f = await tryOrNotify(() => uploadFont(b), `Couldn't add ${b.name}`); if (f) { await registerCustomFont(f); setFonts((x) => [...x.filter((y) => y.id !== f.id), f]); } } })();
        }} />
      </section>

      <Dialog open={logo !== null} onOpenChange={(o) => { if (!o) setLogo(null); }} title={logo?.name ?? ""} footer={
        <Button variant="primary" disabled={busy} onClick={() => void (async () => {
          if (!logo) return;
          setBusy(true);
          if (await tryOrNotify(async () => { await downloadLogo(logo, format, width); return true; }, "Couldn't download")) setLogo(null);
          setBusy(false);
        })()}>{busy ? "Working…" : "Download"}</Button>}>
        {logo && <div className="cm-form">
          <div className="cm-logo__box" data-bg={logo.background === "dark" ? "dark" : "light"} role="img" aria-label={logo.name} style={{ backgroundImage: `url("${logo.src}")` }} />
          <div className="cm-choices" role="group" aria-label="File type">{FORMATS.map((s) => <Chip key={s} active={format === s} onClick={() => setFormat(s)}>{s}</Chip>)}</div>
          {format !== "svg" && format !== "pdf" && <div className="cm-choices" role="group" aria-label="Width">{LOGO_WIDTHS.map((b) => <Chip key={b} active={width === b} onClick={() => setWidth(b)}>{b} px</Chip>)}</div>}
          <p className="cm-dim t-meta">{format === "svg" ? "Vector: sharp at any size." : format === "png" || format === "webp" ? "With a transparent background." : `On a ${logo.background === "dark" ? "dark" : "white"} background.`}</p>
        </div>}
      </Dialog>
      <NameDialog open={prompt !== null} title={prompt === "rename" ? "Rename brand kit" : "New brand kit"} label="Name" initial={prompt === "rename" ? kit.name : ""} onClose={() => setPrompt(null)}
        onDone={(n) => void (prompt === "rename" ? save({ name: n }) : tryOrNotify(async () => {
          const newId = await saveBrandKit({ name: n, colors: ["#000000", "#FFFFFF"], headingFont: DEFAULT_KIT.headingFont, bodyFont: DEFAULT_KIT.bodyFont, palettes: [], logos: [] });
          await reload(); setId(newId);
        }, "Couldn't create brand kit"))} />
    </Page>
  );
}

/** Only saves once you're done dragging, not on every intermediate value. */
function ColorSwatch({ color, onDone, onRemove }: { color: string; onDone: (c: string) => void; onRemove: () => void }) {
  const [value, setValue] = useState(color);
  useEffect(() => setValue(color), [color]);
  const commit = (v: string) => { const h = v.startsWith("#") ? v : `#${v}`; if (/^#[0-9a-f]{6}$/i.test(h)) { if (h.toUpperCase() !== color.toUpperCase()) onDone(h.toUpperCase()); } else setValue(color); };
  return (
    <div className="cm-color">
      <input type="color" className="cm-color__box cm-color__pick" value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#000000"} aria-label={`Edit color ${color}`} onChange={(e) => setValue(e.target.value)} onBlur={(e) => commit(e.target.value)} />
      <span className="cm-color__row"><input value={value.toUpperCase()} maxLength={7} aria-label="Color code" onChange={(e) => setValue(e.target.value)} onBlur={(e) => commit(e.target.value)} /><button type="button" onClick={onRemove} aria-label={`Remove color ${color}`}><Icon name="close" size={14} /></button></span>
    </div>
  );
}
