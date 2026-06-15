import type { Cookie } from 'playwright';

type PWCookie = Pick<Cookie, 'name' | 'value' | 'domain' | 'path' | 'expires' | 'httpOnly' | 'secure' | 'sameSite'>;

/**
 * Parse cookie ở 2 định dạng:
 *  - Netscape cookie file (file .txt export từ extension "Get cookies.txt").
 *  - JSON mảng cookie (export từ EditThisCookie): [{name, value, domain, path, ...}, ...]
 * Trả về mảng cookie cho Playwright context.addCookies().
 */
export function parseCookies(raw: string): PWCookie[] {
  const text = raw.trim();
  if (text.startsWith('[') || text.startsWith('{')) {
    return parseJsonCookies(text);
  }
  return parseNetscape(text);
}

function parseNetscape(text: string): PWCookie[] {
  const out: PWCookie[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;

    // Dòng comment, nhưng "#HttpOnly_" là cookie httpOnly.
    let httpOnly = false;
    let row = line;
    if (row.startsWith('#HttpOnly_')) {
      httpOnly = true;
      row = row.slice('#HttpOnly_'.length);
    } else if (row.startsWith('#')) {
      continue;
    }

    const parts = row.split('\t');
    if (parts.length < 7) continue;
    const [domain, , path, secure, expires, name, value] = parts;
    const exp = Number(expires);
    out.push({
      name,
      value,
      domain,
      path: path || '/',
      expires: Number.isFinite(exp) && exp > 0 ? exp : -1,
      httpOnly,
      secure: secure?.toUpperCase() === 'TRUE',
      sameSite: 'Lax',
    });
  }
  return out;
}

function parseJsonCookies(text: string): PWCookie[] {
  const data = JSON.parse(text);
  const arr = Array.isArray(data) ? data : data.cookies ?? [];
  return arr
    .filter((c: { name?: string; value?: string }) => c.name && c.value !== undefined)
    .map((c: Record<string, unknown>) => {
      const domain = String(c.domain ?? '.tiktok.com');
      const sameSiteRaw = String(c.sameSite ?? 'Lax').toLowerCase();
      const sameSite = sameSiteRaw.startsWith('str')
        ? 'Strict'
        : sameSiteRaw.startsWith('no')
          ? 'None'
          : 'Lax';
      const exp = Number(c.expirationDate ?? c.expires ?? -1);
      return {
        name: String(c.name),
        value: String(c.value),
        domain,
        path: String(c.path ?? '/'),
        expires: Number.isFinite(exp) && exp > 0 ? Math.floor(exp) : -1,
        httpOnly: Boolean(c.httpOnly),
        secure: Boolean(c.secure),
        sameSite,
      } as PWCookie;
    });
}
