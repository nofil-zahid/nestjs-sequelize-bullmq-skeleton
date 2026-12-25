import type { CookieOptions, Request, Response } from 'express';

export interface AuthCookieOptions {
  accessName: string;
  refreshName: string;
  isProduction: boolean;
  accessMaxAgeMs: number;
  refreshMaxAgeMs: number;
}

function baseCookieOptions(isProduction: boolean): CookieOptions {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
  };
}

export function setAuthCookies(res: Response, accessToken: string, refreshToken: string, options: AuthCookieOptions): void {
  const base = baseCookieOptions(options.isProduction);

  res.cookie(options.accessName, accessToken, {
    ...base,
    maxAge: options.accessMaxAgeMs,
  });

  res.cookie(options.refreshName, refreshToken, {
    ...base,
    maxAge: options.refreshMaxAgeMs,
  });
}

export function clearAuthCookies(
  res: Response,
  options: Pick<AuthCookieOptions, 'accessName' | 'refreshName' | 'isProduction'>,
): void {
  const base = baseCookieOptions(options.isProduction);

  res.clearCookie(options.accessName, base);
  res.clearCookie(options.refreshName, base);
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers?.authorization;
  if (!authHeader || typeof authHeader !== 'string') {
    return null;
  }

  const parts = authHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer' || !parts[1]) {
    return null;
  }

  return parts[1];
}

export function extractCookieValue(req: Request, cookieName: string): string | null {
  const cookies = (req as Request & { cookies?: Record<string, unknown> }).cookies;
  if (!cookies || typeof cookies !== 'object') {
    return null;
  }

  const value = cookies[cookieName];
  return typeof value === 'string' && value.length > 0 ? value : null;
}

export function extractAccessToken(req: Request, accessCookieName: string): string | null {
  return extractBearerToken(req) || extractCookieValue(req, accessCookieName);
}

export function extractRefreshToken(req: Request, refreshCookieName: string, bodyToken?: string): string | null {
  if (typeof bodyToken === 'string' && bodyToken.trim().length > 0) {
    return bodyToken.trim();
  }
  return extractCookieValue(req, refreshCookieName);
}

export function extractOneTimeToken(req: Request, bodyToken?: string): string | null {
  if (typeof bodyToken === 'string' && bodyToken.trim().length > 0) {
    return bodyToken.trim();
  }
  return extractBearerToken(req);
}
