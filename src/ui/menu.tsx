import * as RM from "@radix-ui/react-dropdown-menu";
import type { ReactNode } from "react";
import { Icon, type IconName } from "../kit";

/** A menu behind three dots. Radix provides the behavior; the styling is in pages.css. */
export function Menu({ label, children }: { label: string; children: ReactNode }) {
  return (
    <RM.Root modal={false}>
      <RM.Trigger asChild>
        <button type="button" className="cm-dots" aria-label={label}><span aria-hidden /></button>
      </RM.Trigger>
      <RM.Portal>
        <RM.Content className="cm-menu on-ink" align="end" sideOffset={4} collisionPadding={12}>{children}</RM.Content>
      </RM.Portal>
    </RM.Root>
  );
}

export function MenuItem({ icon, danger, onSelect, children }: { icon: IconName; danger?: boolean; onSelect: () => void; children: ReactNode }) {
  return <RM.Item className="cm-menu__item" data-danger={danger || undefined} onSelect={onSelect}><Icon name={icon} size={16} />{children}</RM.Item>;
}
export const MenuSeparator = () => <RM.Separator className="cm-menu__line" />;
