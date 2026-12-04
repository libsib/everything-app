import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = {
  id: 'file-encrypt',
  title: 'Encrypt / decrypt',
  description: 'Lock any file or text with a password or key file',
  category: 'general',
  icon: 'shield-lock-outline',
  keywords: [
    'encrypt',
    'decrypt',
    'password',
    'key',
    'lock',
    'secure',
    'aes',
    'chacha20',
    'xchacha20',
    'cipher',
    'secret',
    'private',
  ],
  href: '/tools/file-encrypt',
};
