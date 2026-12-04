import { createRootRoute, Outlet } from '@tanstack/react-router';

import { Footer } from '../components/Footer';
import { Header } from '../components/Header';
import { NotFound } from '../components/NotFound';

export const Route = createRootRoute({
  component: RootLayout,
  notFoundComponent: () => <NotFound />,
});

function RootLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
