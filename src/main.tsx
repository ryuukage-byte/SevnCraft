import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Ignore uncaught errors injected solely by external browser extensions trying to overwrite read-only window.fetch
window.addEventListener(
  'error',
  (event) => {
    if (
      typeof event.filename === 'string' &&
      event.filename.startsWith('chrome-extension://')
    ) {
      event.stopImmediatePropagation();
      event.preventDefault();
    }
  },
  true
);

class StudioErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="h-screen w-screen flex flex-col items-center justify-center bg-[#0F1116] text-slate-200 p-6 text-center">
          <h1 className="text-lg font-semibold mb-2">Blockforge Studio encountered an error</h1>
          <p className="text-xs font-mono text-slate-400 max-w-md mb-4">
            {this.state.error.message}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
          >
            Reload Studio
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StudioErrorBoundary>
    <App />
  </StudioErrorBoundary>
);
