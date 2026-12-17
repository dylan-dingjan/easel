import { useRef, useState, type DragEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Field, Icon } from "../kit";
import { MAX_SIDE, MIN_SIDE, type SizeFormat } from "@/lib/sizes";
import { createDesign } from "../data/designs";
import { IMPORT_TYPES, importFiles } from "../data/import";
import { FormatList } from "../ui/FormatPicker";
import { Page } from "../ui/page";
import { notify, tryOrNotify } from "../ui/notify";

const MM = 300 / 25.4;

export function New() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [custom, setCustom] = useState({ w: "1080", h: "1350", mm: false });
  const [dragging, setDragging] = useState(false);
  const picker = useRef<HTMLInputElement>(null);

  const start = async (name: string, w: number, h: number) => {
    setBusy("Creating design");
    const id = await tryOrNotify(() => createDesign({ name: name, width: w, height: h }), "Couldn't create design");
    setBusy(null);
    if (id) navigate(`/design/${id}`);
  };
  const w = Math.round(Number(custom.w.replace(",", ".")) * (custom.mm ? MM : 1)), h = Math.round(Number(custom.h.replace(",", ".")) * (custom.mm ? MM : 1));
  const valid = w >= MIN_SIDE && h >= MIN_SIDE && w <= MAX_SIDE && h <= MAX_SIDE;

  const openFiles = async (files: File[]) => {
    if (!files.length || busy) return;
    setBusy("Opening file");
    const out = await tryOrNotify(() => importFiles(files, null, setBusy), "Couldn't open file");
    setBusy(null);
    if (!out) return;
    if (out.skipped) notify("Mostly imported", `${out.skipped} ${out.skipped === 1 ? "item" : "items"} couldn't be imported, such as a chart or video.`);
    navigate(out.ids.length === 1 ? `/design/${out.ids[0]}` : "/designs");
  };
  const onDrop = (e: DragEvent) => { e.preventDefault(); setDragging(false); void openFiles([...e.dataTransfer.files]); };

  return (
    <Page label="Create" title="New design">
      <div className="cm-own">
        <form className="cm-panel" onSubmit={(e) => { e.preventDefault(); if (valid) void start(`Design ${custom.w} × ${custom.h} ${custom.mm ? "mm" : "px"}`, w, h); }}>
          <h2>Custom size</h2>
          <div className="cm-row">
            <Field label="Width" inputMode="decimal" value={custom.w} onChange={(e) => setCustom({ ...custom, w: e.target.value })} />
            <Field label="Height" inputMode="decimal" value={custom.h} onChange={(e) => setCustom({ ...custom, h: e.target.value })} />
            <Button onClick={() => setCustom({ ...custom, mm: !custom.mm })} aria-label={`Unit: ${custom.mm ? "millimeters" : "pixels"}. Switch`}>{custom.mm ? "mm" : "px"}</Button>
            <Button type="submit" variant="primary" disabled={!valid || busy !== null}>Create</Button>
          </div>
          <p className="cm-dim t-meta">{valid ? (custom.mm ? `Becomes ${w} × ${h} px, sharp enough for print.` : `${w} × ${h} px`) : `Each side between ${MIN_SIDE} and ${MAX_SIDE} px${custom.mm ? ", that is up to 677 mm" : ""}.`}</p>
        </form>
        <div className="cm-panel" data-dragging={dragging || undefined} onDragOver={(e) => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={onDrop}>
          <h2>Open a file</h2>
          <p className="cm-dim">PowerPoint, PDF, SVG or photos. Moving over from Canva? Download your design there as PPTX to keep text and images editable.</p>
          <Button onClick={() => picker.current?.click()} disabled={busy !== null}><Icon name="upload" size={16} /> {busy ?? "Choose a file"}</Button>
          <input ref={picker} type="file" multiple hidden accept={IMPORT_TYPES} onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ""; void openFiles(l); }} />
        </div>
      </div>
      <div className="cm-bar"><div className="cm-search"><Icon name="search" size={16} /><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search formats" aria-label="Search formats" /></div></div>
      <FormatList query={query} busy={busy !== null} onPick={(f: SizeFormat) => void start(f.label, f.width, f.height)} />
    </Page>
  );
}
