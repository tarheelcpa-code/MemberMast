/** Digits of a US/Canada number without its leading country code 1. */
function nationalDigits(input: string): string {
  return input.replace(/\D/g, "").replace(/^1/, "");
}

/** Extensions ("x12") and international numbers ("+44 …") are left as entered. */
function isFreeform(input: string): boolean {
  return /[a-z#]/i.test(input) || /^\s*\+(?!1)/.test(input);
}

/** "9195550142" / "+1 919.555.0142" -> "(919) 555-0142". Anything else is only trimmed. */
export function formatPhone(input: string | null | undefined): string | null {
  const s = (input ?? "").trim();
  if (!s) return null;
  const d = nationalDigits(s);
  if (isFreeform(s) || d.length !== 10) return s;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

/** Formats a number that is still being typed: "91955501" -> "(919) 555-01". */
export function formatPhoneAsTyped(input: string): string {
  if (isFreeform(input) || /^\s*\+/.test(input)) return input;
  const d = nationalDigits(input);
  if (d.length < 4) return input;
  if (d.length > 10) return input.replace(/\D/g, "");
  if (d.length < 7) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}
