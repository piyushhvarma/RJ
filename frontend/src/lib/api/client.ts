import { clearSession, getActiveBook } from '@/lib/auth/session';

export const API_BASE_URL = '/api/erp';

export function mediaUrl(value: string): string {
  if (!value.includes('/uploads/') || value.startsWith('data:')) return value;
  const backend = new URL(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000');
  try {
    const url = new URL(value, backend);
    if (url.origin === backend.origin && url.pathname.startsWith('/uploads/')) {
      return API_BASE_URL + url.pathname + '?book=' + getActiveBook();
    }
  } catch { /* Legacy non-URL media references are handled by the browser. */ }
  return value;
}

export class ApiError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly error?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (res.ok) {
    // 204 No Content or empty bodies
    const text = await res.text();
    if (!text) return undefined as T;
    return JSON.parse(text) as T;
  }

  // Try to parse the NestJS error envelope
  let body: { statusCode?: number; message?: string; error?: string } = {};
  try {
    body = await res.json();
  } catch {
    // Not JSON
  }

  const message =
    typeof body.message === 'string'
      ? body.message
      : Array.isArray(body.message)
        ? (body.message as string[]).join('; ')
        : `HTTP ${res.status}`;

  if (res.status === 401 && typeof window !== 'undefined' && window.location.pathname !== '/login') {
    await clearSession();
    if (typeof window !== 'undefined') {
      window.location.href = '/login';
    }
  }

  throw new ApiError(res.status, message, body.error);
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const book = getActiveBook();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-book': book,
    ...(options.headers as Record<string, string>),
  };

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  return handleResponse<T>(res);
}
