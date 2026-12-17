import { useEffect, useRef, useState, type DragEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Icon, Skeleton, useConfirm } from "../kit";
import { createImageElement } from "@/lib/types";
import { mediaLibrary, renameMedia, uploadMedia, hideMedia, watchMedia, setMediaRetention, type MediaItem } from "../data/media";
import { exportImageSize } from "../data/import";
import { emptyPage, createDesign } from "../data/designs";
import { Empty, Page } from "../ui/page";
import { Menu, MenuItem } from "../ui/menu";
import { RetentionDialog } from "../ui/RetentionDialog";
import { retentionLabel } from "../data/retention";
import { NameDialog } from "../ui/NameDialog";
import { notify, tryOrNotify } from "../ui/notify";

const size = (n: number) => (n > 1048576 ? `${(n / 1048576).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(n / 1024))} kB`);

export function Media() {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [list, setList] = useState<MediaItem[] | null>(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<MediaItem | null>(null);
  const [retentionFor, setRetentionFor] = useState<MediaItem | null>(null);
  const [dragging, setDragging] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  useEffect(() => watchMedia(() => void mediaLibrary().then(setList)), []);

  const upload = async (files: File[]) => {
    let done = 0;
    for (const [i, b] of files.entries()) {
      if (!/^(image|video|audio)\//.test(b.type)) { notify("Skipped", `${b.name} isn't an image, video or audio file.`); continue; }
      if (await tryOrNotify(() => uploadMedia(b, b.name, { onProgress: (d) => setBusy(`${i + 1} of ${files.length}, ${Math.round(d * 100)}%`) }), `Couldn't upload ${b.name}`)) done += 1;
    }
    setBusy(null);
    if (done) { setList(await mediaLibrary()); notify(done === 1 ? "Uploaded" : `${done} files uploaded`); }
  };
  const onDrop = (e: DragEvent) => { e.preventDefault(); setDragging(false); void upload([...e.dataTransfer.files]); };
  const asDesign = (m: MediaItem) => tryOrNotify(async () => {
    const { w, h } = await exportImageSize(m.url);
    const s = Math.min(1, 2560 / Math.max(w, h)), pw = Math.round(w * s), ph = Math.round(h * s);
    const p = emptyPage();
    p.elements = [createImageElement(m.url, w, h, { x: 0, y: 0, width: pw, height: ph, radius: 0, name: m.name })];
    navigate(`/design/${await createDesign({ name: m.name.replace(/\.[^.]+$/, ""), width: pw, height: ph, pages: [p] })}`);
  }, "Couldn't open");

  const q = query.trim().toLowerCase();
  const visible = (list ?? []).filter((m) => !q || m.name.toLowerCase().includes(q));
  return (
    <Page label="Library" title="Media" actions={<Button variant="primary" disabled={busy !== null} onClick={() => picker.current?.click()}><Icon name="upload" size={16} /> {busy ?? "Upload"}</Button>}>
      <input ref={picker} type="file" multiple hidden accept="image/*,video/*,audio/*" onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ""; void upload(l); }} />
      <p className="cm-dim" style={{ marginBottom: "var(--s5)" }}>Uploads stay here until you remove them. Removing a file from the library doesn't affect designs that use it.</p>
      <div className="cm-bar"><div className="cm-search"><Icon name="search" size={16} /><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name" aria-label="Search by name" /></div></div>
      <div className={dragging ? "cm-panel" : undefined} data-dragging={dragging || undefined} style={{ display: "block", minHeight: "40vh" }} onDragOver={(e) => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={onDrop}>
        {!list && <Skeleton height="12rem" />}
        {list && !visible.length && <Empty title={q ? "Nothing found" : "No media yet"}>{!q && <p>Drag files here or choose Upload.</p>}</Empty>}
        <div className="cm-grid">
          {visible.map((m) => (
            <article key={m.id} className="cm-card">
              <div className="cm-card__box">
                {m.mime.startsWith("video/") ? <video src={m.url} preload="metadata" muted playsInline controls style={{ maxWidth: "100%", maxHeight: "100%" }} />
                  : m.mime.startsWith("audio/") ? <audio src={m.url} controls preload="none" style={{ width: "100%" }} />
                  : <div role="img" aria-label={m.name} style={{ width: "100%", height: "100%", background: `url("${m.url}") center / contain no-repeat` }} />}
              </div>
              <div className="cm-card__foot">
                <div className="cm-card__text"><p className="cm-card__name">{m.name}</p><p className="cm-card__meta">{size(m.size)}</p>{m.keepUntil && <p className="cm-card__meta">{retentionLabel(m, m.lastUsed ?? m.createdAt).text}</p>}</div>
                <Menu label={`Actions for ${m.name}`}>
                  {m.mime.startsWith("image/") && <MenuItem icon="plus" onSelect={() => void asDesign(m)}>Create a design with this</MenuItem>}
                  <MenuItem icon="edit" onSelect={() => setRenaming(m)}>Rename</MenuItem>
                  <MenuItem icon="calendar" onSelect={() => setRetentionFor(m)}>Keep until…</MenuItem>
                  <MenuItem icon="trash" danger onSelect={() => void (async () => {
                    if (!(await confirm({ title: `Remove ${m.name} from the media library?`, text: "Designs that use this file keep it.", danger: true }))) return;
                    await tryOrNotify(async () => { await hideMedia(m.id); setList(await mediaLibrary()); }, "Couldn't remove");
                  })()}>Remove</MenuItem>
                </Menu>
              </div>
            </article>
          ))}
        </div>
      </div>
      <RetentionDialog upload open={retentionFor !== null} name={retentionFor?.name ?? ""} value={retentionFor?.keepUntil} onClose={() => setRetentionFor(null)}
        onSave={async (b) => { await setMediaRetention(retentionFor!.id, b); setList(await mediaLibrary()); }} />
      <NameDialog open={renaming !== null} title="Rename" label="Name" initial={renaming?.name ?? ""} onClose={() => setRenaming(null)}
        onDone={(n) => renaming && void tryOrNotify(async () => { await renameMedia(renaming.id, n); setList(await mediaLibrary()); }, "Couldn't rename")} />
    </Page>
  );
}
