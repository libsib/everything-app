import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = {
  id: 'pdf-sign',
  title: 'Sign PDF',
  description: 'Draw your signature and place it on a page',
  category: 'pdf',
  icon: 'draw-pen',
  keywords: ['sign', 'signature', 'e-sign', 'esign', 'autograph', 'fill', 'contract'],
  href: '/tools/pdf-sign',
};
