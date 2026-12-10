import type { KeyboardEvent } from "react";

/** Letters and spaces only (names, surnames). */
export function sanitizeTextInput(value: string) {
  return value.replace(/[^\p{L}\s]/gu, "");
}

/** Digits only, no leading zeros (quantities, days, counts). */
export function sanitizeIntegerInput(value: string) {
  return value.replace(/\D/g, "").replace(/^0+/, "");
}

/** Digits only, kept as typed (phones, RUC): leading zeros are valid there. */
export function sanitizeDigitsInput(value: string, maxLength?: number) {
  const digits = value.replace(/\D/g, "");
  return maxLength ? digits.slice(0, maxLength) : digits;
}

/** Positive amount with up to two decimals ("11.99"); accepts a comma as the separator. */
export function sanitizeDecimalInput(value: string) {
  const [integerPart, ...decimalParts] = value.replace(",", ".").replace(/[^\d.]/g, "").split(".");
  const integerValue =
    integerPart === "" && decimalParts.length ? "0" : integerPart.replace(/^0+(?=\d)/, "");
  return decimalParts.length ? `${integerValue}.${decimalParts.join("").slice(0, 2)}` : integerValue;
}

function blockKey(event: KeyboardEvent, allowed: RegExp) {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key.length === 1 && !allowed.test(event.key)) event.preventDefault();
}

/** Stops letters, "e", "-" and "+" from being typed in an amount field. */
export function blockNonDecimalKey(event: KeyboardEvent) {
  blockKey(event, /[\d.,]/);
}

/** Stops everything but digits from being typed in a whole-number field. */
export function blockNonIntegerKey(event: KeyboardEvent) {
  blockKey(event, /\d/);
}
