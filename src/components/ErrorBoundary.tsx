import { Component, ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application render error:', error, info);
  }

  handleResetStorage = () => {
    try {
      window.localStorage.removeItem('milo_users_v1');
      window.localStorage.removeItem('milo_active_user_id_v1');
    } catch {
      // ignore storage access errors
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h1 className="font-display text-xl font-bold text-[#0F172A]">
              Сталася помилка відображення
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Спробуйте перезавантажити сторінку або скинути локально збережені дані прототипу.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2.5 bg-[#0F172A] hover:bg-slate-800 text-white text-sm font-semibold rounded-xl cursor-pointer"
              >
                Перезавантажити
              </button>
              <button
                type="button"
                onClick={this.handleResetStorage}
                className="px-4 py-2.5 bg-[#F8FAFC] hover:bg-slate-100 border border-slate-200 text-[#0F172A] text-sm font-semibold rounded-xl cursor-pointer"
              >
                Скинути локальні дані
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
