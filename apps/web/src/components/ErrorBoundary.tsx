import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
  title?: string;
  compact?: boolean;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: ''
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || '页面渲染发生意外异常'
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[XiGames ErrorBoundary]', error, info.componentStack);
  }

  private handleReload = () => {
    this.props.onReset?.();
    this.setState({ hasError: false, message: '' });
    if (!this.props.onReset) {
      window.location.reload();
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        className={`flex flex-col items-center justify-center p-6 text-center ${
          this.props.compact ? 'min-h-[260px] rounded-2xl border' : 'min-h-dvh safe-x'
        }`}
        style={{
          background: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-primary)'
        }}
      >
        <AlertTriangle className="mb-3 h-10 w-10" style={{ color: 'var(--accent-gold)' }} />
        <h2 className="text-base font-medium">{this.props.title ?? '页面加载遇到异常'}</h2>
        <p className="mt-1.5 max-w-sm text-xs break-words" style={{ color: 'var(--text-muted)' }}>
          {this.state.message}
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={this.handleReload}
            className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium"
            style={{
              background: 'var(--accent-primary)',
              color: 'var(--bg-canvas)'
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {this.props.onReset ? '重试渲染' : '刷新页面'}
          </button>
          {!this.props.compact && (
            <a
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)'
              }}
            >
              <Home className="h-3.5 w-3.5" />
              返回首页
            </a>
          )}
        </div>
      </div>
    );
  }
}
