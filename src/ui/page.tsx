import type { ReactNode } from "react";
import { Container, Section, SectionHead } from "../kit";
import "./pages.css";

/** The standard page frame for the overview pages. */
export function Page({ label, title, actions, children }: { label: string; title: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <Section>
      <Container>
        <SectionHead label={label} />
        <div className="cm-head">
          <h1>{title}</h1>
          {actions && <div className="cm-head__actions">{actions}</div>}
        </div>
        {children}
      </Container>
    </Section>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="cm-empty"><p className="cm-empty__title">{title}</p>{children}</div>;
}
