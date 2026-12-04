import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = {
  id: 'qr-code',
  title: 'QR code',
  description: 'Scan QR codes and barcodes, or create your own',
  category: 'general',
  icon: 'qrcode-scan',
  keywords: [
    'qr',
    'barcode',
    'scan',
    'scanner',
    'wifi',
    'generate',
    'create',
    'history',
    'saved',
    'past',
  ],
  href: '/tools/qr-code',
};
