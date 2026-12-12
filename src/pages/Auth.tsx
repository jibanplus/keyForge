import { useState } from 'react';
import { KeySquare, Loader2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Input, Button } from '@/components/ui';

export default function Auth() {
  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const { signIn, signUp, resetPassword } = useAuth();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    if (mode === 'forgot') {
      const { error: err } = await resetPassword(email);
      setLoading(false);
      if (err) { setError(err); return; }
      setSent(true);
      return;
    }
    const { error: err } = mode === 'signin' ? await signIn(email, password) : await signUp(email, password);
    setLoading(false);
    if (err) setError(err);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 p-4">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/10 ring-1 ring-emerald-500/20">
            <KeySquare className="h-7 w-7 text-emerald-400" />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-white">KeyForge</h1>
          <p className="mt-1 text-sm text-slate-400">API Seller Platform</p>
        </div>

        <div className="rounded-2xl bg-slate-900 p-8 ring-1 ring-slate-800">
          {mode !== 'forgot' && (
            <div className="mb-6 grid grid-cols-2 gap-1 rounded-lg bg-slate-800 p-1">
              {(['signin', 'signup'] as const).map(m => (
                <button
                  key={m}
                  onClick={() => { setMode(m); setError(null); setSent(false); }}
                  className={'rounded-md py-2 text-sm font-medium transition ' + (mode === m ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white')}
                >
                  {m === 'signin' ? 'Sign In' : 'Create Account'}
                </button>
              ))}
            </div>
          )}

          {mode === 'forgot' && (
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-200">Reset your password</h2>
              <button onClick={() => { setMode('signin'); setError(null); setSent(false); }} className="text-xs text-emerald-400 hover:text-emerald-300">Back to sign in</button>
            </div>
          )}

          {sent ? (
            <div className="rounded-lg bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
              If an account exists for <span className="font-medium">{email}</span>, a password reset link has been sent to that email. Check your inbox (and spam folder).
            </div>
          ) : (
          <form onSubmit={submit} className="space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-300">Email</span>
              <input
                type="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2.5 text-sm text-white outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                placeholder="you@example.com"
              />
            </label>
            {mode !== 'forgot' && (
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-slate-300">Password</span>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2.5 text-sm text-white outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                  placeholder="Any password you like"
                />
              </label>
            )}

            {error && <p className="rounded-lg bg-rose-500/10 px-3 py-2 text-sm text-rose-400">{error}</p>}

            <Button className="w-full" loading={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {mode === 'signin' ? 'Sign In' : mode === 'signup' ? 'Create Account' : 'Send Reset Link'}
            </Button>
          </form>
          )}

          {mode === 'signin' && !sent && (
            <button onClick={() => { setMode('forgot'); setError(null); setSent(false); }} className="mt-4 w-full text-center text-xs text-slate-400 hover:text-emerald-400">
              Forgot password?
            </button>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-slate-400">
          New accounts start as buyers with a zero balance. Ask the admin to make you an admin.
        </p>
      </div>
    </div>
  );
}
