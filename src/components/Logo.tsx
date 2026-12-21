// The mark from src-tauri/icons/app-icon.svg without its disc, in the theme's accent.
export default function Logo() {
  return (
    <svg viewBox="0 0 64 64" className="size-[18px] flex-none text-accent" aria-hidden>
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <path d="M32 6 A26 26 0 1 0 58 32" strokeWidth="7" />
        <path d="M32 17 V32 L43 37" strokeWidth="6" />
      </g>
      <circle cx="50.38" cy="13.62" r="4" fill="currentColor" />
    </svg>
  );
}
