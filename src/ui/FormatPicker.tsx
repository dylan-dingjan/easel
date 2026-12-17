import { FORMAT_GROUPS, formatSizeLabel, type SizeFormat } from "@/lib/sizes";

/** The shape of a format to scale, so portrait and landscape are obvious at a glance. */
export function FormatTile({ f, onPick, busy }: { f: SizeFormat; onPick: (f: SizeFormat) => void; busy?: boolean }) {
  return (
    <button type="button" className="cm-format" onClick={() => onPick(f)} disabled={busy}>
      <span className="cm-format__box" aria-hidden>
        <span style={{ aspectRatio: `${f.width} / ${f.height}`, ...(f.width / f.height > 1.3 ? { width: "100%" } : { height: "100%" }) }} />
      </span>
      <span className="cm-format__name">{f.label}</span>
      <span className="cm-format__size">{formatSizeLabel(f)}</span>
    </button>
  );
}

export function FormatList({ query, onPick, busy }: { query: string; onPick: (f: SizeFormat) => void; busy?: boolean }) {
  const q = query.trim().toLowerCase();
  const groups = FORMAT_GROUPS
    .map((g) => ({ ...g, sizes: g.sizes.filter((f) => !q || `${f.label} ${g.label} ${f.width} ${f.height}`.toLowerCase().includes(q)) }))
    .filter((g) => g.sizes.length);
  if (!groups.length) return <p className="cm-dim">No formats found. Enter your own size above.</p>;
  return groups.map((g) => (
    <section key={g.id} className="cm-group">
      <h2 className="cm-group__title">{g.label}</h2>
      <div className="cm-formats">{g.sizes.map((f) => <FormatTile key={f.id} f={f} onPick={onPick} busy={busy} />)}</div>
    </section>
  ));
}
