import { Component, type ErrorInfo, type ReactNode } from 'react'
import { useAppStore } from '@/store/app-store'

interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
}

/** Catches render errors so a single broken view (typically a stale terminal
 *  reference during unmount) doesn't blank the entire app. Dismiss alone only
 *  retries the same view — when a view crashes deterministically the user
 *  needs the "Go to Dashboard" escape to navigate away before clearing the
 *  error, otherwise the boundary would re-catch the same crash on the next
 *  render. */
export class AppErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // eslint-disable-next-line no-console
    console.error('UI crash captured:', error, info.componentStack)
  }

  private dismiss = () => {
    this.setState({ error: null })
  }

  private goToDashboard = () => {
    useAppStore.getState().showDashboard()
    this.setState({ error: null })
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex h-full w-full items-center justify-center p-8">
          <div className="max-w-md rounded-md border border-destructive/40 bg-destructive/10 p-4 text-sm">
            <h2 className="text-base font-semibold text-destructive">Something went wrong</h2>
            <p className="mt-1 text-muted-foreground">{this.state.error.message}</p>
            <p className="mt-2 text-[11px] text-muted-foreground">
              "Dismiss" retries the current view. If the same error keeps
              firing, use "Go to Dashboard" to navigate away from the broken
              screen.
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                className="rounded-md border bg-background px-3 py-1.5 text-xs hover:bg-accent"
                onClick={this.dismiss}
              >
                Dismiss
              </button>
              <button
                type="button"
                className="rounded-md border border-primary/40 bg-primary px-3 py-1.5 text-xs text-primary-foreground hover:bg-primary/90"
                onClick={this.goToDashboard}
              >
                Go to Dashboard
              </button>
            </div>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
