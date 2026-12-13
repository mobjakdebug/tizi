export async function parseJsonResponse<T = Record<string, unknown>>(res: Response): Promise<T> {
  const text = await res.text();
  const trimmed = text.trim();

  if (!trimmed) {
    if (!res.ok) {
      throw new Error(`Request failed with HTTP ${res.status}`);
    }
    return {} as T;
  }

  if (trimmed.startsWith('<')) {
    throw new Error(
      `API returned HTML instead of JSON (HTTP ${res.status || 502}). Check server deployment and API routes.`
    );
  }

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const preview = trimmed.replace(/\s+/g, ' ').slice(0, 120);
    throw new Error(
      `API returned non-JSON response (HTTP ${res.status || 500}): ${preview}`
    );
  }
}

export function shouldDisableRealtimeWebSocket(
  hostname: string,
  failedWithoutOpenCount: number,
  isServerless?: boolean
): boolean {
  if (isServerless) {
    return true;
  }
  const cleanHost = (hostname || '').trim().toLowerCase();
  if (cleanHost.endsWith('.vercel.app')) {
    return true;
  }
  return failedWithoutOpenCount >= 3;
}
