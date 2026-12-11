"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ArrowUpRight, Check, PanelsTopLeft, X } from "lucide-react";
import type { DesignVariant } from "@/lib/types";
// The active design is kept in ./design-variant.ts; this file is only the chooser of the review phase and loads on demand.
export { useDesignVariant, type DesignVariant } from "./design-variant";
const variantNames = ["Panorama", "Neue Perspektive", "Klare Haltung", "Schwarz auf Weiß", "Navy"];

export function DesignReviewSwitcher({
  variant,
  onChange,
}: {
  variant: DesignVariant;
  onChange: (next: DesignVariant) => void;
}) {
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    const outside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", close);
    window.addEventListener("pointerdown", outside);
    return () => {
      window.removeEventListener("keydown", close);
      window.removeEventListener("pointerdown", outside);
    };
  }, [open]);
  return (
    <div className="ws-review-switcher" ref={rootRef}>
      {open && (
        <div className="ws-review-panel" id={id} role="region" aria-label="Website-Entwürfe">
          <div className="ws-review-panel-head">
            <span>Fünf Perspektiven.</span>
            <button
              className="ws-review-close"
              type="button"
              aria-label="Entwurfsauswahl schließen"
              onClick={() => {
                setOpen(false);
                toggleRef.current?.focus();
              }}
            >
              <X size={18} />
            </button>
          </div>
          <div className="ws-review-options">
            {([1, 2, 3, 4, 5] as DesignVariant[]).map(option => (
              <button
                type="button"
                key={option}
                className={`ws-review-option ws-review-option-${option}`}
                aria-pressed={variant === option}
                onClick={() => {
                  onChange(option);
                  setOpen(false);
                  toggleRef.current?.focus();
                }}
              >
                <span className="ws-review-swatch" aria-hidden="true">
                  {option < 3 ? "WS" : "WS"}
                </span>
                <span>
                  <small>Entwurf {option}</small>
                  <strong>{variantNames[option - 1]}</strong>
                </span>
                {variant === option ? <Check size={18} /> : <ArrowUpRight size={18} />}
              </button>
            ))}
          </div>
          <p>Der gewählte Entwurf bleibt beim Seitenwechsel erhalten.</p>
        </div>
      )}
      <button
        type="button"
        ref={toggleRef}
        className="ws-review-fab"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={`Entwurf ${variant} / 5 – Website-Entwurf wählen. Aktuell: ${variantNames[variant - 1]}`}
        onClick={() => setOpen(!open)}
      >
        <PanelsTopLeft size={20} aria-hidden="true" />
        <span className="ws-review-fab-label">
          <span className="ws-review-fab-word">Entwurf </span>
          {variant} / 5
        </span>
        <span className="ws-review-fab-dot" aria-hidden="true" />
      </button>
    </div>
  );
}
