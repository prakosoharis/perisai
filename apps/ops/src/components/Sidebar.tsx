'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Logo } from './Logo';

export const NAV = [
  { href: '/', label: 'Today' },
  { href: '/bookings', label: 'Bookings' },
  { href: '/crew', label: 'Crew' },
  { href: '/clients', label: 'Clients' },
  { href: '/invoices', label: 'Invoices and payroll' },
  { href: '/reports', label: 'Reports' },
  { href: '/security', label: 'Security and audit' },
  { href: '/settings', label: 'Settings' },
] as const;

export function Sidebar({
  name,
  initials,
  signOut,
}: {
  name: string;
  initials: string;
  signOut: () => Promise<void>;
}) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="sidebar">
      <Logo suffix="Ops" />
      <div className="nav-links">
        {NAV.map((item) => {
          const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
          return (
            <Link key={item.href} href={item.href} aria-current={active ? 'page' : undefined} className="nav-link">
              {item.label}
            </Link>
          );
        })}
      </div>
      <div className="sidebar-user">
        <span className="avatar">{initials}</span>
        <span className="sidebar-user-text">
          <span className="sidebar-user-name">{name}</span>
          <span className="sidebar-user-role">Ops lead</span>
        </span>
        <form action={signOut}>
          <button type="submit" className="link-button">
            Sign out
          </button>
        </form>
      </div>
    </nav>
  );
}
