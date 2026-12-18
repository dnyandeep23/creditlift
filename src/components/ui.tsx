"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { Icon } from "@iconify/react";
import { caretFor, formatNumber, normalizeInput } from "@/lib/format";
import "@/features/profile/profile.css";
export function I({
  name,
  className = "",
}: {
  name: string;
  className?: string;
}) {
  return <Icon icon={`ph:${name}`} className={className} aria-hidden="true" />;
}
/**
 * A plain text input for numbers. It adds Indian-style commas while typing,
 * clears a leading 0 on focus so the person can type straight away, and
 * never forces a value back in while the field is being edited.
 */
export function NumberField({
  label,
  value,
  onChange,
  onFocus,
  onBlur,
  max,
  min = 0,
  step = "any",
  prefix,
  suffix,
  large = false,
  hint,
  blankZero = false,
  placeholder = "0",
  className = "",
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  max?: number;
  min?: number;
  step?: number | "any";
  prefix?: string;
  suffix?: string;
  large?: boolean;
  hint?: string;
  blankZero?: boolean;
  placeholder?: string;
  className?: string;
}) {
  const integer = step === 1;
  const decimals = integer ? 0 : 2;
  const ceiling = max ?? 1e10;
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (caret.current !== null && input.current) {
      input.current.setSelectionRange(caret.current, caret.current);
      caret.current = null;
    }
  });
  const field = (
    <input
      ref={input}
      type="text"
      inputMode={integer ? "numeric" : "decimal"}
      autoComplete="off"
      placeholder={placeholder}
      value={
        focused
          ? text
          : value === 0 && blankZero
            ? ""
            : formatNumber(value, decimals)
      }
      onFocus={() => {
        setText(value === 0 ? "" : formatNumber(value, decimals));
        setFocused(true);
        onFocus?.();
      }}
      onBlur={() => {
        setFocused(false);
        const typed = normalizeInput(text, decimals).value;
        onChange(
          Math.min(ceiling, Math.max(min, Number.isFinite(typed) ? typed : min)),
        );
        onBlur?.();
      }}
      onChange={(e) => {
        const raw = e.target.value;
        const position = e.target.selectionStart ?? raw.length;
        const significant = raw.slice(0, position).replace(/[^\d.]/g, "").length;
        const next = normalizeInput(raw, decimals);
        let { display, value: n } = next;
        if (Number.isFinite(n) && n > ceiling) {
          n = ceiling;
          display = formatNumber(ceiling, decimals);
        }
        setText(display);
        caret.current = caretFor(display, significant);
        onChange(Number.isFinite(n) ? n : min);
      }}
    />
  );
  return (
    <label
      className={`field${large ? " field-large" : ""}${className ? " " + className : ""}`}
    >
      <span>{label}</span>
      {prefix || suffix ? (
        <span
          className={`affix-wrap${prefix ? " has-prefix" : ""}${suffix ? " has-suffix" : ""}`}
        >
          {prefix && <i className="affix">{prefix}</i>}
          {field}
          {suffix && <i className="affix end">{suffix}</i>}
        </span>
      ) : (
        field
      )}
      {hint && <small className="field-hint">{hint}</small>}
    </label>
  );
}
