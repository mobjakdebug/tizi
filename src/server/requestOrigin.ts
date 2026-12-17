interface BrowserRequest {
  host?: string;
  protocol: string;
}

function parseOrigin(value: string): string | undefined {
  try {
    const url = new URL(value);
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.pathname !== '/' ||
      url.search ||
      url.hash
    )
      return undefined;
    return url.origin;
  } catch {
    return undefined;
  }
}

export function isAllowedBrowserOrigin(
  origin: string,
  request: BrowserRequest,
  env: NodeJS.ProcessEnv = process.env
): boolean {
  const browserOrigin = parseOrigin(origin);
  if (!browserOrigin) return false;

  // Vercel terminates HTTPS before the function's HTTP connection.
  const onVercel = env.VERCEL === '1';
  const protocol = onVercel && env.VERCEL_ENV !== 'development' ? 'https' : request.protocol;
  const requestOrigin = request.host ? parseOrigin(`${protocol}://${request.host}`) : undefined;
  const publicOrigin = env.PUBLIC_ORIGIN?.trim();
  if (!publicOrigin) return browserOrigin === requestOrigin;
  if (browserOrigin === parseOrigin(publicOrigin)) return true;

  // Preview aliases can inherit production configuration, but never trust a
  // wildcard vercel.app origin or a client-supplied X-Forwarded-Host.
  return onVercel && env.VERCEL_ENV === 'preview' && browserOrigin === requestOrigin;
}
