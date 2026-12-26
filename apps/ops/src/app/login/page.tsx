import { Logo } from '@/components/Logo';
import { LoginForm } from './LoginForm';

export const dynamic = 'force-dynamic';

export default function LoginPage() {
  return (
    <main className="login-page">
      <div className="login-card">
        <Logo suffix="Ops" />
        <div>
          <h1 style={{ fontSize: 22 }}>Sign in</h1>
          <p className="page-sub">Operations dashboard</p>
        </div>
        <LoginForm />
      </div>
    </main>
  );
}
