import { Component, lazy, Suspense, useEffect, type ReactNode } from 'react'
import { reportSlowDrawing } from '../ui/motion/calm'

const SceneCanvas = lazy(() => import('./SceneCanvas'))
const hasWebGL = typeof WebGL2RenderingContext !== 'undefined'

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}

export function DreamScene() {
  useEffect(() => {
    if (!hasWebGL) reportSlowDrawing()
  }, [])

  return (
    <div className="night-sky" aria-hidden="true">
      {hasWebGL && (
        <SceneBoundary>
          <Suspense fallback={null}>
            <SceneCanvas />
          </Suspense>
        </SceneBoundary>
      )}
    </div>
  )
}
