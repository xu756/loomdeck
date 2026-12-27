import { cn } from '@/lib/utils';

export function LoomDeckLogo({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 128 128"
      fill="none"
      aria-hidden="true"
      className={cn('h-7 w-7 shrink-0', className)}
    >
      <defs>
        <linearGradient id="ld-logo-bg" x1="12" y1="8" x2="116" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2B241E" />
          <stop offset="100%" stopColor="#191512" />
        </linearGradient>
        <linearGradient id="ld-logo-accent" x1="28" y1="26" x2="102" y2="100" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E2A974" />
          <stop offset="100%" stopColor="#A85E33" />
        </linearGradient>
      </defs>
      <rect x="6" y="6" width="116" height="116" rx="28" fill="url(#ld-logo-bg)" />
      <rect x="7" y="7" width="114" height="114" rx="27" stroke="#E2A974" strokeOpacity="0.24" strokeWidth="2" />
      <rect x="28" y="30" width="54" height="44" rx="10" fill="#F5EFE6" fillOpacity="0.16" />
      <rect x="38" y="42" width="56" height="44" rx="10" fill="#F5EFE6" fillOpacity="0.92" />
      <rect x="46" y="54" width="54" height="44" rx="10" fill="url(#ld-logo-accent)" />
      <rect x="57" y="67" width="22" height="5" rx="2.5" fill="#FFF9F2" fillOpacity="0.92" />
      <rect x="57" y="77" width="32" height="5" rx="2.5" fill="#FFF9F2" fillOpacity="0.58" />
    </svg>
  );
}
