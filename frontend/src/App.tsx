import { useState } from 'react'
import Home from './pages/Home'
import Capture from './pages/Capture'
import ExtractReview from './pages/ExtractReview'
import DebriefDetail from './pages/DebriefDetail'
import Drills from './pages/Drills'

type View =
  | { name: 'home' }
  | { name: 'capture' }
  | { name: 'review'; id: number }
  | { name: 'detail'; id: number }
  | { name: 'drills' }

function App() {
  const [view, setView] = useState<View>({ name: 'home' })

  if (view.name === 'capture') {
    return (
      <Capture
        onSaved={(id) => setView({ name: 'review', id })}
        onCancel={() => setView({ name: 'home' })}
      />
    )
  }

  if (view.name === 'review') {
    return (
      <ExtractReview
        id={view.id}
        onDone={() => setView({ name: 'home' })}
        onCancel={() => setView({ name: 'home' })}
      />
    )
  }

  if (view.name === 'detail') {
    return <DebriefDetail id={view.id} onBack={() => setView({ name: 'home' })} />
  }

  if (view.name === 'drills') {
    return <Drills onBack={() => setView({ name: 'home' })} />
  }

  return (
    <Home
      onNewDebrief={() => setView({ name: 'capture' })}
      onSelectDebrief={(id) => setView({ name: 'detail', id })}
      onOpenDrills={() => setView({ name: 'drills' })}
    />
  )
}

export default App
