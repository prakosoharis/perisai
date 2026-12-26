'use client';

import { t } from '@perisai/shared';
import { useActionState } from 'react';
import { signIn, type LoginState } from './actions';

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(signIn, { error: null });
  return (
    <form action={action} className="login-form" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <label className="field">
        {t('common.email')}
        <input name="email" type="email" autoComplete="username" required />
      </label>
      <label className="field">
        {t('common.password')}
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      {state.error ? (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      ) : null}
      <button type="submit" className="btn-primary" disabled={pending}>
        {pending ? t('common.loading') : t('common.signIn')}
      </button>
    </form>
  );
}
