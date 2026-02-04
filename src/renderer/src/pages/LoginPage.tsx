import { useState } from 'react'
import { useAuth } from '../contexts/AuthContext'

export default function LoginPage() {
    const { signInWithPassword } = useAuth()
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

                <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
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
