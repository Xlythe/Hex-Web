import { useState } from 'react';
import type { FormEvent } from 'react';
import type { AuthResult } from '../contexts/AuthManager';
import { useAuth } from '../hooks/useAuth';
import { Dialog } from './Dialog';

interface SignupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSignupSuccess: (authResult: AuthResult) => void;
}

const signupErrors: Record<string, string> = {
  DUPLICATE_NICK: 'That nickname is taken. Choose another one.',
  NICK_TOO_LONG: 'Use a nickname with 32 characters or fewer.',
  NICK_INVALID_SYMBOLS: 'Use letters, numbers, hyphens, or underscores in your nickname.',
  NICK_NO_ENG_LETTERS: 'Include at least three consecutive letters in your nickname.',
  INVALID_PASSWORD: 'Use a password with at least 8 characters.',
};

export function SignupModal({ isOpen, onClose, onSignupSuccess }: SignupModalProps) {
  if (!isOpen) return null;
  return <SignupForm onClose={onClose} onSignupSuccess={onSignupSuccess} />;
}

function SignupForm({ onClose, onSignupSuccess }: Omit<SignupModalProps, 'isOpen'>) {
  const { signup } = useAuth();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const fields = new FormData(event.currentTarget);
    const name = String(fields.get('name') ?? '').trim();
    const password = String(fields.get('password') ?? '');
    if (!name || !password.trim()) {
      setError('Enter a nickname and password.');
      return;
    }
    setPending(true);
    setError('');
    try {
      const result = await signup({ name, password }, password);
      if (result.success) {
        onSignupSuccess(result);
      } else {
        const code = typeof result.error === 'string' ? result.error : result.error?.message;
        setError((code && signupErrors[code]) || 'Could not create your account. Please try again.');
      }
    } catch {
      setError('Could not create your account. Please try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog title="Create account" onClose={pending ? () => {} : onClose} className="hex-auth-dialog">
      <form className="hex-auth-form" onSubmit={submit}>
        <label>Nickname <input name="name" autoComplete="username" minLength={2} maxLength={32} required /></label>
        <label>Password <input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={256} placeholder="At least 8 characters" required /></label>
        {error && <p role="alert" className="text-red-700 dark:text-red-400">{error}</p>}
        <div className="hex-dialog-actions">
          <button type="button" onClick={onClose} disabled={pending}>Cancel</button>
          <button type="submit" disabled={pending}>{pending ? 'Creating account…' : 'Sign Up'}</button>
        </div>
      </form>
    </Dialog>
  );
}
