import * as RD from "@radix-ui/react-dialog";
import type { ReactNode } from "react";
import { Icon } from "./Icon";

/** Radix provides the behaviour (focus trap, escape, scroll lock, aria); the look is ours. */
export function Dialog({
  open, onOpenChange, title, description, children, footer, wide = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  /** A wider dialog, for content that would get cramped in one narrow column. */
  wide?: boolean;
}) {
  return (
    <RD.Root open={open} onOpenChange={onOpenChange}>
      <RD.Portal>
        <RD.Overlay className="ez-overlay" />
        <RD.Content className="ez-dialog" data-wide={wide || undefined}>
          <div className="ez-dialog__head">
            <div className="ez-dialog__title">
              <RD.Title asChild><h2 className="t-h2">{title}</h2></RD.Title>
              {description ? (
                <RD.Description asChild><p className="ez-dialog__desc">{description}</p></RD.Description>
              ) : (
                <RD.Description className="ez-visually-hidden">{title}</RD.Description>
              )}
            </div>
            <RD.Close className="ez-dialog__close" aria-label="Close">
              <Icon name="close" size={18} />
            </RD.Close>
          </div>
          {children}
          {footer && <div className="ez-dialog__foot">{footer}</div>}
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  );
}

export const DialogClose = RD.Close;
