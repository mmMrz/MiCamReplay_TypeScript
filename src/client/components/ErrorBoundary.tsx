import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error("MiCam Replay UI error", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="fatal-screen">
          <div className="fatal-screen__content">
            <AlertTriangle size={34} aria-hidden="true" />
            <h1>界面遇到了无法恢复的问题</h1>
            <p>录像文件没有被修改。重新载入界面通常可以恢复。</p>
            <button
              type="button"
              className="button button--accent"
              onClick={() => window.location.reload()}
            >
              <RotateCcw size={17} aria-hidden="true" />
              重新载入
            </button>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
