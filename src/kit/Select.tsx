import { useId } from "react";
import * as RS from "@radix-ui/react-select";
import { Icon } from "./Icon";
import { FieldWrapper } from "./Field";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface SelectProps {
  label?: string;
  /** Accessible name when there is no visible label. */
  ariaLabel?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  disabled?: boolean;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  className?: string;
  name?: string;
}

// Radix reserves the empty string; map it to a sentinel so "" can still be a real choice.
const EMPTY = " ez-empty";
const toRadix = (v: string) => (v === "" ? EMPTY : v);
const fromRadix = (v: string) => (v === EMPTY ? "" : v);

export function Select({
  label, ariaLabel, hint, error, required, disabled, value, onChange, options, placeholder, className, name,
}: SelectProps) {
  const id = useId();
  return (
    <FieldWrapper label={label} hint={hint} error={error} required={required} id={id} errorId={`${id}-err`} hintId={`${id}-hint`}>
      <RS.Root value={toRadix(value)} onValueChange={(v) => onChange(fromRadix(v))} disabled={disabled} required={required} name={name}>
        <RS.Trigger
          id={id}
          className={["ez-select__trigger", className].filter(Boolean).join(" ")}
          aria-label={label ? undefined : ariaLabel}
          aria-invalid={error ? true : undefined}
        >
          <RS.Value placeholder={placeholder} />
          <RS.Icon className="ez-select__caret"><Icon name="chevron-down" size={18} /></RS.Icon>
        </RS.Trigger>
        <RS.Portal>
          <RS.Content className="ez-select__content" position="popper" sideOffset={4} collisionPadding={8}>
            <RS.ScrollUpButton className="ez-select__scroll"><Icon name="chevron-up" size={16} /></RS.ScrollUpButton>
            <RS.Viewport className="ez-select__viewport">
              {options.map((o) => (
                <RS.Item key={o.value} value={toRadix(o.value)} disabled={o.disabled} className="ez-select__item">
                  <RS.ItemText>{o.label}</RS.ItemText>
                  <span className="ez-select__check"><RS.ItemIndicator><Icon name="check" size={16} /></RS.ItemIndicator></span>
                </RS.Item>
              ))}
            </RS.Viewport>
            <RS.ScrollDownButton className="ez-select__scroll"><Icon name="chevron-down" size={16} /></RS.ScrollDownButton>
          </RS.Content>
        </RS.Portal>
      </RS.Root>
    </FieldWrapper>
  );
}
