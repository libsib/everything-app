import { createRootRoute, Outlet } from '@tanstack/react-router';

import { AppShell } from '../components/AppShell';
import { NotFound } from '../components/NotFound';
import { useThemeMode } from '../lib/theme';

export const Route = createRootRoute({
  component: RootLayout,
  notFoundComponent: () => <NotFound />,
});

function RootLayout() {
  useThemeMode();
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}
