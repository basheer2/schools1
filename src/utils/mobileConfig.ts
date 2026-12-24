export const DEFAULT_MOBILE_API_BASE_URL = 'https://schools1.ai.studio';

export interface ApiBaseResolutionInput {
  envBaseUrl?: string | null;
  isNativePlatform?: boolean;
  protocol?: string;
}

export function normalizeBaseUrl(raw?: string | null): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  return trimmed.replace(/\/+$/, '');
}

/**
 * Resolves the backend API origin:
 * 1. Explicit `VITE_API_BASE_URL` always wins (normalized without trailing slash).
 * 2. When running inside Capacitor native mobile shell (or capacitor/ionic/file scheme),
 *    defaults to `https://schools1.ai.studio` so compiled APKs/IPAs reach production.
 * 3. When running on the same-origin web deployment/preview, returns '' so relative
 *    `/api/...` calls hit the local Express server seamlessly without CORS issues.
 */
export function resolveApiBaseUrl(input: ApiBaseResolutionInput = {}): string {
  const explicit = normalizeBaseUrl(input.envBaseUrl);
  if (explicit) {
    return explicit;
  }
  const protocol = (input.protocol ?? '').toLowerCase();
  const isMobileScheme =
    protocol === 'capacitor:' || protocol === 'ionic:' || protocol === 'file:';
  if (input.isNativePlatform || isMobileScheme) {
    return DEFAULT_MOBILE_API_BASE_URL;
  }
  return '';
}

export function resolveApiUrl(url: string, baseUrl: string): string {
  const trimmedUrl = url.trim();
  if (/^https?:\/\//i.test(trimmedUrl)) {
    return trimmedUrl;
  }
  const normalizedBase = normalizeBaseUrl(baseUrl);
  if (!normalizedBase) {
    return trimmedUrl;
  }
  const normalizedPath = trimmedUrl.startsWith('/') ? trimmedUrl : `/${trimmedUrl}`;
  return `${normalizedBase}${normalizedPath}`;
}

export interface BackButtonLocationState {
  hash: string;
  search: string;
  historyLength: number;
  hasOpenDialog?: boolean;
}

export type BackButtonAction = 'close-dialog' | 'history-back' | 'go-portal' | 'exit-app';

/**
 * Decides how Android hardware Back Button should behave so pressing Back
 * navigates cleanly inside Najah instead of abruptly closing the app.
 */
export function resolveBackButtonAction(state: BackButtonLocationState): BackButtonAction {
  if (state.hasOpenDialog) {
    return 'close-dialog';
  }
  const normalizedHash = state.hash.replace(/^#\/?/, '').trim().toLowerCase();
  const hasSchoolQuery = new URLSearchParams(state.search).has('school');
  const hasResetToken = new URLSearchParams(state.search).has('reset_token');
  const isAtRootPortal =
    (!normalizedHash || normalizedHash === 'portal') && !hasSchoolQuery && !hasResetToken;

  if (!isAtRootPortal) {
    return state.historyLength > 1 ? 'history-back' : 'go-portal';
  }
  if (state.historyLength > 1) {
    return 'history-back';
  }
  return 'exit-app';
}
