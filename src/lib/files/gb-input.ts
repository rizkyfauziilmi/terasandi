import { BYTES_PER_GB } from "@/lib/files/record";

// Accepts both "." and "," as the decimal separator so values below 1 GB
// (for example "0.5" or "0,5") can be entered.
export const GB_INPUT_PATTERN = /^\d+(?:[.,]\d+)?$/;

export function parseGbInput(value: string) {
  return Number(value.trim().replace(",", "."));
}

export function toGbString(bytes: number) {
  return String(Number((bytes / BYTES_PER_GB).toFixed(4)));
}
