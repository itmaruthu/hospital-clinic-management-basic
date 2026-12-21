import { Component, type ErrorInfo, type ReactNode } from 'react'
import { reportProblem } from '../lib/problemReports'

interface State {
  failed: boolean
}

/** If a screen crashes, show a way back instead of a blank page, and tell the admin. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    reportProblem(Object.assign(error, { stack: `${error.stack ?? ''}\nComponent:${info.componentStack ?? ''}` }))
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="flex min-h-full items-center justify-center bg-slate-50 p-6">
        <div role="alert" className="w-full max-w-sm rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
          <h1 className="text-xl font-semibold">Something went wrong</h1>
          <p className="mt-2 text-sm text-slate-600">
            Entries already saved are safe. Reload to continue. We have been told about this problem.
          </p>
          <button
            type="button"
            onClick={() => window.location.assign('/')}
            className="mt-5 inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-brand-700 px-4 font-medium text-white hover:bg-brand-800"
          >
            Reload
          </button>
        </div>
      </div>
    )
  }
}
