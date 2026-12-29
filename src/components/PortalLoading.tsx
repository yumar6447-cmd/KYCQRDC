export function PortalLoading({ label = 'Loading portal...' }: { label?: string }) {
  return (
    <div className="min-h-screen bg-[var(--surface-muted)] p-4 sm:p-6">
      <div className="mx-auto max-w-7xl space-y-4">
        <div className="h-14 rounded-2xl bg-white border border-slate-200 animate-pulse" />
        <p className="text-xs font-semibold text-slate-500">{label}</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="h-28 rounded-2xl bg-white border border-slate-200 animate-pulse" />
          <div className="h-28 rounded-2xl bg-white border border-slate-200 animate-pulse" />
          <div className="h-28 rounded-2xl bg-white border border-slate-200 animate-pulse" />
        </div>
        <div className="h-64 rounded-2xl bg-white border border-slate-200 animate-pulse" />
      </div>
    </div>
  );
}
