import { useEffect, useState } from "react";
import { Button, Chip, Dialog, Field } from "../kit";
import { formatDate, TRASH_DAYS, type Retention } from "../data/retention";
import { notify, tryOrNotify } from "./notify";

type Choice = "forever" | "date";
const toInput = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const monthsFromNow = (n: number) => { const d = new Date(); d.setMonth(d.getMonth() + n); return toInput(d); };
/** Up to and including that day, so the end of it. */
const endOf = (input: string) => new Date(`${input}T23:59:59`).getTime();

/**
 * Choose how long a design or upload is kept. The default is forever; optionally
 * pick a last day, after which it moves to the trash.
 *
 * Props: `name` is the item's name, `value` the current retention, `onClose` closes
 * the dialog and `onSave` stores the new retention.
 */
export function RetentionDialog({ open, name, value, onClose, onSave, upload }: {
  open: boolean; name: string; value: Retention; onClose: () => void; onSave: (b: Retention) => Promise<unknown>; upload?: boolean;
}) {
  const [choice, setChoice] = useState<Choice>("forever");
  const [day, setDay] = useState("");
  useEffect(() => {
    if (!open) return;
    setChoice(typeof value === "number" ? "date" : "forever");
    setDay(typeof value === "number" ? toInput(new Date(value)) : monthsFromNow(3));
  }, [open, value]);
  const until = endOf(day);
  const valid = choice !== "date" || until > Date.now();

  const save = async () => {
    const r: Retention = choice === "date" ? until : null;
    if (!(await tryOrNotify(async () => { await onSave(r); return true; }, "Couldn't save"))) return;
    notify(choice === "date" ? `Kept until ${formatDate(until)}` : "Kept forever", name);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }} title="How long to keep it?"
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!valid} onClick={() => void save()}>Save</Button></>}>
      <div className="cm-choices" role="radiogroup" aria-label={`How long to keep ${name}`}>
        {([
          ["forever", "Forever", upload ? "Stays in your media library until you remove it." : "Stays until you delete it yourself."],
          ["date", "Until a date", "You pick the last day. After that it moves to the trash."],
        ] as const).map(([id, title, hint]) => (
          <button key={id} type="button" role="radio" aria-checked={choice === id} className="cm-choice" onClick={() => setChoice(id)}>
            <b>{title}</b><span>{hint}</span>
          </button>
        ))}
      </div>
      {choice === "date" && (
        <div className="cm-date">
          <Field label="Last day" type="date" value={day} min={toInput(new Date())} onChange={(e) => setDay(e.target.value)} />
          <div className="cm-folders" style={{ marginBottom: 0 }}>
            {([[3, "3 months"], [6, "6 months"], [12, "1 year"]] as const).map(([n, l]) => <Chip key={n} active={day === monthsFromNow(n)} onClick={() => setDay(monthsFromNow(n))}>{l}</Chip>)}
          </div>
          <p className="cm-dim t-meta">Items in the trash are deleted for good after {TRASH_DAYS} days.</p>
        </div>
      )}
    </Dialog>
  );
}
