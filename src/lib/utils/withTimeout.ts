/** Reject a promise if it takes longer than `ms`. */
export function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label: string,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(
      () =>
        reject(
          new Error(`${label} timed out after ${Math.round(ms / 1000)}s`),
        ),
      ms,
    );
    promise.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (err) => {
        clearTimeout(t);
        reject(err);
      },
    );
  });
}

/** Run async work with a hard timeout; never let the rejection escape uncaught. */
export async function safeTimed<T>(
  work: () => Promise<T>,
  ms: number,
  label: string,
): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  try {
    const value = await withTimeout(work(), ms, label);
    return { ok: true, value };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[safeTimed] ${label}`, err);
    return { ok: false, error: message };
  }
}
