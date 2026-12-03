/** Builders for the text encoded into generated QR codes. Pure — no React Native imports. */

export type WifiSecurity = 'WPA' | 'WEP' | 'nopass';

export type WifiInput = {
  ssid: string;
  password: string;
  security: WifiSecurity;
  hidden: boolean;
};

export type ContactInput = { name: string; phone: string; email: string };

export type ContactFormat = 'mecard' | 'vcard';

/** Backslash-escapes the characters that are special in `WIFI:` and `MECARD:` payloads. */
export function escapeField(value: string): string {
  return value.replace(/([\\;,:"])/g, '\\$1');
}

/** `WIFI:T:WPA;S:<ssid>;P:<password>;H:true;;` — the format phone cameras understand. */
export function buildWifi({ ssid, password, security, hidden }: WifiInput): string {
  let out = `WIFI:T:${security};S:${escapeField(ssid)};`;
  if (security !== 'nopass') out += `P:${escapeField(password)};`;
  if (hidden) out += 'H:true;';
  return `${out};`;
}

/** Compact contact format: `MECARD:N:<name>;TEL:<phone>;EMAIL:<email>;;` */
export function buildMecard({ name, phone, email }: ContactInput): string {
  let out = 'MECARD:';
  if (name.trim()) out += `N:${escapeField(name.trim())};`;
  if (phone.trim()) out += `TEL:${escapeField(phone.trim())};`;
  if (email.trim()) out += `EMAIL:${escapeField(email.trim())};`;
  return `${out};`;
}

function escapeVCard(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/** vCard 3.0 with a structured name (last word = family name). */
export function buildVCard({ name, phone, email }: ContactInput): string {
  const full = name.trim();
  const parts = full.split(/\s+/).filter(Boolean);
  const family = parts.length > 1 ? parts[parts.length - 1] : (parts[0] ?? '');
  const given = parts.length > 1 ? parts.slice(0, -1).join(' ') : '';
  const lines = ['BEGIN:VCARD', 'VERSION:3.0'];
  if (full) {
    lines.push(`N:${escapeVCard(family)};${escapeVCard(given)};;;`);
    lines.push(`FN:${escapeVCard(full)}`);
  }
  if (phone.trim()) lines.push(`TEL:${escapeVCard(phone.trim())}`);
  if (email.trim()) lines.push(`EMAIL:${escapeVCard(email.trim())}`);
  lines.push('END:VCARD');
  return lines.join('\r\n');
}

export function buildContact(input: ContactInput, format: ContactFormat): string {
  return format === 'mecard' ? buildMecard(input) : buildVCard(input);
}

/** Adds `https://` when the user typed a bare domain like `example.com`. */
export function normalizeLink(input: string): string {
  const s = input.trim();
  if (!s) return '';
  return /^([a-z][a-z0-9+.-]*:\/\/|(mailto|tel|sms|geo):)/i.test(s) ? s : `https://${s}`;
}
