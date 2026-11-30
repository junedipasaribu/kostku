/**
 * Accepts only same-site absolute paths (e.g. /api/uploads/rooms/x.jpg) or https URLs.
 * Rejects javascript:, data:, protocol-relative (//host), backslash tricks and control characters.
 * Returns the normalised value, "" for empty input, or null when the value is not allowed.
 */
export function safeAssetUrl(value: unknown, maxLength = 1000): string | null {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.length > maxLength || /[\u0000-\u001f\u007f\\\s]/.test(trimmed)) return null;
  if (trimmed.startsWith("/")) return trimmed.startsWith("//") ? null : trimmed;
  try {
    const url = new URL(trimmed);
    return url.protocol === "https:" && !url.username && !url.password ? trimmed : null;
  } catch {
    return null;
  }
}

/** Keeps only digits so a phone number is safe to place in a wa.me path. */
export function whatsappDigits(value: unknown): string {
  return typeof value === "string" ? value.replace(/\D/g, "").slice(0, 20) : "";
}
