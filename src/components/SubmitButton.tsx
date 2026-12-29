'use client';

import { useFormStatus } from 'react-dom';
import { Loader2 } from 'lucide-react';

export function SubmitButton({
  children,
  pendingLabel = 'Saving...',
  className = 'rounded-xl bg-[var(--brand-green)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-green-dark)] disabled:opacity-60',
}: {
  children: React.ReactNode;
  pendingLabel?: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className={`inline-flex items-center justify-center gap-1.5 ${className}`}
    >
      {pending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      <span>{pending ? pendingLabel : children}</span>
    </button>
  );
}
