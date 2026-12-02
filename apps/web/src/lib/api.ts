const API_BASE = (import.meta as any).env?.VITE_API_URL ?? '';

export interface LoginResponse {
  token?: string;
  user?: { userId: string; organizationId: string; email: string; name: string; role: string };
  mfa_required?: boolean;
  challenge?: string;
  message?: string;
  code?: string;
}

export interface VerifyMfaResponse {
  token?: string;
  user?: { userId: string; organizationId: string; email: string; name: string; role: string };
  message?: string;
  code?: string;
}

async function request<T>(path: string, opts: RequestInit = {}, token?: string | null): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(opts.headers as any) };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, { ...opts, headers });
  const text = await res.text();
  let data: any = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  if (!res.ok) return { ...data, status: res.status } as T;
  return data as T;
}

export async function login(loginId: string, password: string, _mfa = true): Promise<LoginResponse> {
  return request<LoginResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ login: loginId, password }),
  });
}

export async function verifyMfa(challenge: string, code: string): Promise<VerifyMfaResponse> {
  return request<VerifyMfaResponse>('/api/auth/mfa/verify', {
    method: 'POST',
    body: JSON.stringify({ challenge, code }),
  });
}

export async function getMe(token: string): Promise<any> {
  return request<any>('/api/auth/me', { method: 'GET' }, token);
}

export async function logoutApi(token: string): Promise<any> {
  return request<any>('/api/auth/logout', { method: 'POST' }, token);
}
