import { Link } from 'react-router-dom';

export function Logo({ compact }: { compact?: boolean }) {
  return (
    <Link to="/" className="inline-flex items-center gap-2.5" aria-label="Locate U home">
      <img
        src="/icons/icon-192-v2.png"
        alt="Locate U"
        className={
          compact
            ? 'h-8 w-8 rounded-xl object-cover ring-1 ring-orange-400/35 shadow-sm'
            : 'h-10 w-10 rounded-2xl object-cover ring-1 ring-orange-400/35 shadow-[0_4px_14px_-4px_rgba(255,122,0,0.45)]'
        }
      />
      <span className="leading-none">
        <span className="block font-display text-[17px] font-bold tracking-tight">Locate U</span>
        {!compact && <span className="block text-[11px] font-medium text-muted">Travel companion for India</span>}
      </span>
    </Link>
  );
}
