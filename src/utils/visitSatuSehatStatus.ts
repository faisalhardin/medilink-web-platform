/** Visit SATUSEHAT status codes (not Room error_name). */
const LABELS: Record<string, string> = {
  encounter_room_not_ready: 'servicePoint.not_ready',
};

/**
 * Maps a visit SATUSEHAT status to an i18n key, or null when unknown.
 * Callers translate the key; unknown statuses stay untranslated raw codes.
 */
export function visitSatuSehatStatusKey(
  status: string | null | undefined
): string | null {
  if (!status) return null;
  return LABELS[status] ?? null;
}

export function visitSatuSehatStatusLabel(
  status: string | null | undefined,
  t: (key: string) => string
): string {
  const key = visitSatuSehatStatusKey(status);
  if (key) return t(key);
  return status ?? '';
}
