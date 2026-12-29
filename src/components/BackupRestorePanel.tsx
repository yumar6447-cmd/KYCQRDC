'use client';

import { useActionState } from 'react';
import { DatabaseBackup, UploadCloud } from 'lucide-react';
import {
  triggerSnapshotBackupAction,
  restoreBackupAction,
  type BackupActionState,
} from '@/app/admin/settings/actions';

const initialState: BackupActionState = {};

export function BackupRestorePanel({
  recentSnapshots,
}: {
  recentSnapshots: { name: string; created_at?: string }[];
}) {
  const [snapState, snapAction, snapPending] = useActionState(triggerSnapshotBackupAction, initialState);
  const [restState, restAction, restPending] = useActionState(restoreBackupAction, initialState);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 lg:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-slate-900">
          <DatabaseBackup className="h-5 w-5 text-[var(--brand-green)]" />
          <h2 className="text-base font-bold">Automatic Backups &amp; Safe Restore</h2>
        </div>
        <form action={snapAction}>
          <button
            type="submit"
            disabled={snapPending}
            className="rounded-xl bg-[var(--brand-green)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            {snapPending ? 'Saving Snapshot...' : 'Save Snapshot Backup Now'}
          </button>
        </form>
      </div>

      {snapState.success && (
        <p className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900">
          {snapState.success}
        </p>
      )}
      {snapState.error && (
        <p className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
          {snapState.error}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 text-xs">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
          <p className="font-bold text-slate-900">Recent Automatic / Manual Snapshots (Daily 02:00 UTC)</p>
          {recentSnapshots.length === 0 ? (
            <p className="text-slate-500">No cloud snapshots stored yet. Click &quot;Save Snapshot Backup Now&quot; to create one.</p>
          ) : (
            <ul className="space-y-1 font-mono text-[11px] text-slate-700">
              {recentSnapshots.map((s) => (
                <li key={s.name}>• {s.name}</li>
              ))}
            </ul>
          )}
        </div>

        <form action={restAction} className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
          <div className="flex items-center gap-1.5 font-bold text-slate-900">
            <UploadCloud className="h-4 w-4 text-[var(--brand-navy)]" />
            <span>Verify or Restore JSON Backup</span>
          </div>
          <input
            type="file"
            name="backup_file"
            accept="application/json,.json"
            required
            className="block w-full text-xs"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              name="mode"
              value="dry_run"
              disabled={restPending}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-800 disabled:opacity-50"
            >
              {restPending ? 'Checking...' : 'Dry-Run Verify'}
            </button>
            <button
              type="submit"
              name="mode"
              value="restore"
              disabled={restPending}
              className="rounded-lg bg-[var(--brand-navy)] px-3 py-1.5 font-semibold text-white disabled:opacity-50"
            >
              {restPending ? 'Restoring...' : 'Restore Upsert'}
            </button>
          </div>
          {restState.success && (
            <p className="rounded-lg bg-emerald-50 border border-emerald-200 p-2 text-emerald-900">
              {restState.success}
            </p>
          )}
          {restState.error && (
            <p className="rounded-lg bg-red-50 border border-red-200 p-2 text-red-700">
              {restState.error}
            </p>
          )}
        </form>
      </div>
    </section>
  );
}
