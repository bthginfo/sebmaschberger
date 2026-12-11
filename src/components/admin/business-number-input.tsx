"use client";
import { useEffect, useRef, useState } from "react";
import { formatBusinessNumber, parseBusinessNumber } from "@/lib/business/number-input";
import { Input } from "./admin-ui";
/** Preserve commas and incomplete input; never silently clamp a financial value. */
export function BusinessNumberInput({
  value,
  onChange,
  money = false,
  optional = false,
  min = 0,
  max = 100000000,
  decimals = 2,
  disabled,
  label,
}: {
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  money?: boolean;
  optional?: boolean;
  min?: number;
  max?: number;
  decimals?: number;
  disabled?: boolean;
  label?: string;
}) {
  const [draft, setDraft] = useState(() => formatBusinessNumber(value, money)),
    [touched, setTouched] = useState(false),
    focused = useRef(false);
  useEffect(() => {
    if (!focused.current && Number.isFinite(value)) setDraft(formatBusinessNumber(value, money));
  }, [value, money]);
  const parse = (raw: string) => parseBusinessNumber(raw, { money, optional, min, max, decimals });
  // An untouched empty required field is not an error yet; a typed value that cannot be used is.
  const invalid = Number.isNaN(parse(draft)) && (touched || Boolean(draft.trim()));
  return (
    <Input
      aria-label={label}
      aria-invalid={invalid || undefined}
      disabled={disabled}
      inputMode={decimals ? "decimal" : "numeric"}
      value={draft}
      onFocus={() => {
        focused.current = true;
      }}
      onChange={e => {
        setDraft(e.target.value);
        onChange(parse(e.target.value));
      }}
      onBlur={() => {
        focused.current = false;
        setTouched(true);
        const n = parse(draft);
        if (n === undefined || Number.isFinite(n)) setDraft(formatBusinessNumber(n, money));
      }}
    />
  );
}
