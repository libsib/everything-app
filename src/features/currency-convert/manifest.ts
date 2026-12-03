import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = {
  id: 'currency-convert',
  title: 'Currency converter',
  description: 'ECB exchange rates for 30 currencies — works offline with the last rates',
  category: 'general',
  icon: 'cash-multiple',
  keywords: [
    'currency',
    'exchange rate',
    'forex',
    'dollar',
    'rupee',
    'euro',
    'inr',
    'usd',
    'money',
  ],
  href: '/tools/currency-convert',
};
