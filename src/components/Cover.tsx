import { useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from '../lib/supabase'

export default function Cover() {
  const [showAuth, setShowAuth] = useState(false)
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Users only type a name; internally every account lives under a fixed
  // domain. Accepted short forms all normalize to the same account:
  //   user | user@ktm | user@ktm.local  →  user@ktm.local
  // Any other value containing '@' is treated as a full email so accounts
  // created with real email addresses keep working.
  const AUTH_DOMAIN = 'ktm.local'
  function authEmail(): string {
    const value = username.trim().toLowerCase()
    if (value.includes('@')) {
      const short = value.match(/^(.+)@(?:ktm|ktm\.local)$/)
      if (short) return `${short[1]}@${AUTH_DOMAIN}`
      return value
    }
    return `${value}@${AUTH_DOMAIN}`
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const email = authEmail()
    const { error } =
      mode === 'signin'
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password })
    setBusy(false)
    if (error) setError(error.message)
    // On successful signup Supabase sends a confirmation email if enabled;
    // otherwise onAuthStateChange in App switches to the map automatically.
  }

  return (
    <div className="cover">
      <h1 className="cover-title">
        Kathmandu
        <br />
        Secret Map
      </h1>

      {showAuth ? (
        <form className="card auth-form" onSubmit={submit}>
          <label>
            Username
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              autoFocus
              autoComplete="username"
              placeholder="name or name@ktm"
            />
          </label>
          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            />
          </label>
          {error && <p className="error">{error}</p>}
          <button className="btn primary" type="submit" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}
          </button>
          <button
            type="button"
            className="btn ghost"
            onClick={() => {
              setMode(mode === 'signin' ? 'signup' : 'signin')
              setError('')
            }}
          >
            {mode === 'signin' ? 'Need an account? Sign up' : 'Already have an account? Sign in'}
          </button>
        </form>
      ) : (
        <button className="btn primary cover-login" onClick={() => setShowAuth(true)}>
          Sign in
        </button>
      )}
    </div>
  )
}
