import { Component, Suspense, type ErrorInfo, type ReactNode } from 'react';

import { Button, ErrorNote } from '../components/ui';
import type { WebTool } from './registry';

type BoundaryProps = { children: ReactNode };
type BoundaryState = { error: Error | null };

/**
 * Catches a tool that fails to load (e.g. a stale chunk after a deploy, or offline)
 * or crashes while rendering, and offers a reload instead of a blank page.
 */
class ToolErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Tool crashed', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex flex-col items-start gap-3">
        <ErrorNote>
          This tool couldn’t load or stopped working. Reloading the page usually fixes it.
        </ErrorNote>
        <Button variant="secondary" icon="refresh" onClick={() => window.location.reload()}>
          Reload
        </Button>
      </div>
    );
  }
}

function ToolLoading() {
  return (
    <div
      role="status"
      className="flex items-center gap-3 rounded-2xl border border-zinc-200 p-6 text-zinc-500 dark:border-zinc-800 dark:text-zinc-400"
    >
      <span className="size-5 animate-spin rounded-full border-2 border-zinc-300 border-t-indigo-600 dark:border-zinc-700 dark:border-t-indigo-400" />
      Loading the tool…
    </div>
  );
}

/** Renders a registry tool with a loading state and an error boundary. */
export function ToolHost({ tool: Tool }: { tool: WebTool }) {
  return (
    <ToolErrorBoundary>
      <Suspense fallback={<ToolLoading />}>
        <Tool />
      </Suspense>
    </ToolErrorBoundary>
  );
}
