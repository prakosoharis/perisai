import { brand } from '@perisai/config';

export function Logo({ suffix }: { suffix?: string }) {
  return (
    <div className="logo">
      <svg width="22" height="22" viewBox={brand.logo.viewBox} fill="none" stroke="var(--brass)" strokeWidth={brand.logo.strokeWidth} strokeLinejoin="round" aria-hidden="true">
        <path d={brand.logo.path} />
      </svg>
      <span className="logo-word">{brand.wordmark}</span>
      {suffix ? <span className="logo-suffix">{suffix}</span> : null}
    </div>
  );
}
