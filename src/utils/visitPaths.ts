/** A visit serial or id as it appears in a URL. The string is kept as is, so large values are never rounded. */
export function isVisitUrlValue(value: string | undefined): value is string {
  return value !== undefined && /^[1-9]\d*$/.test(value);
}

/** Path of the visit detail page, or null when the visit has no usable serial. */
export function visitDetailPath(serial: number | string | null | undefined): string | null {
  const value = String(serial);
  return isVisitUrlValue(value) ? `/visits/${value}` : null;
}

/** Path of the visit's diagnosis page, or null when the visit has no usable serial. */
export function visitDiagnosisPath(serial: number | string | null | undefined): string | null {
  const detailPath = visitDetailPath(serial);
  return detailPath && `${detailPath}/diagnosis`;
}
