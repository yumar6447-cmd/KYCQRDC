import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { PortalShell } from '@/components/PortalShell';
import { postQuestionAction, postReplyAction } from './actions';

async function MemberQaContent() {
  if (!isSupabaseConfigured()) redirect('/login');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, full_name, membership_no')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile) redirect('/login');

  const { data: threads } = await supabase
    .from('qa_threads')
    .select('*, profiles ( full_name ), qa_replies ( id, reply_text, profiles ( full_name ) )')
    .order('created_at', { ascending: false });

  return (
    <PortalShell title="Q&A Board (Moderated)" roleBadge={profile.membership_no ?? 'Member'} userName={profile.full_name}>
      <div className="mb-4">
        <Link href="/member" className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
          ← Back to Member Portal
        </Link>
      </div>

      <div className="space-y-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Ask a Question</h2>
          <p className="text-xs text-slate-500 mt-0.5">Questions are reviewed by a moderator before appearing to all members.</p>
          <form action={postQuestionAction} className="mt-3 flex gap-2">
            <input name="question" required placeholder="Type your question..." className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
            <button type="submit" className="rounded-xl bg-[var(--brand-green)] px-4 py-2 text-xs font-semibold text-white">
              Post
            </button>
          </form>
        </section>

        <section className="space-y-4">
          {(threads ?? []).map((t) => {
            const author = t.profiles as { full_name?: string } | null;
            const replies = (t.qa_replies ?? []) as { id: string; reply_text: string; profiles: { full_name?: string } | null }[];
            return (
              <div key={t.id} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                <div className="flex justify-between text-xs text-slate-500">
                  <span>{author?.full_name ?? 'Member'}</span>
                  <span className="capitalize">{t.status}</span>
                </div>
                <p className="text-sm font-semibold text-slate-900">{t.question}</p>
                {replies.length > 0 && (
                  <div className="space-y-1.5 border-t border-slate-100 pt-2 text-xs text-slate-700">
                    {replies.map((r) => (
                      <p key={r.id}>
                        <strong>{r.profiles?.full_name ?? 'Member'}:</strong> {r.reply_text}
                      </p>
                    ))}
                  </div>
                )}
                {t.status === 'approved' && (
                  <form action={postReplyAction} className="flex gap-2 pt-1">
                    <input type="hidden" name="thread_id" value={t.id} />
                    <input name="reply_text" required placeholder="Write a reply..." className="flex-1 rounded-lg border border-slate-300 px-3 py-1 text-xs" />
                    <button type="submit" className="rounded-lg bg-slate-800 px-3 py-1 text-xs font-semibold text-white">
                      Reply
                    </button>
                  </form>
                )}
              </div>
            );
          })}
        </section>
      </div>
    </PortalShell>
  );
}

export default function MemberQaPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <MemberQaContent />
    </Suspense>
  );
}
