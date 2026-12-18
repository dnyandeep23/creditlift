/** Groups digits the Indian way: 1,50,000 and 12,34,56,789. */
export function groupIndian(digits: string): string {
  const d = digits.replace(/^0+(?=\d)/, "");
  if (d.length <= 3) return d;
  return (
    d.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + d.slice(-3)
  );
}

/** Formats a stored number for display, e.g. 150000 -> "1,50,000". */
export function formatNumber(n: number, decimals = 2): string {
  if (!Number.isFinite(n)) return "0";
  const [whole, fraction = ""] = Math.abs(n).toFixed(decimals).split(".");
  const trimmed = fraction.replace(/0+$/, "");
  return (
    (n < 0 ? "-" : "") + groupIndian(whole) + (trimmed ? "." + trimmed : "")
  );
}

/**
 * Cleans what the person typed: keeps digits and one decimal point, drops
 * leading zeros, limits decimals and inserts commas as they type.
 * `value` is NaN when the field is empty.
 */
export function normalizeInput(raw: string, decimals: number) {
  const cleaned = raw.replace(/[^\d.]/g, "");
  const dot = cleaned.indexOf(".");
  const hasDot = decimals > 0 && dot !== -1;
  let whole = dot === -1 ? cleaned : cleaned.slice(0, dot);
  const fraction = hasDot
    ? cleaned
        .slice(dot + 1)
        .replace(/\./g, "")
        .slice(0, decimals)
    : "";
  if (hasDot && whole === "") whole = "0";
  const wholeClean = whole.replace(/^0+(?=\d)/, "");
  const display =
    (whole === "" ? "" : groupIndian(wholeClean)) +
    (hasDot ? "." + fraction : "");
  const value =
    display === ""
      ? Number.NaN
      : Number(wholeClean + (fraction ? "." + fraction : ""));
  return { display, value };
}

/** Where the caret should sit after reformatting, counted in digits/dots. */
export function caretFor(display: string, significant: number): number {
  if (significant <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < display.length; i++) {
    if (/[\d.]/.test(display[i])) seen++;
    if (seen === significant) return i + 1;
  }
  return display.length;
}
