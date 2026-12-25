import { Component, type ReactNode } from 'react'
import { Astrolabe, Eye } from '../shared/motifs'
import { DreamButton } from '../shared/ui/motion'

interface Props {
  resetKey: string
  children: ReactNode
}

interface State {
  failed: boolean
  needsReload: boolean
  resetKey: string
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false, needsReload: false, resetKey: this.props.resetKey }

  // A page file that failed to download stays failed until the browser reloads.
  static getDerivedStateFromError(error: unknown) {
    return { failed: true, needsReload: error instanceof TypeError && /import/i.test(error.message) }
  }

  static getDerivedStateFromProps({ resetKey }: Props, state: State) {
    return resetKey === state.resetKey ? null : { failed: false, resetKey }
  }

  render() {
    if (!this.state.failed) return this.props.children

    return (
      <div role="alert" className="safe-x mx-auto flex min-h-[60dvh] max-w-md flex-col items-center justify-center gap-4 text-center">
        <Astrolabe>
          <Eye className="w-20" />
        </Astrolabe>
        <h1 className="text-heading">這個夢散開了</h1>
        <p className="text-fore-dim">畫面暫時無法顯示，再試一次通常就會回來。</p>
        <DreamButton type="button" onClick={() => (this.state.needsReload ? location.reload() : this.setState({ failed: false }))}>
          再試一次
        </DreamButton>
      </div>
    )
  }
}
