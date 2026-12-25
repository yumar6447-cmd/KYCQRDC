'use server';

import { revalidatePath } from 'next/cache';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';

export async function castSecretBallotAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data: profile } = await supabase
    .from('profiles')
    .select('id')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile) return;

  const electionId = String(formData.get('election_id') ?? '');
  const optionId = String(formData.get('option_id') ?? '');
  if (!electionId || !optionId) return;

  // Record voter receipt first (enforces one member, one vote)
  const { error: receiptErr } = await supabase.from('voter_receipts').insert({
    election_id: electionId,
    voter_profile_id: profile.id,
  });

  if (receiptErr) return;

  // Record anonymized ballot choice (secret ballot)
  await supabase.from('secret_ballots').insert({
    election_id: electionId,
    option_id: optionId,
  });

  revalidatePath('/member/voting');
}

export async function proposeAmendmentAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data: profile } = await supabase
    .from('profiles')
    .select('id')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile) return;

  const title = String(formData.get('title') ?? '').trim();
  const proposedText = String(formData.get('proposed_text') ?? '').trim();
  if (!title || !proposedText) return;

  await supabase.from('bye_law_amendments').insert({
    proposed_by: profile.id,
    title,
    proposed_text: proposedText,
    status: 'open',
  });

  revalidatePath('/member/voting');
}
