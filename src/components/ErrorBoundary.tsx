import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected error occurred.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6">
          <div className="surface-card max-w-lg w-full p-8 text-center space-y-4">
            <h2 className="text-2xl font-extrabold">Something went out of sync</h2>
            <p className="text-sm break-words" style={{ color: 'var(--mut)' }}>
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-6 py-3 rounded-full font-bold"
              style={{ background: 'var(--soft)', color: 'var(--acc)' }}
            >
              Reload space
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
