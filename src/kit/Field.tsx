import { useId, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";

interface Base {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
}

export function FieldWrapper({
  label, hint, error, required, id, errorId, hintId, children,
}: Omit<Base, "label"> & { label?: string; id: string; errorId: string; hintId: string; children: ReactNode }) {
  return (
    <div className="ez-field">
      {label && (
        <label className="ez-field__label" htmlFor={id}>
          {label}
          {required && <span className="ez-field__req" aria-hidden>*</span>}
        </label>
      )}
      {children}
      {hint && !error && <span id={hintId} className="ez-field__hint">{hint}</span>}
      {error && <span id={errorId} className="ez-field__error" role="alert">{error}</span>}
    </div>
  );
}

export function Field({ label, hint, error, required, className, ...rest }: Base & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <FieldWrapper label={label} hint={hint} error={error} required={required} id={id} errorId={`${id}-err`} hintId={`${id}-hint`}>
      <input
        id={id}
        className={["ez-field__control", className].filter(Boolean).join(" ")}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined}
        required={required}
        {...rest}
      />
    </FieldWrapper>
  );
}

export function TextArea({ label, hint, error, required, className, ...rest }: Base & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <FieldWrapper label={label} hint={hint} error={error} required={required} id={id} errorId={`${id}-err`} hintId={`${id}-hint`}>
      <textarea
        id={id}
        className={["ez-field__control", className].filter(Boolean).join(" ")}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined}
        required={required}
        {...rest}
      />
    </FieldWrapper>
  );
}
