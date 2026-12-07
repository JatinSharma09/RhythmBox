import React from 'react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("Uncaught application error:", error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.href = '/';
  };

  handleSafeReset = () => {
    try {
      sessionStorage.clear();
    } catch {
      // Ignore storage failures
    }
    this.handleReset();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="flex flex-col items-center justify-center min-h-screen bg-background text-ink p-6 text-center"
        >
          <div className="rb-card rounded-3xl p-8 max-w-md w-full space-y-5 shadow-xl">
            <div className="w-14 h-14 mx-auto rounded-full bg-red-500/15 flex items-center justify-center border border-red-500/30">
              <span className="text-2xl font-bold text-red-500" aria-hidden="true">!</span>
            </div>
            <div className="space-y-2">
              <h1 className="text-2xl sm:text-3xl font-bold font-display text-ink">
                Something went wrong
              </h1>
              <p className="text-ink-muted text-sm leading-relaxed">
                {this.state.error?.message || "An unexpected error occurred while rendering this view."}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, error: null })}
                className="px-5 py-2.5 bg-tint hover:bg-tint-hover border border-line text-ink font-semibold rounded-full transition-colors text-sm cursor-pointer"
              >
                Try Again
              </button>
              <button
                type="button"
                onClick={this.handleSafeReset}
                className="px-5 py-2.5 bg-primary hover:opacity-90 text-on-primary font-bold rounded-full transition-opacity text-sm cursor-pointer"
              >
                Return Home
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
