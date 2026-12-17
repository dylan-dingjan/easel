import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ButtonLink, Chip, Icon, Skeleton, useConfirm } from "../kit";
import { QUICK_FORMATS, type SizeFormat } from "@/lib/sizes";
import {
  duplicateDesign, renameFolder, renameDesign, createFolder, createDesign, moveToTrash, restoreFromTrash,
  deleteFolder, watchFolders, watchDesigns, setRetention, setFavorite, setFolder, readDesign, DesignGoneError, type FolderRow, type DesignSummary,
} from "../data/designs";
import { saveCustomTemplate } from "../data/templates";
import { toast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";
import { Empty, Page } from "../ui/page";
import { Menu, MenuItem, MenuSeparator } from "../ui/menu";
import { RetentionDialog } from "../ui/RetentionDialog";
import { retentionLabel } from "../data/retention";
import { NameDialog } from "../ui/NameDialog";
import { DesignCard } from "../ui/DesignCard";
import { FormatTile } from "../ui/FormatPicker";
import { notify, tryOrNotify } from "../ui/notify";

/** Special values of the `folder` query parameter. */
const FAVORITES = "favorites";
const EXPIRING = "expiring";

type Prompt =
  | { kind: "newFolder" }
  | { kind: "renameFolder"; id: string; name: string }
  | { kind: "renameDesign"; o: DesignSummary }
  | { kind: "moveToNewFolder"; o: DesignSummary }
  | { kind: "saveAsTemplate"; o: DesignSummary };

export function Projects() {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [params, setParams] = useSearchParams();
  const folder = params.get("folder");
  const [list, setList] = useState<DesignSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [folders, setFolders] = useState<Array<FolderRow & { id: string }>>([]);
  const [query, setQuery] = useState("");
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => watchDesigns((l) => {
    setList(l);
    setError(null);
  }, (e) => setError(e.message)), []);
  useEffect(() => watchFolders(setFolders), []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (list ?? []).filter((o) => !o.trashedAt
      && (!q || o.name.toLowerCase().includes(q))
      && (q || !folder || (folder === FAVORITES ? o.favorite : folder === EXPIRING ? retentionLabel(o, o.updatedAt).soon : o.folder === folder)));
  }, [list, query, folder]);
  const expiringCount = (list ?? []).filter((o) => !o.trashedAt && retentionLabel(o, o.updatedAt).soon).length;
  const [retentionFor, setRetentionFor] = useState<DesignSummary | null>(null);
  const currentFolder = folders.find((m) => m.id === folder);

  const start = async (f: SizeFormat) => {
    setBusy(true);
    const id = await tryOrNotify(() => createDesign({ name: f.label, width: f.width, height: f.height, folder: currentFolder?.id ?? null }), "Couldn't create design");
    setBusy(false);
    if (id) navigate(`/design/${id}`);
  };

  const trash = async (o: DesignSummary) => {
    if (await tryOrNotify(async () => { await moveToTrash(o.id); return true; }, "Couldn't delete")) {
      toast({
        title: "Moved to trash", description: o.name,
        action: <ToastAction altText="Undo" className="ez-btn" onClick={() => void tryOrNotify(() => restoreFromTrash(o), "Couldn't restore")}>Undo</ToastAction>,
      });
    }
  };

  const onName = (name: string) => {
    const p = prompt;
    if (!p) return;
    void tryOrNotify(async () => {
      if (p.kind === "newFolder") setParams({ folder: await createFolder(name) });
      else if (p.kind === "renameFolder") await renameFolder(p.id, name);
      else if (p.kind === "renameDesign") await renameDesign(p.o.id, name);
      else if (p.kind === "saveAsTemplate") {
        const d = await readDesign(p.o.id);
        if (!d) throw new DesignGoneError();
        await saveCustomTemplate({ name, category: "social", accent: "#FF5A1F", width: d.width, height: d.height, pages: d.pages, emptyPhotos: true });
        notify("Saved as template", "You'll find it in Quick post and Templates. Photos have become empty frames.");
      } else { await setFolder(p.o.id, await createFolder(name)); notify("Moved", `${p.o.name} is now in ${name}.`); }
    }, "Couldn't save");
  };

  return (
    <Page label="Library" title={currentFolder?.name ?? (folder === FAVORITES ? "Favorites" : folder === EXPIRING ? "Expiring this week" : "Designs")}
      actions={<><ButtonLink to="/quick" variant="primary"><Icon name="camera" size={16} /> Quick post</ButtonLink><ButtonLink to="/new"><Icon name="plus" size={16} /> New design</ButtonLink></>}>
      <div className="cm-quickstart" aria-label="Quick start">
        {QUICK_FORMATS.map((f) => <FormatTile key={f.id} f={f} onPick={(x) => void start(x)} busy={busy} />)}
      </div>

      <div className="cm-bar">
        <div className="cm-search"><Icon name="search" size={16} /><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search all your designs" aria-label="Search" /></div>
        {currentFolder && (
          <Menu label={`Actions for folder ${currentFolder.name}`}>
            <MenuItem icon="edit" onSelect={() => setPrompt({ kind: "renameFolder", id: currentFolder.id, name: currentFolder.name })}>Rename folder</MenuItem>
            <MenuItem icon="trash" danger onSelect={() => void (async () => {
              if (!(await confirm({ title: `Delete folder ${currentFolder.name}?`, text: "The designs inside are kept and move back to All.", danger: true }))) return;
              await tryOrNotify(() => deleteFolder(currentFolder.id, list ?? []), "Couldn't delete folder");
              setParams({});
            })()}>Delete folder</MenuItem>
          </Menu>
        )}
      </div>
      <div className="cm-folders">
        <Chip active={!folder} onClick={() => setParams({})}>All</Chip>
        <Chip active={folder === FAVORITES} onClick={() => setParams({ folder: FAVORITES })}>Favorites</Chip>
        {(expiringCount > 0 || folder === EXPIRING) && <Chip active={folder === EXPIRING} onClick={() => setParams({ folder: EXPIRING })}>Expiring this week ({expiringCount})</Chip>}
        {folders.map((m) => <Chip key={m.id} active={folder === m.id} onClick={() => setParams({ folder: m.id })}>{m.name}</Chip>)}
        <Chip onClick={() => setPrompt({ kind: "newFolder" })}>+ Folder</Chip>
      </div>

      {error && <p role="alert" className="cm-dim">Couldn't load your designs: {error}</p>}
      {!list && !error && <div className="cm-grid" aria-busy>{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} ratio="1" />)}</div>}
      {list && !visible.length && (
        query ? <Empty title={`Nothing found for "${query}"`} />
          : <Empty title={folder ? "Nothing here yet" : "No designs yet"}><p>Pick a format above, or start from a template.</p><ButtonLink to="/templates">Browse templates</ButtonLink></Empty>
      )}
      <div className="cm-grid">
        {visible.map((o) => (
          <DesignCard key={o.id} o={o} to={`/design/${o.id}`} menu={
            <Menu label={`Actions for ${o.name}`}>
              <MenuItem icon="play" onSelect={() => navigate(`/present/${o.id}`)}>Present</MenuItem>
              <MenuItem icon="edit" onSelect={() => setPrompt({ kind: "renameDesign", o })}>Rename</MenuItem>
              <MenuItem icon="grid" onSelect={() => void tryOrNotify(async () => { await duplicateDesign(o); notify("Copy created"); }, "Couldn't duplicate")}>Duplicate</MenuItem>
              <MenuItem icon="file" onSelect={() => setPrompt({ kind: "saveAsTemplate", o })}>Save as template</MenuItem>
              <MenuItem icon="star" onSelect={() => void tryOrNotify(() => setFavorite(o.id, !o.favorite), "Couldn't save")}>{o.favorite ? "Remove from favorites" : "Add to favorites"}</MenuItem>
              <MenuItem icon="calendar" onSelect={() => setRetentionFor(o)}>Keep until…</MenuItem>
              <MenuSeparator />
              {folders.filter((m) => m.id !== o.folder).map((m) => <MenuItem key={m.id} icon="arrow-right" onSelect={() => void tryOrNotify(() => setFolder(o.id, m.id), "Couldn't move")}>Move to {m.name}</MenuItem>)}
              {o.folder && <MenuItem icon="arrow-left" onSelect={() => void tryOrNotify(() => setFolder(o.id, null), "Couldn't move")}>Remove from folder</MenuItem>}
              <MenuItem icon="plus" onSelect={() => setPrompt({ kind: "moveToNewFolder", o })}>Move to a new folder</MenuItem>
              <MenuSeparator />
              <MenuItem icon="trash" danger onSelect={() => void trash(o)}>Delete</MenuItem>
            </Menu>
          } />
        ))}
      </div>
      <RetentionDialog open={retentionFor !== null} name={retentionFor?.name ?? ""} value={retentionFor?.keepUntil} onClose={() => setRetentionFor(null)} onSave={(b) => setRetention(retentionFor!.id, b)} />
      <NameDialog open={prompt !== null} onClose={() => setPrompt(null)} onDone={onName}
        title={prompt?.kind === "renameDesign" ? "Rename design" : prompt?.kind === "renameFolder" ? "Rename folder" : prompt?.kind === "saveAsTemplate" ? "Save as template" : "New folder"}
        label="Name" initial={prompt?.kind === "renameDesign" || prompt?.kind === "saveAsTemplate" ? prompt.o.name : prompt?.kind === "renameFolder" ? prompt.name : ""} />
    </Page>
  );
}
