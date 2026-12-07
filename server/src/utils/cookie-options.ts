import { FastifyReply } from 'fastify';
import { config } from '../config/env.js';

export interface RefreshCookieBaseOptions {
  path: string;
  httpOnly: boolean;
  secure: boolean;
  sameSite: 'lax' | 'none' | 'strict';
  domain?: string;
}

/**
 * Returns environment-aware cookie attributes for the HttpOnly refresh token:
 * `lax` for first-party / Next.js proxy setups; `none` (+ Secure) when API sits on another domain.
 */
export function getRefreshCookieBaseOptions(): RefreshCookieBaseOptions {
  return {
    path: '/',
    httpOnly: true,
    secure: config.cookie.secure,
    sameSite: config.cookie.sameSite,
    ...(config.cookie.domain ? { domain: config.cookie.domain } : {}),
  };
}

export function setRefreshCookie(reply: FastifyReply, refreshToken: string): void {
  reply.setCookie('refreshToken', refreshToken, {
    ...getRefreshCookieBaseOptions(),
    signed: true,
    maxAge: 30 * 24 * 60 * 60, // 30 days in seconds
  });
}

export function clearRefreshCookie(reply: FastifyReply): void {
  reply.clearCookie('refreshToken', getRefreshCookieBaseOptions());
}
