'use server';

import { revalidatePath } from 'next/cache';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { uploadToBucket } from '@/lib/supabase/storage';
import { writeAuditLog } from '@/lib/auth/audit';

const MAX_RECEIPT_BYTES = 2 * 1024 * 1024;
const ALLOWED_RECEIPT_MIME = ['image/jpeg', 'image/png', 'application/pdf'];

export interface ContributionActionState {
  success?: string;
  error?: string;
}

async function requireSuperAdmin() {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role_type')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!profile || profile.role_type !== 'super_admin') return null;
  return { user, profile, supabase };
}

export async function recordExternalContributionAction(
  _prev: ContributionActionState,
  formData: FormData
): Promise<ContributionActionState> {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  if (!ctx || !admin) return { error: 'Super Admin access required.' };

  const memberProfileId = String(formData.get('member_profile_id') ?? '').trim();
  const amount = Number(formData.get('amount') ?? 0);
  const paymentDate = String(formData.get('payment_date') ?? '').trim();
  const method = String(formData.get('method') ?? 'bank_transfer').trim();
  const reference = String(formData.get('reference') ?? '').trim();
  const description = String(formData.get('description') ?? '').trim();
  const purpose = String(formData.get('contribution_purpose') ?? '').trim();
  const purposeOther = String(formData.get('contribution_purpose_other') ?? '').trim();
  const mode = String(formData.get('contribution_mode') ?? 'voluntary').trim();
  const invoiceId = String(formData.get('invoice_id') ?? '').trim();
  const receiptFile = formData.get('receipt_file') as File | null;

  if (!memberProfileId || !Number.isFinite(amount) || amount <= 0 || !paymentDate || !purpose) {
    return { error: 'Contributor, amount, date, and purpose are required.' };
  }
  if (purpose === 'Other' && !purposeOther) {
    return { error: 'Please specify the purpose when "Other" is selected.' };
  }
  if (mode === 'due_payment' && !invoiceId) {
    return { error: 'Please select a named due when applying contribution to a due.' };
  }

  let receiptUrl: string | null = null;
  if (receiptFile && receiptFile.size > 0) {
    if (!ALLOWED_RECEIPT_MIME.includes(receiptFile.type)) {
      return { error: 'Receipt must be JPEG, PNG, or PDF.' };
    }
    if (receiptFile.size > MAX_RECEIPT_BYTES) {
      return { error: 'Receipt must be 2 MB or less.' };
    }
    const ext = receiptFile.type === 'application/pdf' ? 'pdf' : receiptFile.type === 'image/png' ? 'png' : 'jpg';
    const uploaded = await uploadToBucket({
      bucket: 'receipts',
      path: `contributions/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`,
      file: receiptFile,
      fallbackClient: ctx.supabase,
    });
    if (uploaded.error) return { error: `Receipt upload failed: ${uploaded.error}` };
    receiptUrl = uploaded.publicUrl ?? null;
  }

  const receiptNo = `INT-${Date.now().toString(36).toUpperCase()}`;
  const { data: inserted, error } = await admin
    .from('payments')
    .insert({
      payer_type: 'internal',
      member_profile_id: memberProfileId,
      invoice_id: mode === 'due_payment' ? invoiceId : null,
      amount,
      method: ['cash', 'bank_transfer', 'paystack'].includes(method) ? method : 'bank_transfer',
      reference: reference || receiptNo,
      receiving_officer_id: ctx.profile.id,
      receipt_no: receiptNo,
      receipt_url: receiptUrl,
      contribution_category: 'internal',
      contribution_mode: mode === 'due_payment' ? 'due_payment' : 'voluntary',
      contribution_purpose: purpose,
      contribution_purpose_other: purpose === 'Other' ? purposeOther : null,
      description: description || null,
      payment_date: paymentDate,
      status: 'recorded',
    })
    .select('id')
    .single();

  if (error || !inserted) {
    return { error: error?.message ?? 'Could not record contribution.' };
  }

  if (mode === 'due_payment' && invoiceId) {
    const { data: inv } = await admin
      .from('invoices_and_charges')
      .select('amount, net_amount')
      .eq('id', invoiceId)
      .maybeSingle();
    if (inv) {
      const target = Number(inv.net_amount ?? inv.amount);
      const { data: paidRows } = await admin
        .from('payments')
        .select('amount')
        .eq('invoice_id', invoiceId)
        .eq('status', 'recorded');
      const totalPaid = (paidRows ?? []).reduce((s, r) => s + Number(r.amount ?? 0), 0);
      await admin
        .from('invoices_and_charges')
        .update({ status: totalPaid >= target ? 'paid' : 'partial' })
        .eq('id', invoiceId);
    }
  }

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: 'record_external_contribution',
    targetTable: 'payments',
    targetId: inserted.id,
    newData: {
      memberProfileId,
      amount,
      purpose,
      purposeOther: purpose === 'Other' ? purposeOther : null,
      mode,
      invoiceId: mode === 'due_payment' ? invoiceId : null,
    },
  });

  revalidatePath('/admin/contributions');
  revalidatePath('/admin/accounts');
  revalidatePath('/admin');
  revalidatePath('/member');
  revalidatePath('/member/accounts');
  revalidatePath('/executive');
  revalidatePath('/executive/accounts');

  return { success: `Internal contribution (member/executive) recorded (#${receiptNo}).` };
}

export async function recordInternalContributionAction(
  _prev: ContributionActionState,
  formData: FormData
): Promise<ContributionActionState> {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  if (!ctx || !admin) return { error: 'Super Admin access required.' };

  const amount = Number(formData.get('amount') ?? 0);
  const paymentDate = String(formData.get('payment_date') ?? '').trim();
  const method = String(formData.get('method') ?? 'bank_transfer').trim();
  const reference = String(formData.get('reference') ?? '').trim();
  const donorName = String(formData.get('donor_name') ?? '').trim();
  const donorConsent = formData.get('donor_consent') === 'on';
  const purpose = String(formData.get('contribution_purpose') ?? '').trim();
  const purposeOther = String(formData.get('contribution_purpose_other') ?? '').trim();
  const description = String(formData.get('description') ?? '').trim();

  if (!Number.isFinite(amount) || amount <= 0 || !paymentDate || !purpose) {
    return { error: 'Amount, date, and purpose are required.' };
  }
  if (purpose === 'Other' && !purposeOther) {
    return { error: 'Please specify the purpose when "Other" is selected.' };
  }

  const receiptNo = `EXT-${Date.now().toString(36).toUpperCase()}`;
  const { data: inserted, error } = await admin
    .from('payments')
    .insert({
      payer_type: 'external',
      amount,
      method: ['cash', 'bank_transfer', 'paystack'].includes(method) ? method : 'bank_transfer',
      reference: reference || receiptNo,
      receiving_officer_id: ctx.profile.id,
      receipt_no: receiptNo,
      contribution_category: 'external',
      contribution_mode: 'voluntary',
      contribution_purpose: purpose,
      contribution_purpose_other: purpose === 'Other' ? purposeOther : null,
      description: description || null,
      payment_date: paymentDate,
      donor_name: donorName || null,
      donor_consent: donorConsent,
      status: 'recorded',
    })
    .select('id')
    .single();

  if (error || !inserted) {
    return { error: error?.message ?? 'Could not record internal contribution.' };
  }

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: 'record_internal_contribution',
    targetTable: 'payments',
    targetId: inserted.id,
    newData: { amount, purpose, donorConsent },
  });

  revalidatePath('/admin/contributions');
  revalidatePath('/admin/accounts');
  revalidatePath('/admin');
  revalidatePath('/member');
  revalidatePath('/executive');

  return { success: `External contribution (non-member) recorded (#${receiptNo}).` };
}

export async function reverseContributionAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  if (!ctx || !admin) return;

  const paymentId = String(formData.get('payment_id') ?? '');
  const reason = String(formData.get('reversal_reason') ?? '').trim();
  if (!paymentId || !reason) return;

  await admin
    .from('payments')
    .update({
      status: 'reversed',
      reversal_reason: reason,
      reversed_by: ctx.profile.id,
      reversed_at: new Date().toISOString(),
    })
    .eq('id', paymentId);

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: 'reverse_contribution',
    targetTable: 'payments',
    targetId: paymentId,
    reason,
  });

  revalidatePath('/admin/contributions');
  revalidatePath('/admin/accounts');
  revalidatePath('/admin');
  revalidatePath('/member');
  revalidatePath('/member/accounts');
  revalidatePath('/executive');
  revalidatePath('/executive/accounts');
}
