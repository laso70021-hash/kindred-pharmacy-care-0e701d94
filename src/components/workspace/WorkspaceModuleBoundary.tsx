import { Component, type ReactNode } from "react";
import { retryModule } from "@/lib/module-recovery";
export class WorkspaceModuleBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  override state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  override render() {
    if (!this.state.error) return this.props.children;
    return (
      <section
        role="alert"
        className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 text-sm"
      >
        <p>This module could not open. Your saved records are unchanged.</p>
        <button
          type="button"
          className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white"
          onClick={() =>
            retryModule(
              this.state.error,
              () => this.setState({ error: null }),
              () => window.location.reload(),
            )
          }
        >
          Try again
        </button>
      </section>
    );
  }
}
