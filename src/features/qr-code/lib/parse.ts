/** Turns raw scanned text into something friendlier to show. Pure — no React Native imports. */

export type ScanField = { label: string; value: string };

export type ScanAction = {
  label: string;
  url: string;
  /** Ask before opening (e.g. plain http links). */
  confirm?: boolean;
};

export type ParsedScan = {
  kind: 'url' | 'wifi' | 'phone' | 'email' | 'sms' | 'contact' | 'text';
  title: string;
  fields: ScanField[];
  action?: ScanAction;
};

const BARCODE_LABEL: Record<string, string> = {
  qr: 'QR code',
  ean13: 'EAN-13',
  ean8: 'EAN-8',
  upc_a: 'UPC-A',
  upc_e: 'UPC-E',
  code128: 'Code 128',
  code39: 'Code 39',
  code93: 'Code 93',
  pdf417: 'PDF417',
  aztec: 'Aztec',
  datamatrix: 'Data Matrix',
  itf14: 'ITF-14',
  codabar: 'Codabar',
};

export function barcodeLabel(type: string): string {
  return BARCODE_LABEL[type.toLowerCase()] ?? type.toUpperCase();
}

/** Splits on unescaped `sep`, keeping backslash escapes intact for later. */
function splitUnescaped(s: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '\\' && i + 1 < s.length) {
      cur += c + s[i + 1];
      i++;
    } else if (c === sep) {
      out.push(cur);
      cur = '';
    } else {
      cur += c;
    }
  }
  out.push(cur);
  return out;
}

function unescapeField(s: string): string {
  return s.replace(/\\(.)/g, '$1');
}

/** Parses `KEY:value;KEY:value;;` bodies used by WIFI:, MECARD: and MATMSG:. */
export function parseKeyValues(body: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const token of splitUnescaped(body, ';')) {
    const colon = token.indexOf(':');
    if (colon <= 0) continue;
    const key = token.slice(0, colon).toUpperCase();
    // Keep the first occurrence (e.g. the first TEL of a MECARD).
    if (!(key in out)) out[key] = unescapeField(token.slice(colon + 1));
  }
  return out;
}

function safeDecode(s: string, plusIsSpace = false): string {
  try {
    return decodeURIComponent(plusIsSpace ? s.replace(/\+/g, ' ') : s);
  } catch {
    return s;
  }
}

function queryParams(query: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const pair of query.split('&')) {
    const eq = pair.indexOf('=');
    if (eq <= 0) continue;
    out[pair.slice(0, eq).toLowerCase()] = safeDecode(pair.slice(eq + 1), true);
  }
  return out;
}

function compact(fields: (ScanField | false | undefined)[]): ScanField[] {
  return fields.filter((f): f is ScanField => !!f && f.value.trim() !== '');
}

export function isWebUrl(text: string): boolean {
  return /^https?:\/\/[^\s/$.?#][^\s]*$/i.test(text.trim());
}

function parseWifi(body: string): ParsedScan {
  const kv = parseKeyValues(body);
  const security = (kv.T ?? '').toUpperCase();
  const open = security === '' || security === 'NOPASS';
  return {
    kind: 'wifi',
    title: 'Wi-Fi network',
    fields: compact([
      { label: 'Network (SSID)', value: kv.S ?? '' },
      !open && { label: 'Password', value: kv.P ?? '' },
      { label: 'Security', value: open ? 'None (open)' : security },
      kv.H?.toLowerCase() === 'true' && { label: 'Hidden', value: 'Yes' },
    ]),
  };
}

function emailResult(to: string, subject: string, body: string): ParsedScan {
  const params = [
    subject && `subject=${encodeURIComponent(subject)}`,
    body && `body=${encodeURIComponent(body)}`,
  ].filter(Boolean);
  return {
    kind: 'email',
    title: 'Email',
    fields: compact([
      { label: 'To', value: to },
      { label: 'Subject', value: subject },
      { label: 'Message', value: body },
    ]),
    action: {
      label: 'Write email',
      url: `mailto:${to}${params.length ? `?${params.join('&')}` : ''}`,
    },
  };
}

function smsResult(number: string, message: string): ParsedScan {
  return {
    kind: 'sms',
    title: 'Text message',
    fields: compact([
      { label: 'To', value: number },
      { label: 'Message', value: message },
    ]),
    action: {
      label: 'Send message',
      url: `sms:${number}${message ? `?body=${encodeURIComponent(message)}` : ''}`,
    },
  };
}

function unescapeVCard(s: string): string {
  return s.replace(/\\([nN,;\\])/g, (_, c: string) => (c === 'n' || c === 'N' ? '\n' : c));
}

function parseVCard(text: string): ParsedScan {
  // Unfold continuation lines (RFC 6350 §3.2), then read `NAME;params:value`.
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const props: Record<string, string> = {};
  for (const line of lines) {
    const colon = line.indexOf(':');
    if (colon <= 0) continue;
    const name = line.slice(0, colon).split(';')[0].toUpperCase();
    // Strip group prefixes like `item1.EMAIL`.
    const key = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1) : name;
    if (!(key in props)) props[key] = line.slice(colon + 1);
  }
  let name = props.FN ? unescapeVCard(props.FN) : '';
  if (!name && props.N) {
    const [family = '', given = ''] = splitUnescaped(props.N, ';').map(unescapeVCard);
    name = [given, family].filter(Boolean).join(' ');
  }
  const address = props.ADR
    ? splitUnescaped(props.ADR, ';')
        .map((p) => unescapeVCard(p).trim())
        .filter(Boolean)
        .join(', ')
    : '';
  return {
    kind: 'contact',
    title: 'Contact',
    fields: compact([
      { label: 'Name', value: name },
      { label: 'Phone', value: unescapeVCard(props.TEL ?? '') },
      { label: 'Email', value: unescapeVCard(props.EMAIL ?? '') },
      { label: 'Organization', value: unescapeVCard(props.ORG ?? '').replace(/;/g, ', ') },
      { label: 'Title', value: unescapeVCard(props.TITLE ?? '') },
      { label: 'Website', value: unescapeVCard(props.URL ?? '') },
      { label: 'Address', value: address },
      { label: 'Note', value: unescapeVCard(props.NOTE ?? '') },
    ]),
  };
}

function parseMecard(body: string): ParsedScan {
  const kv = parseKeyValues(body);
  // MECARD names are often `Last,First`.
  const name = (kv.N ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
    .reverse()
    .join(' ');
  return {
    kind: 'contact',
    title: 'Contact',
    fields: compact([
      { label: 'Name', value: name },
      { label: 'Phone', value: kv.TEL ?? '' },
      { label: 'Email', value: kv.EMAIL ?? '' },
      { label: 'Website', value: kv.URL ?? '' },
      { label: 'Address', value: kv.ADR ?? '' },
      { label: 'Note', value: kv.NOTE ?? '' },
    ]),
  };
}

export function parseScan(raw: string): ParsedScan {
  const text = raw.trim();
  const lower = text.toLowerCase();

  if (isWebUrl(text)) {
    const secure = lower.startsWith('https://');
    return {
      kind: 'url',
      title: 'Link',
      fields: [{ label: 'URL', value: text }],
      action: { label: 'Open link', url: text, confirm: !secure },
    };
  }
  if (/^www\.[^\s]+\.[^\s]+$/i.test(text)) {
    const url = `https://${text}`;
    return {
      kind: 'url',
      title: 'Link',
      fields: [{ label: 'URL', value: url }],
      action: { label: 'Open link', url, confirm: true },
    };
  }
  if (lower.startsWith('wifi:')) return parseWifi(text.slice(5));
  if (lower.startsWith('tel:')) {
    const number = safeDecode(text.slice(4));
    return {
      kind: 'phone',
      title: 'Phone number',
      fields: [{ label: 'Number', value: number }],
      action: { label: 'Call', url: `tel:${number}` },
    };
  }
  if (lower.startsWith('mailto:')) {
    const rest = text.slice(7);
    const q = rest.indexOf('?');
    const to = safeDecode(q >= 0 ? rest.slice(0, q) : rest);
    const params = q >= 0 ? queryParams(rest.slice(q + 1)) : {};
    return emailResult(to, params.subject ?? '', params.body ?? '');
  }
  if (lower.startsWith('matmsg:')) {
    const kv = parseKeyValues(text.slice(7));
    return emailResult(kv.TO ?? '', kv.SUB ?? '', kv.BODY ?? '');
  }
  if (lower.startsWith('smsto:')) {
    const rest = text.slice(6);
    const colon = rest.indexOf(':');
    return colon >= 0
      ? smsResult(rest.slice(0, colon), rest.slice(colon + 1))
      : smsResult(rest, '');
  }
  if (lower.startsWith('sms:')) {
    const rest = text.slice(4);
    const q = rest.indexOf('?');
    const params = q >= 0 ? queryParams(rest.slice(q + 1)) : {};
    return smsResult(safeDecode(q >= 0 ? rest.slice(0, q) : rest), params.body ?? '');
  }
  if (lower.startsWith('begin:vcard')) return parseVCard(text);
  if (lower.startsWith('mecard:')) return parseMecard(text.slice(7));

  return { kind: 'text', title: 'Text', fields: [] };
}
