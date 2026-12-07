export function Logo({ className = "h-7 w-7" }: { className?: string }) {
  // A mast with a sail above the water line.
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="8" className="fill-brand-600" />
      <path d="M15 6v17" stroke="white" strokeWidth="2" strokeLinecap="round" />
      <path d="M17 8l7 12h-7z" fill="white" />
      <path d="M13 11l-5 9h5z" fill="white" opacity="0.75" />
      <path d="M7 25c3 1.6 15 1.6 18 0" stroke="white" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
}
