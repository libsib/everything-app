import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = {
  id: 'text-tools',
  title: 'Text tools',
  description: 'Count, change case, encode, hash, generate passwords',
  category: 'general',
  icon: 'format-text',
  keywords: [
    'word count',
    'character count',
    'uppercase',
    'lowercase',
    'base64',
    'url encode',
    'hash',
    'sha256',
    'md5',
    'checksum',
    'password',
    'generator',
    'passphrase',
  ],
  href: '/tools/text-tools',
};
