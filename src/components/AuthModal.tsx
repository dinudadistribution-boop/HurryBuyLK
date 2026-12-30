import { useEffect, useState, type FormEvent } from 'react';
import {
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { Loader2, Lock, ShieldCheck, X } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { ADMIN_EMAIL, LOGO_PATH } from '../types';

interface AuthModalProps {
  open: boolean;
  defaultMode?: 'admin' | 'customer';
  onClose: () => void;
  onAuthenticated: (isAdmin: boolean) => void;
}

export function AuthModal({
  open,
  defaultMode = 'admin',
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const [mode, setMode] = useState<'admin' | 'customer'>(defaultMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setMode(defaultMode);
      setError('');
    }
  }, [open, defaultMode]);

  if (!open) return null;

  const mapAuthError = (code?: string, fallback?: string): string => {
    switch (code) {
      case 'auth/operation-not-allowed':
        return 'Email/Password sign-in is not enabled yet in Firebase Console. Please use "Continue with Google" for dinudadistribution@gmail.com, or enable Email/Password under Authentication → Sign-in method.';
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'Invalid admin credentials. Make sure this account exists in Firebase Auth or sign in with Google.';
      case 'auth/popup-closed-by-user':
        return 'Sign-in window was closed before completing.';
      case 'auth/too-many-requests':
        return 'Too many attempts. Please wait a moment and try again.';
      default:
        return fallback || 'Unable to sign in right now. Please try again.';
    }
  };

  const handleGoogleLogin = async () => {
    setError('');
    setLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const userEmail = (cred.user.email || '').toLowerCase();
      if (mode === 'admin') {
        if (userEmail !== ADMIN_EMAIL.toLowerCase()) {
          await signOut(auth);
          setError(
            `Access denied. Only ${ADMIN_EMAIL} is authorized to log in as admin.`,
          );
          return;
        }
        onAuthenticated(true);
        onClose();
      } else {
        onAuthenticated(userEmail === ADMIN_EMAIL.toLowerCase() && cred.user.emailVerified);
        onClose();
      }
    } catch (err: unknown) {
      const firebaseErr = err as { code?: string; message?: string };
      setError(mapAuthError(firebaseErr.code, firebaseErr.message));
    } finally {
      setLoading(false);
    }
  };

  const handleAdminPasswordLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const normalizedEmail = email.trim().toLowerCase();
    if (normalizedEmail !== ADMIN_EMAIL.toLowerCase()) {
      setError(`Only ${ADMIN_EMAIL} can access the admin dashboard.`);
      return;
    }

    setLoading(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, normalizedEmail, password);
      if (!cred.user.emailVerified) {
        setError(
          'Your admin email is not marked verified yet in Firebase Auth. Use "Continue with Google" with dinudadistribution@gmail.com for immediate verified access.',
        );
        return;
      }
      setPassword('');
      onAuthenticated(true);
      onClose();
    } catch (err: unknown) {
      const firebaseErr = err as { code?: string; message?: string };
      setError(mapAuthError(firebaseErr.code, firebaseErr.message));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Account sign in"
    >
      <div
        className="w-full max-w-md bg-[#0D1424] border border-[#1F2D4A] rounded-2xl p-6 shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src={LOGO_PATH}
              alt="HurryBuy LK logo"
              className="w-10 h-10 rounded-lg bg-white p-0.5 object-contain shrink-0"
            />
            <div>
              <h2 className="text-lg font-semibold text-white">HurryBuy LK Account</h2>
              <p className="text-xs text-slate-400">
                {mode === 'admin'
                  ? 'Restricted store owner console'
                  : 'Sign in for a faster experience'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Segmented Control */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-[#070B14] border border-[#1F2D4A] rounded-lg">
          <button
            type="button"
            onClick={() => {
              setMode('admin');
              setError('');
            }}
            className={`px-3 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
              mode === 'admin'
                ? 'bg-[#131D33] text-amber-400'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Login as Admin
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('customer');
              setError('');
            }}
            className={`px-3 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'customer'
                ? 'bg-[#131D33] text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Customer
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 leading-relaxed">
            {error}
          </div>
        )}

        {mode === 'admin' ? (
          <div className="space-y-4">
            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleLogin}
              className="w-full h-11 rounded-lg bg-white text-slate-900 font-semibold text-sm hover:bg-slate-100 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Lock className="w-4 h-4 text-slate-700" />
              )}
              Continue with Google (Admin)
            </button>

            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span className="h-px flex-1 bg-[#1F2D4A]" />
              <span>or use email &amp; password</span>
              <span className="h-px flex-1 bg-[#1F2D4A]" />
            </div>

            <form onSubmit={handleAdminPasswordLogin} className="space-y-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Admin Email</label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={ADMIN_EMAIL}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-[#1F2D4A] text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Password</label>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter admin password"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-[#1F2D4A] text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-400"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full h-10 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                Sign In as Admin
              </button>
            </form>

            <p className="text-[11px] text-slate-500 leading-relaxed">
              Only <span className="font-mono text-slate-300">{ADMIN_EMAIL}</span> is granted
              access to add, edit, or remove products, view private supplier links, and manage
              orders.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-xs text-slate-400 leading-relaxed">
              You can shop and check out as a guest without creating an account. Sign in below
              with Google if you prefer.
            </p>
            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleLogin}
              className="w-full h-11 rounded-lg bg-[#131D33] border border-[#1F2D4A] text-white font-medium text-sm hover:border-slate-500 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Continue with Google
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
