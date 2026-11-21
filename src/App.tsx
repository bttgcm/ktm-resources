import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import Cover from './components/Cover'
import ErrorBoundary from './components/ErrorBoundary'
import MapApp from './components/MapApp'
import { supabase } from './lib/supabase'

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  if (loading) return <div className="splash">Loading…</div>

  // Anonymous visitors only ever see the cover page.
  return (
    <ErrorBoundary>
      {session ? <MapApp key={session.user.id} /> : <Cover />}
    </ErrorBoundary>
  )
}
