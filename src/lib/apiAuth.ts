import { auth } from '../firebase';

interface CachedSession {
  firebaseUid: string;
  almodearUid: string;
  token: string;
  expiresAt: number;
}

let cachedSession: CachedSession | null = null;

export function clearAlmodearApiSession(): void {
  cachedSession = null;
}

export async function getAlmodearApiToken(almodearUid: string): Promise<string | null> {
  const user = auth.currentUser;
  if (!user || !almodearUid) return null;

  const now = Date.now();
  if (
    cachedSession &&
    cachedSession.firebaseUid === user.uid &&
    cachedSession.almodearUid === almodearUid &&
    cachedSession.expiresAt - now > 60_000
  ) {
    return cachedSession.token;
  }

  try {
    const idToken = await user.getIdToken();
    const res = await fetch('/api/almodear/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken, almodearUid }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { token?: string; expiresInSeconds?: number };
    if (!data.token) return null;

    cachedSession = {
      firebaseUid: user.uid,
      almodearUid,
      token: data.token,
      expiresAt: now + (Number(data.expiresInSeconds || 3600) * 1000),
    };
    return data.token;
  } catch {
    return null;
  }
}

export async function getAlmodearAuthHeaders(
  almodearUid: string
): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const token = await getAlmodearApiToken(almodearUid);
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export function generateSecureApiKeyToken(): string {
  const bytes = new Uint8Array(24);
  window.crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `alm_live_${hex}`;
}

export function extractFriendlyErrorMessage(err: unknown, fallback = 'Operation failed. Please check your inputs and try again.'): string {
  if (err instanceof Error) {
    try {
      const parsed = JSON.parse(err.message) as { error?: string };
      if (parsed && typeof parsed.error === 'string' && parsed.error.trim()) {
        return parsed.error;
      }
    } catch {
      // not JSON
    }
    return err.message || fallback;
  }
  return typeof err === 'string' && err.trim() ? err : fallback;
}
