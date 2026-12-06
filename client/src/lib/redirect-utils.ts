const AUTH_PATHS = new Set(['/login', '/register', '/admin/login']);
const DUMMY_ORIGIN = 'https://pendingpush.local';

/**
 * Validates and normalizes an internal redirect path, preventing open redirects
 * and auth-page redirect loops.
 */
export function getSafeRedirectPath(
  rawTarget: string | null | undefined,
  fallback = '/dashboard'
): string {
  if (!rawTarget) return fallback;
  const trimmed = rawTarget.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }
  if (/[\x00-\x1f]/.test(trimmed)) {
    return fallback;
  }

  try {
    const parsed = new URL(trimmed, DUMMY_ORIGIN);
    if (parsed.origin !== DUMMY_ORIGIN) {
      return fallback;
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, '') || '/';
    if (AUTH_PATHS.has(cleanPath)) {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

/**
 * Builds an auth route URL preserving a safe `next` return target.
 */
export function buildAuthHref(
  authRoute: '/login' | '/register',
  nextTarget?: string | null
): string {
  const safeNext = getSafeRedirectPath(nextTarget, '');
  if (!safeNext) return authRoute;
  return `${authRoute}?next=${encodeURIComponent(safeNext)}`;
}

/**
 * Returns the current relative browser URL (`pathname + search + hash`),
 * optionally overriding the hash anchor. Safe during SSR.
 */
export function getCurrentRelativeUrl(hashOverride?: string): string {
  if (typeof window === 'undefined') {
    return hashOverride ? `/${hashOverride.startsWith('#') ? hashOverride : `#${hashOverride}`}` : '/';
  }
  const hash =
    hashOverride !== undefined
      ? hashOverride
        ? hashOverride.startsWith('#')
          ? hashOverride
          : `#${hashOverride}`
        : ''
      : window.location.hash || '';
  return `${window.location.pathname}${window.location.search}${hash}`;
}

/**
 * Produces a clean, human-readable label for a safe internal redirect target
 * so banners and welcome messages never expose raw UUIDs or URL hashes.
 */
export function describeRedirectTarget(rawTarget: string | null | undefined): string {
  const safePath = getSafeRedirectPath(rawTarget, '/dashboard');
  const pathname = safePath.split(/[?#]/)[0] || '/';

  if (pathname === '/') return 'the Home feed';
  if (pathname === '/confessions') return 'the Confessions space';
  if (pathname === '/articles') return 'the Articles space';
  if (pathname.startsWith('/articles/')) return 'the article you were reading';
  if (pathname === '/dev-logs') return 'the Dev Logs space';
  if (pathname.startsWith('/dev-logs/')) return 'the dev log you were reading';
  if (pathname === '/tutorials') return 'the Tutorials space';
  if (pathname.startsWith('/tutorials/')) return 'the tutorial you were viewing';
  if (pathname === '/random') return 'Surprise Me';
  if (pathname === '/studio') return 'Author Studio';
  if (pathname === '/dashboard') return 'your dashboard';
  if (pathname === '/settings') return 'your settings';
  if (pathname === '/preferences') return 'your preferences';
  if (pathname.startsWith('/profile/')) return 'that author profile';
  return 'where you left off';
}
