import { BlockList, isIP } from 'node:net';
import type { AckResult } from '@xigames/shared';
import type { ServerEnv, TrustProxyConfig } from '../config/env.js';

export const MAX_SOCKETS_PER_IP = 60;
export const SOCKET_EVENT_WINDOW_MS = 5000;
export const MAX_SOCKET_EVENTS_PER_WINDOW = 40;
export const INVITE_RATE_WINDOW_MS = 60_000;
export const MAX_INVITE_CHECKS_PER_WINDOW = 120;
export const MAX_INVITE_RATE_ENTRIES = 10_000;
export const SHARE_RATE_WINDOW_MS = 60_000;
export const MAX_SHARE_REQ_PER_WINDOW = 60;
export const SHARE_FAIL_WINDOW_MS = 15 * 60_000;
export const MAX_SHARE_FAILURES = 20;
export const SHARE_FAIL_LOCK_MS = 15 * 60_000;
export const MAX_SHARE_RATE_ENTRIES = 5000;
export const MIN_COMPRESS_BYTES = 1024;
export const HOST_HEADER_RE = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/;

export function isAllowedOrigin(
  origin: string | undefined,
  env: ServerEnv,
  hostHeader?: string
): boolean {
  if (!origin) return true;
  if (env.nodeEnv !== 'production') return true;
  if (env.publicOrigin) {
    return origin === env.publicOrigin;
  }
  if (!hostHeader || !HOST_HEADER_RE.test(hostHeader)) {
    return false;
  }
  return origin === `https://${hostHeader}` || origin === `http://${hostHeader}`;
}

export function normalizeIp(ip: string): string {
  return ip.startsWith('::ffff:') ? ip.slice(7) : ip;
}

export function toFastifyTrustProxy(
  tp: TrustProxyConfig
): boolean | string | string[] | ((address: string, hop: number) => boolean) {
  if (typeof tp === 'number') {
    return (_address: string, hop: number) => hop < tp;
  }
  return tp;
}

export function createTrustedProxyMatcher(trustProxy: TrustProxyConfig): (ip: string) => boolean {
  if (typeof trustProxy === 'boolean' || typeof trustProxy === 'number') {
    return () => false;
  }
  const blockList = new BlockList();
  const entries = Array.isArray(trustProxy) ? trustProxy : [trustProxy];
  for (const rawEntry of entries) {
    const entry = rawEntry.trim();
    if (!entry) continue;
    const lower = entry.toLowerCase();
    if (lower === 'loopback') {
      blockList.addSubnet('127.0.0.0', 8, 'ipv4');
      blockList.addSubnet('::1', 128, 'ipv6');
      continue;
    }
    if (lower === 'linklocal') {
      blockList.addSubnet('169.254.0.0', 16, 'ipv4');
      blockList.addSubnet('fe80::', 10, 'ipv6');
      continue;
    }
    if (lower === 'uniquelocal') {
      blockList.addSubnet('10.0.0.0', 8, 'ipv4');
      blockList.addSubnet('172.16.0.0', 12, 'ipv4');
      blockList.addSubnet('192.168.0.0', 16, 'ipv4');
      blockList.addSubnet('fc00::', 7, 'ipv6');
      continue;
    }
    const slashIdx = entry.indexOf('/');
    if (slashIdx > 0) {
      const addr = normalizeIp(entry.slice(0, slashIdx).trim());
      const prefix = Number(entry.slice(slashIdx + 1).trim());
      const fam = isIP(addr);
      if ((fam === 4 || fam === 6) && Number.isInteger(prefix)) {
        try {
          blockList.addSubnet(addr, prefix, fam === 4 ? 'ipv4' : 'ipv6');
        } catch {
          // ignore invalid CIDR prefix
        }
      }
      continue;
    }
    const normalized = normalizeIp(entry);
    const fam = isIP(normalized);
    if (fam === 4 || fam === 6) {
      try {
        blockList.addAddress(normalized, fam === 4 ? 'ipv4' : 'ipv6');
      } catch {
        // ignore invalid IP
      }
    }
  }
  return (ip: string) => {
    const normalized = normalizeIp(ip);
    const fam = isIP(normalized);
    if (fam === 0) return false;
    return blockList.check(normalized, fam === 4 ? 'ipv4' : 'ipv6');
  };
}

export function resolveSocketClientIp(
  remoteAddress: string | undefined,
  forwardedForHeader: string | string[] | undefined,
  trustProxy: TrustProxyConfig,
  isTrustedProxy: (ip: string) => boolean
): string {
  const remoteIp = normalizeIp(remoteAddress || 'unknown');
  if (trustProxy === false || trustProxy === 0 || !forwardedForHeader) {
    return remoteIp;
  }

  const rawHeader = Array.isArray(forwardedForHeader)
    ? forwardedForHeader.join(',')
    : forwardedForHeader;
  const chain = rawHeader
    .split(',')
    .map((part) => normalizeIp(part.trim()))
    .filter(Boolean);
  if (chain.length === 0) {
    return remoteIp;
  }

  if (trustProxy === true) {
    return chain[0] ?? remoteIp;
  }
  if (typeof trustProxy === 'number') {
    const idx = Math.max(0, chain.length - trustProxy);
    return chain[idx] ?? remoteIp;
  }

  if (!isTrustedProxy(remoteIp)) {
    return remoteIp;
  }
  for (let i = chain.length - 1; i >= 0; i -= 1) {
    const candidate = chain[i]!;
    if (!isTrustedProxy(candidate)) {
      return candidate;
    }
  }
  return chain[0] ?? remoteIp;
}

export function isCompressibleContentType(contentType: string): boolean {
  return (
    contentType.startsWith('text/') ||
    contentType.startsWith('application/javascript') ||
    contentType.startsWith('application/json') ||
    contentType.startsWith('image/svg+xml') ||
    contentType.startsWith('application/manifest+json')
  );
}

export function appendVaryHeader(
  reply: { getHeader: (name: string) => unknown; header: (name: string, val: string) => unknown },
  value: string
): void {
  const existing = reply.getHeader('vary');
  if (!existing) {
    reply.header('Vary', value);
    return;
  }
  const str = Array.isArray(existing) ? existing.join(', ') : String(existing);
  const parts = str.split(',').map((s) => s.trim().toLowerCase());
  if (!parts.includes(value.toLowerCase())) {
    reply.header('Vary', `${str}, ${value}`);
  }
}

export type SafeAck<T = unknown> = (res: AckResult<T>) => void;

export function toSafeAck<T = unknown>(ack: unknown): SafeAck<T> {
  let called = false;
  return (res) => {
    if (called || typeof ack !== 'function') return;
    called = true;
    try {
      (ack as SafeAck<T>)(res);
    } catch {
      // ignore ack invocation errors on closed sockets
    }
  };
}

export function runSafeSocketHandler<T = unknown>(
  rawAck: unknown,
  handler: (ack: SafeAck<T>) => void | Promise<void>
): void {
  const ack = toSafeAck<T>(rawAck);
  try {
    const maybePromise = handler(ack);
    if (maybePromise && typeof (maybePromise as Promise<void>).catch === 'function') {
      void (maybePromise as Promise<void>).catch((err) => {
        console.error('[XiGames Socket] 异步事件处理异常:', err);
        ack({ ok: false, error: '请求处理失败，请重试', code: 'INTERNAL_ERROR' });
      });
    }
  } catch (err) {
    console.error('[XiGames Socket] 同步事件处理异常:', err);
    ack({ ok: false, error: '请求处理失败，请重试', code: 'INTERNAL_ERROR' });
  }
}

export function buildStealthIndexHtml(rawHtml: string): string {
  let html = rawHtml
    .replace(
      /<link\b[^>]*\brel=["'](?:icon|shortcut icon|apple-touch-icon|manifest)["'][^>]*>\s*/gi,
      ''
    )
    .replace(
      /<meta\b[^>]*\bname=["'](?:apple-mobile-web-app-title|apple-mobile-web-app-capable|mobile-web-app-capable|apple-mobile-web-app-status-bar-style)["'][^>]*>\s*/gi,
      ''
    )
    .replace(/<title>[\s\S]*?<\/title>/i, '<title></title>');

  if (!/<meta\b[^>]*\bname=["']robots["'][^>]*>/i.test(html)) {
    html = html.replace(
      /<\/head>/i,
      '    <meta name="robots" content="noindex, nofollow" />\n  </head>'
    );
  }
  return html;
}
