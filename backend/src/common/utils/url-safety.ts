import { BadRequestException } from '@nestjs/common';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'postgres',
  'keycloak',
  'backend',
  'frontend',
  'metadata.google.internal',
]);

function isPrivateOrReservedIp(host: string): boolean {
  const clean = host.replace(/^\[|\]$/g, '').toLowerCase();

  // IPv6 loopback, link-local, unique-local, unspecified
  if (
    clean === '::1' ||
    clean === '::' ||
    clean.startsWith('fe80:') ||
    clean.startsWith('fc') ||
    clean.startsWith('fd')
  ) {
    return true;
  }

  // IPv4-mapped IPv6
  const v4 = clean.startsWith('::ffff:') ? clean.slice(7) : clean;
  const parts = v4.split('.');
  if (parts.length !== 4 || !parts.every((p) => /^\d+$/.test(p))) {
    return false;
  }
  const nums = parts.map((p) => parseInt(p, 10));
  if (nums.some((n) => n < 0 || n > 255)) return true;

  const [a, b] = nums;
  if (a === 0 || a === 127) return true; // 0.0.0.0/8, 127.0.0.0/8 loopback
  if (a === 10) return true; // 10.0.0.0/8 private
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT

  return false;
}

/**
 * Validates that an outbound webhook / integration URL is safe from SSRF.
 * On-premise deployments that integrate with internal Jira/YouTrack/GitLab instances
 * can opt in by setting ALLOW_PRIVATE_WEBHOOKS=true.
 */
export function assertSafeOutboundUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new BadRequestException('Некорректный формат URL');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new BadRequestException('Разрешены только протоколы http:// и https://');
  }

  const host = parsed.hostname.toLowerCase();
  if (!host) {
    throw new BadRequestException('URL должен содержать имя хоста');
  }

  const allowPrivate = process.env.ALLOW_PRIVATE_WEBHOOKS === 'true';
  if (!allowPrivate) {
    if (BLOCKED_HOSTNAMES.has(host) || host.endsWith('.local') || host.endsWith('.internal')) {
      throw new BadRequestException(
        'Запросы к локальным и внутренним сервисам запрещены (SSRF-защита)',
      );
    }
    if (!host.includes('.') && !host.includes(':')) {
      throw new BadRequestException(
        'Внутренние имена хостов без домена запрещены (установите ALLOW_PRIVATE_WEBHOOKS=true для on-prem)',
      );
    }
    if (isPrivateOrReservedIp(host)) {
      throw new BadRequestException(
        'Запросы к приватным/локальным IP-адресам запрещены (SSRF-защита)',
      );
    }
  }

  return parsed;
}
