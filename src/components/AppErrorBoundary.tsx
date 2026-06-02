import React from "react";

type AppErrorBoundaryState = {
  hasError: boolean;
  message: string;
};

export default class AppErrorBoundary extends React.Component<React.PropsWithChildren, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = {
    hasError: false,
    message: ""
  };

  static getDerivedStateFromError(error: unknown): AppErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : "Something went wrong while opening Hi Photos."
    };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    console.error("Hi Photos recovered from a render crash:", error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <main className="min-h-screen bg-slate-950 px-6 py-12 text-white">
        <section className="mx-auto max-w-xl rounded-3xl border border-white/10 bg-white/10 p-8 shadow-2xl backdrop-blur">
          <p className="text-sm font-black uppercase tracking-[0.35em] text-rose-300">Hi Photos</p>
          <h1 className="mt-4 text-3xl font-black">We kept the app open.</h1>
          <p className="mt-3 text-white/75">
            A local browser issue interrupted the page, but it has been caught so the app does not close into a blank screen.
          </p>
          {this.state.message && (
            <pre className="mt-5 overflow-auto rounded-2xl bg-black/30 p-4 text-xs text-rose-100">
              {this.state.message}
            </pre>
          )}
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 rounded-full bg-white px-6 py-3 text-sm font-black text-slate-950 shadow-lg transition hover:scale-105"
          >
            Reload Hi Photos
          </button>
        </section>
      </main>
    );
  }
}
