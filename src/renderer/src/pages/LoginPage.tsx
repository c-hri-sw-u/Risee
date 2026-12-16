import { useState } from 'react'
import { useAuth } from '../contexts/AuthContext'

export default function LoginPage() {
    const { signInWithPassword, signInWithGoogle } = useAuth()
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [error, setError] = useState<string | null>(null)
    const [loading, setLoading] = useState(false)

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setLoading(true)
        setError(null)

        try {
            const { error } = await signInWithPassword(email, password)
            if (error) {
                setError(error.message)
            } else {
                // Close the window on success if strictly in a popup (login) window
                // We can detect this by checking the hash or just try closing
                window.close()
            }
        } catch (err: any) {
            setError(err.message || 'Failed to sign in')
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="flex flex-col items-center justify-center min-h-screen bg-[var(--st-window-bg)] text-[var(--st-text-primary)] p-4">
            <div className="w-full max-w-sm space-y-8">
                <div className="text-center">
                    <h2 className="text-3xl font-bold tracking-tight text-[var(--st-text-primary)]">Sign in to Risee</h2>
                    <p className="mt-2 text-sm text-[var(--st-text-secondary)]">
                        Enter your credentials to access your workspace
                    </p>
                </div>

                <div>
                    <button
                        type="button"
                        onClick={signInWithGoogle}
                        className="group relative flex w-full items-center justify-center gap-2 rounded-md border border-[var(--st-input-border)] bg-[var(--st-input-bg)] px-3 py-2 text-sm font-semibold text-[var(--st-text-primary)] hover:bg-[var(--st-btn-secondary-hover)]"
                    >
                        <svg width="18" height="18" viewBox="0 0 18 18" xmlns="http://www.w3.org/2000/svg">
                            <path d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615Z" fill="#4285F4"/>
                            <path d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18Z" fill="#34A853"/>
                            <path d="M3.964 10.706A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.706V4.962H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.038l3.007-2.332Z" fill="#FBBC05"/>
                            <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.962L3.964 7.294C4.672 5.163 6.656 3.58 9 3.58Z" fill="#EA4335"/>
                        </svg>
                        Continue with Google
                    </button>
                </div>

                <div className="flex items-center gap-3">
                    <div className="flex-1 h-px bg-[var(--st-input-border)]" />
                    <span className="text-xs text-[var(--st-text-secondary)]">or</span>
                    <div className="flex-1 h-px bg-[var(--st-input-border)]" />
                </div>

                <form className="space-y-6" onSubmit={handleSubmit}>
                    <div className="-space-y-px rounded-md shadow-sm">
                        <div>
                            <label htmlFor="email-address" className="sr-only">Email address</label>
                            <input
                                id="email-address"
                                name="email"
                                type="email"
                                required
                                className="relative block w-full rounded-t-md border-0 py-1.5 px-3 ring-1 ring-inset ring-[var(--st-input-border)] placeholder:text-[var(--st-input-placeholder)] focus:z-10 focus:ring-2 focus:ring-[var(--st-btn-primary-bg)] sm:text-sm sm:leading-6 bg-[var(--st-input-bg)] text-[var(--st-input-text)]"
                                placeholder="Email address"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                            />
                        </div>
                        <div>
                            <label htmlFor="password" className="sr-only">Password</label>
                            <input
                                id="password"
                                name="password"
                                type="password"
                                required
                                className="relative block w-full rounded-b-md border-0 py-1.5 px-3 ring-1 ring-inset ring-[var(--st-input-border)] placeholder:text-[var(--st-input-placeholder)] focus:z-10 focus:ring-2 focus:ring-[var(--st-btn-primary-bg)] sm:text-sm sm:leading-6 bg-[var(--st-input-bg)] text-[var(--st-input-text)]"
                                placeholder="Password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                            />
                        </div>
                    </div>

                    {error && (
                        <div className="text-red-500 text-sm text-center">
                            {error}
                        </div>
                    )}

                    <div>
                        <button
                            type="submit"
                            disabled={loading}
                            className="group relative flex w-full justify-center rounded-md bg-[var(--st-btn-primary-bg)] px-3 py-2 text-sm font-semibold text-[var(--st-btn-primary-text)] hover:bg-[var(--st-btn-primary-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--st-btn-primary-bg)] disabled:opacity-70"
                        >
                            {loading ? 'Signing in...' : 'Sign in'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    )
}
