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

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center min-h-screen bg-[#0F0F0F] text-white p-6 text-center">
          <div className="w-16 h-16 rounded-full bg-red-500/10 flex items-center justify-center mb-6 border border-red-500/20">
            <span className="text-3xl text-red-500">!</span>
          </div>
          <h1 className="text-3xl font-bold font-display text-white mb-2">Something went wrong</h1>
          <p className="text-gray-400 max-w-md mb-6 text-sm">
            {this.state.error?.message || "An unexpected error occurred while loading this view."}
          </p>
          <div className="flex items-center gap-4">
            <button
              onClick={() => this.setState({ hasError: false, error: null })}
              className="px-6 py-2.5 bg-white/10 text-white font-medium rounded-full hover:bg-white/20 transition-colors text-sm"
            >
              Try Again
            </button>
            <button
              onClick={this.handleReset}
              className="px-6 py-2.5 bg-primary text-black font-semibold rounded-full hover:bg-green-400 transition-colors text-sm"
            >
              Return Home
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
