import { Component, type ReactNode } from 'react';

/** Keeps the menu usable when a page breaks or cannot be downloaded. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="rounded-md border p-6">
        <h1 className="text-xl">This page stopped working</h1>
        <p className="mt-1">Reload it, or choose another page from the menu.</p>
        <button type="button" className="button mt-4" onClick={() => window.location.reload()}>
          Reload the page
        </button>
      </div>
    );
  }
}
