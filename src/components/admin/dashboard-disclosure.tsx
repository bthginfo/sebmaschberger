"use client";

import type { ReactNode, Ref, SyntheticEvent } from "react";
import { ChevronDown } from "lucide-react";
import styles from "./dashboard-clarity.module.css";

/**
 * The one disclosure of the overview: a padded header with an optional icon, the title and a chevron on the right.
 * `card` stands on its own like the other overview cards, `inline` sits inside a card (details, sub-lists).
 */
export function DashboardDisclosure({
  title,
  icon,
  children,
  variant = "card",
  detailsRef,
  onToggle,
}: {
  title: ReactNode;
  icon?: ReactNode;
  children: ReactNode;
  variant?: "card" | "inline";
  detailsRef?: Ref<HTMLDetailsElement>;
  onToggle?: (event: SyntheticEvent<HTMLDetailsElement>) => void;
}) {
  return (
    <details
      ref={detailsRef}
      className={variant === "inline" ? styles.inlineDisclosure : styles.disclosure}
      onToggle={onToggle}
    >
      <summary>
        {icon && (
          <span className={styles.disclosureIcon} aria-hidden="true">
            {icon}
          </span>
        )}
        <span className={styles.disclosureTitle}>{title}</span>
        <ChevronDown size={18} strokeWidth={2} className={styles.chevron} aria-hidden="true" />
      </summary>
      <div className={styles.disclosureBody}>{children}</div>
    </details>
  );
}
