import { randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';

export const GUEST_COOKIE = 'mk_guest';
export const GUEST_HEADER = 'x-guest-token';

export function createGuestToken(): string {
  return randomBytes(24).toString('hex');
}

export function readGuestToken(req: Request): string | undefined {
  const header = req.headers[GUEST_HEADER];
  if (typeof header === 'string' && header.trim()) {
    return header.trim();
  }
  const cookieHeader = req.headers.cookie ?? '';
  const match = cookieHeader.match(/(?:^|;\s*)mk_guest=([^;]+)/);
  return match?.[1] ? decodeURIComponent(match[1]) : undefined;
}

export function writeGuestCookie(res: Response, token: string): void {
  res.setHeader(
    'Set-Cookie',
    `${GUEST_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=2592000; SameSite=Lax`,
  );
  res.setHeader('X-Guest-Token', token);
}
