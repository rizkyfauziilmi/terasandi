export const DEFAULT_UPLOAD_CONCURRENCY = 4;
export const MIN_UPLOAD_CONCURRENCY = 1;
export const MAX_UPLOAD_CONCURRENCY = 16;

export function clampUploadConcurrency(value: number) {
  if (!Number.isFinite(value)) {
    return DEFAULT_UPLOAD_CONCURRENCY;
  }

  return Math.min(
    MAX_UPLOAD_CONCURRENCY,
    Math.max(MIN_UPLOAD_CONCURRENCY, Math.floor(value)),
  );
}
