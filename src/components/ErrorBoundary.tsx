import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
}

/** Renders the error message instead of a blank page when a component crashes. */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Also visible in the browser console with full component stack.
    console.error('Render error:', error, info.componentStack)
  }

  render() {
    if (this.state.error) {
      return (
        <div className="splash">
          <div>
            <p>Something went wrong:</p>
            <pre>{this.state.error.message}</pre>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
