import { createRootRoute, Outlet } from '@tanstack/react-router';

import { AppShell } from '../components/AppShell';
import { NotFound } from '../components/NotFound';

export const Route = createRootRoute({
  component: RootLayout,
  notFoundComponent: () => <NotFound />,
});

function RootLayout() {
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}
