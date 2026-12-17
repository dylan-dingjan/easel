import { useEffect, useState } from "react";
import { Button, Skeleton, useConfirm } from "../kit";
import { restoreFromTrash, deletePermanently, watchDesigns, type DesignSummary } from "../data/designs";
import { touchMedia, watchMedia, trashedMedia, type MediaItem } from "../data/media";
import { TRASH_DAYS, retentionLabel } from "../data/retention";
import { Empty, Page } from "../ui/page";
import { Menu, MenuItem } from "../ui/menu";
import { DesignCard } from "../ui/DesignCard";
import { notify, tryOrNotify } from "../ui/notify";

export function Trash() {
  const confirm = useConfirm();
  const [list, setList] = useState<DesignSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => watchDesigns((l) => setList(l.filter((o) => o.trashedAt)), (e) => setError(e.message)), []);

  const [media, setMedia] = useState<MediaItem[]>([]);
  useEffect(() => watchMedia(() => void trashedMedia().then(setMedia)), []);

  return (
    <Page label="Library" title="Trash" actions={list?.length ? <Button variant="danger" onClick={() => void (async () => {
      if (!(await confirm({ title: "Empty the trash?", text: `${list.length} ${list.length === 1 ? "design" : "designs"} and their versions will be deleted for good.`, danger: true, confirmLabel: "Empty trash" }))) return;
      await tryOrNotify(async () => { for (const o of list) await deletePermanently(o.id); }, "Couldn't empty the trash");
    })()}>Empty trash</Button> : undefined}>
      <p className="cm-dim" style={{ marginBottom: "var(--s5)" }}>Items in the trash are deleted for good after {TRASH_DAYS} days.</p>
      {error && <p role="alert">Couldn't load the trash: {error}</p>}
      {!list && !error && <Skeleton height="12rem" />}
      {list && !list.length && !media.length && <Empty title="The trash is empty" />}
      <div className="cm-grid">
        {(list ?? []).map((o) => (
          <DesignCard key={o.id} o={o} menu={
            <Menu label={`Actions for ${o.name}`}>
              <MenuItem icon="refresh" onSelect={() => void tryOrNotify(async () => { await restoreFromTrash(o); notify("Restored", o.name); }, "Couldn't restore")}>Restore</MenuItem>
              <MenuItem icon="trash" danger onSelect={() => void (async () => {
                if (await confirm({ title: `Delete ${o.name} for good?`, text: "This can't be undone.", danger: true })) await tryOrNotify(() => deletePermanently(o.id), "Couldn't delete");
              })()}>Delete for good</MenuItem>
            </Menu>
          } />
        ))}
        {media.map((m) => (
          <article key={m.id} className="cm-card">
            <div className="cm-card__box">{m.mime.startsWith("image/") ? <div role="img" aria-label={m.name} style={{ width: "100%", height: "100%", background: `url("${m.url}") center / contain no-repeat` }} /> : <span className="cm-dim">{m.mime.startsWith("video/") ? "Video" : "Audio"}</span>}</div>
            <div className="cm-card__foot">
              <div className="cm-card__text"><p className="cm-card__name">{m.name}</p><p className="cm-card__meta" data-soon={retentionLabel(m, m.createdAt).soon || undefined}>{retentionLabel(m, m.createdAt).text}</p></div>
              <Menu label={`Actions for ${m.name}`}><MenuItem icon="refresh" onSelect={() => void tryOrNotify(async () => { await touchMedia(m.id); setMedia(await trashedMedia()); notify("Restored", m.name); }, "Couldn't restore")}>Restore</MenuItem></Menu>
            </div>
          </article>
        ))}
      </div>
    </Page>
  );
}
