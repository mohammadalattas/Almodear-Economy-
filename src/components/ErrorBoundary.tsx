import React from 'react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error.message || 'Unexpected application error.' };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Almodear ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.errorMessage;
      try {
        const parsed = JSON.parse(this.state.errorMessage);
        if (parsed && parsed.error) {
          friendly = `Database permission or validation error (${parsed.operationType} on ${parsed.path}): ${parsed.error}`;
        }
      } catch {
        // plain string message
      }

      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-white dark:bg-[#1e1f22] text-[#111111] dark:text-[#f6f6f7]">
          <div className="max-w-lg w-full gold-container rounded-xl p-6 space-y-4">
            <h2 className="text-xl font-semibold">Almodear encountered a runtime error</h2>
            <p className="text-sm leading-relaxed break-words">{friendly}</p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
              className="gold-accent-btn px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer"
            >
              Recover Interface
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
