import React, { Component, ReactNode } from 'react';
import { hardReloadLatestApp, isChunkLoadError } from '../utils/lazyWithRetry';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
  isChunkError: boolean;
  reloading: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
    isChunkError: false,
    reloading: false,
  };

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return {
      hasError: true,
      errorMessage: error.message || 'Terjadi kesalahan tak terduga.',
      isChunkError: isChunkLoadError(error),
    };
  }

  public componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, errorInfo);
  }

  private handleReload = () => {
    if (this.state.reloading) return;
    this.setState({ reloading: true });
    void hardReloadLatestApp();
  };

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-[#0f172a] p-6 text-white">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#1e293b] p-6 shadow-2xl">
            <h2 className="text-xl font-bold text-amber-300">
              {this.state.isChunkError
                ? 'Pembaruan Aplikasi Tersedia'
                : 'Koneksi atau Sistem Terganggu'}
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              {this.state.isChunkError
                ? 'Versi permainan di server telah diperbarui sehingga berkas lama perlu dimuat ulang.'
                : 'Terjadi kendala saat memproses data permainan atau papan peringkat daring.'}
            </p>
            <pre className="mt-3 max-h-32 overflow-auto rounded-lg bg-slate-950 p-3 text-xs text-rose-300">
              {this.state.errorMessage}
            </pre>
            <button
              type="button"
              disabled={this.state.reloading}
              onClick={this.handleReload}
              className="mt-5 w-full rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
            >
              {this.state.reloading ? 'Memuat Versi Terbaru...' : 'Muat Ulang Permainan'}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
