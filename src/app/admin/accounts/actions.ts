'use server';

import { revalidatePath } from 'next/cache';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { writeAuditLog } from '@/lib/auth/audit';

async function getActorContext() {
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
  if (!profile) return null;

  return { user, profile, supabase };
}

export async function chargeMonthlyDuesAction(formData: FormData) {
  const ctx = await getActorContext();
  if (!ctx) return;

  const period = String(formData.get('billing_period') ?? '').trim();
  const dueDate = String(formData.get('due_date') ?? '').trim();
  if (!period || !dueDate) return;

  await ctx.supabase.rpc('charge_monthly_dues', {
    p_period: period,
    p_due_date: dueDate,
  });

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: 'charge_monthly_dues',
    targetTable: 'invoices_and_charges',
    newData: { period, dueDate },
  });

  revalidatePath('/admin/accounts');
  revalidatePath('/member/accounts');
  revalidatePath('/member');
}

export async function chargeProjectContributionAction(formData: FormData) {
  const ctx = await getActorContext();
  if (!ctx || ctx.profile.role_type !== 'super_admin') return;

  const feeKind = String(formData.get('fee_kind') ?? 'project_contribution');
  const chargeType = feeKind === 'program_fee' ? 'program_fee' : 'project_contribution';
  const scope = String(formData.get('project_scope') ?? 'selected');
  const selectedIds = formData.getAll('program_ids').map((v) => String(v)).filter(Boolean);
  const amount = Number(formData.get('amount') ?? 0);
  const memberScope = String(formData.get('member_scope') ?? 'all');
  const selectedMemberIds = formData.getAll('member_ids').map((v) => String(v)).filter(Boolean);
  const dueDate = String(formData.get('due_date') ?? '');
  if (amount <= 0) return;

  const db = createAdminClient() ?? ctx.supabase;
  const labelPrefix = chargeType === 'program_fee' ? 'Program Contribution' : 'Project Contribution';
  let description = `${labelPrefix}: All Projects & Programs`;
  let primaryProgramId: string | null = null;

  if (scope !== 'all_projects') {
    if (selectedIds.length === 0) return;
    const { data: progs } = await db
      .from('programs')
      .select('id, title_en')
      .in('id', selectedIds);
    const titles = (progs ?? []).map((p) => p.title_en).join(', ');
    description = `${labelPrefix}: ${titles || 'Selected'}`;
    primaryProgramId = selectedIds.length === 1 ? selectedIds[0] : null;
  }

  let targetIds: string[] = [];
  if (memberScope === 'all') {
    const { data: members } = await db
      .from('profiles')
      .select('id')
      .eq('status', 'active')
      .in('role_type', ['member', 'executive', 'super_admin']);
    targetIds = (members ?? []).map((m) => m.id);
  } else {
    targetIds = selectedMemberIds;
  }

  if (targetIds.length > 0) {
    const { error: insErr } = await db.from('invoices_and_charges').insert(
      targetIds.map((memberId) => ({
        payer_type: 'member',
        member_profile_id: memberId,
        program_id: primaryProgramId,
        charge_type: chargeType,
        description,
        amount,
        due_date: dueDate || null,
        created_by: ctx.profile.id,
      }))
    );

    if (insErr) {
      await db.from('invoices_and_charges').insert(
        targetIds.map((memberId) => ({
          payer_type: 'member',
          member_profile_id: memberId,
          charge_type: 'program_fee',
          description,
          amount,
          due_date: dueDate || null,
          created_by: ctx.profile.id,
        }))
      );
    }
  }

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: `charge_${chargeType}`,
    targetTable: 'invoices_and_charges',
    targetId: primaryProgramId ?? 'all',
    newData: { amount, targetCount: targetIds.length, scope, selectedIds },
  });

  revalidatePath('/admin/accounts');
  revalidatePath('/member/accounts');
  revalidatePath('/member');
}

export async function chargePenaltyOrOtherFeeAction(formData: FormData) {
  const ctx = await getActorContext();
  if (!ctx || ctx.profile.role_type !== 'super_admin') return;

  const chargeType = String(formData.get('charge_type') ?? 'other_fee') === 'fine' ? 'fine' : 'other_fee';
  const title = String(formData.get('title') ?? '').trim();
  const amount = Number(formData.get('amount') ?? 0);
  const memberScope = String(formData.get('member_scope') ?? 'all');
  const selectedMemberIds = formData.getAll('member_ids').map((v) => String(v)).filter(Boolean);
  const dueDate = String(formData.get('due_date') ?? '');
  if (!title || amount <= 0) return;

  const db = createAdminClient() ?? ctx.supabase;
  let targetIds: string[] = [];
  if (memberScope === 'all') {
    const { data: members } = await db
      .from('profiles')
      .select('id')
      .eq('status', 'active')
      .in('role_type', ['member', 'executive', 'super_admin']);
    targetIds = (members ?? []).map((m) => m.id);
  } else {
    targetIds = selectedMemberIds;
  }

  if (targetIds.length > 0) {
    await db.from('invoices_and_charges').insert(
      targetIds.map((memberId) => ({
        payer_type: 'member',
        member_profile_id: memberId,
        charge_type: chargeType,
        description: title,
        amount,
        due_date: dueDate || null,
        created_by: ctx.profile.id,
      }))
    );
  }

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: `charge_${chargeType}`,
    targetTable: 'invoices_and_charges',
    newData: { title, amount, targetCount: targetIds.length },
  });

  revalidatePath('/admin/accounts');
  revalidatePath('/member/accounts');
  revalidatePath('/member');
}

export async function bulkUpdateFeeChargesAction(formData: FormData) {
  const ctx = await getActorContext();
  if (!ctx || ctx.profile.role_type !== 'super_admin') return;

  const chargeIds = formData.getAll('charge_ids').map((v) => String(v)).filter(Boolean);
  const description = String(formData.get('description') ?? '').trim();
  const amountRaw = String(formData.get('amount') ?? '').trim();
  const status = String(formData.get('status') ?? '').trim();
  if (chargeIds.length === 0) return;

  const patch: Record<string, unknown> = {};
  if (description) patch.description = description;
  if (amountRaw !== '' && Number(amountRaw) >= 0) patch.amount = Number(amountRaw);
  if (['unpaid', 'partial', 'paid', 'waived'].includes(status)) patch.status = status;
  if (Object.keys(patch).length === 0) return;

  const db = createAdminClient() ?? ctx.supabase;
  await db.from('invoices_and_charges').update(patch).in('id', chargeIds);

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: 'bulk_update_fee_charges',
    targetTable: 'invoices_and_charges',
    newData: { count: chargeIds.length, patch },
  });

  revalidatePath('/admin/accounts');
  revalidatePath('/member/accounts');
  revalidatePath('/member');
}

export async function bulkRemoveFeeChargesAction(formData: FormData) {
  const ctx = await getActorContext();
  if (!ctx || ctx.profile.role_type !== 'super_admin') return;

  const chargeIds = formData.getAll('charge_ids').map((v) => String(v)).filter(Boolean);
  if (chargeIds.length === 0) return;

  const db = createAdminClient() ?? ctx.supabase;
  await db
    .from('invoices_and_charges')
    .update({ status: 'reversed', reversal_reason: 'Removed by Super Admin' })
    .in('id', chargeIds);

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: 'bulk_remove_fee_charges',
    targetTable: 'invoices_and_charges',
    newData: { count: chargeIds.length },
  });

  revalidatePath('/admin/accounts');
  revalidatePath('/member/accounts');
  revalidatePath('/member');
}

export async function verifySchoolPaymentAction(formData: FormData) {
  const ctx = await getActorContext();
  if (!ctx) return;

  const paymentId = String(formData.get('payment_id') ?? '');
  if (!paymentId) return;

  await ctx.supabase
    .from('payments')
    .update({ status: 'recorded', receiving_officer_id: ctx.profile.id })
    .eq('id', paymentId);

  revalidatePath('/admin/accounts');
  revalidatePath('/school');
}

export async function recordPaymentAction(formData: FormData) {
  const ctx = await getActorContext();
  if (!ctx) return;

  const memberId = String(formData.get('member_profile_id') ?? '').trim();
  const amount = Number(formData.get('amount') ?? 0);
  const method = String(formData.get('method') ?? 'cash');
  const reference = String(formData.get('reference') ?? '').trim();
  const invoiceIds = formData.getAll('invoice_ids').map((v) => String(v)).filter(Boolean);

  const isNonMember = memberId === 'non_member';
  const donorName = String(formData.get('donor_name') ?? '').trim();
  const donorConsent = formData.get('donor_consent') === 'on';
  const contributionFor = String(formData.get('contribution_for') ?? '').trim();

  if (!memberId || amount <= 0 || !reference) return;
  if (isNonMember && !contributionFor) return;

  const db = createAdminClient() ?? ctx.supabase;
  const receiptNo = `${isNonMember ? 'EXT' : 'RCP'}-${Date.now().toString(36).toUpperCase()}`;

  const { data: inserted } = await db
    .from('payments')
    .insert({
      invoice_id: !isNonMember && invoiceIds.length === 1 ? invoiceIds[0] : null,
      payer_type: isNonMember ? 'external' : 'member',
      member_profile_id: isNonMember ? null : memberId,
      amount,
      method,
      reference,
      receiving_officer_id: ctx.profile.id,
      receipt_no: receiptNo,
      contribution_category: isNonMember ? 'external' : 'internal',
      contribution_mode: isNonMember ? 'voluntary' : 'due_payment',
      contribution_purpose: isNonMember ? contributionFor : null,
      description: isNonMember ? contributionFor : null,
      donor_name: isNonMember ? donorName || null : null,
      donor_consent: isNonMember ? donorConsent : false,
      payment_date: new Date().toISOString().slice(0, 10),
      status: 'recorded',
    })
    .select('id')
    .single();

  if (!isNonMember && invoiceIds.length > 0) {
    await db
      .from('invoices_and_charges')
      .update({ status: 'paid' })
      .in('id', invoiceIds);
  }

  if (inserted) {
    await writeAuditLog({
      actorUserId: ctx.user.id,
      actorProfileId: ctx.profile.id,
      action: isNonMember ? 'record_external_contribution' : 'record_payment',
      targetTable: 'payments',
      targetId: inserted.id,
      newData: {
        amount,
        method,
        reference,
        receiptNo,
        invoiceIds,
        isNonMember,
        contributionFor: isNonMember ? contributionFor : undefined,
      },
    });
  }

  revalidatePath('/admin/accounts');
  revalidatePath('/admin/contributions');
  revalidatePath('/admin');
  revalidatePath('/member/accounts');
  revalidatePath('/member');
  revalidatePath('/executive');
  revalidatePath('/executive/accounts');
}

export async function reversePaymentAction(formData: FormData) {
  const ctx = await getActorContext();
  if (!ctx) return;

  const paymentId = String(formData.get('payment_id') ?? '');
  const reason = String(formData.get('reversal_reason') ?? '').trim();
  if (!paymentId || !reason) return;

  await ctx.supabase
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
    action: 'reverse_payment',
    targetTable: 'payments',
    targetId: paymentId,
    reason,
  });

  revalidatePath('/admin/accounts');
  revalidatePath('/member/accounts');
  revalidatePath('/member');
}

export async function updatePaymentAction(formData: FormData) {
  const ctx = await getActorContext();
  if (!ctx || ctx.profile.role_type !== 'super_admin') return;

  const paymentId = String(formData.get('payment_id') ?? '');
  const amount = Number(formData.get('amount') ?? 0);
  const method = String(formData.get('method') ?? 'cash');
  const reference = String(formData.get('reference') ?? '').trim();
  if (!paymentId || amount <= 0 || !reference) return;

  const db = createAdminClient() ?? ctx.supabase;
  await db
    .from('payments')
    .update({ amount, method, reference })
    .eq('id', paymentId);

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: 'update_payment',
    targetTable: 'payments',
    targetId: paymentId,
    newData: { amount, method, reference },
  });

  revalidatePath('/admin/accounts');
  revalidatePath('/member/accounts');
  revalidatePath('/member');
}

export async function removePaymentAction(formData: FormData) {
  const ctx = await getActorContext();
  if (!ctx || ctx.profile.role_type !== 'super_admin') return;

  const paymentId = String(formData.get('payment_id') ?? '');
  if (!paymentId) return;

  const db = createAdminClient() ?? ctx.supabase;
  const { error: delErr } = await db.from('payments').delete().eq('id', paymentId);

  if (delErr) {
    await db
      .from('payments')
      .update({
        status: 'reversed',
        reversal_reason: 'Removed by Super Admin',
        reversed_by: ctx.profile.id,
        reversed_at: new Date().toISOString(),
      })
      .eq('id', paymentId);
  }

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: 'remove_payment',
    targetTable: 'payments',
    targetId: paymentId,
  });

  revalidatePath('/admin/accounts');
  revalidatePath('/member/accounts');
  revalidatePath('/member');
}

export async function recordExpenseAction(formData: FormData) {
  const ctx = await getActorContext();
  if (!ctx) return;

  const title = String(formData.get('title') ?? '').trim();
  const purpose = String(formData.get('purpose') ?? '').trim();
  const amount = Number(formData.get('amount') ?? 0);
  const receiptUrl = String(formData.get('receipt_url') ?? '').trim();

  if (!title || !purpose || amount <= 0 || !receiptUrl) return;

  await ctx.supabase.from('expenses').insert({
    title,
    purpose,
    amount,
    receipt_url: receiptUrl,
    recorded_by: ctx.profile.id,
    status: 'pending_approval',
  });

  revalidatePath('/admin/accounts');
}

export async function approveExpenseAction(formData: FormData) {
  const ctx = await getActorContext();
  if (!ctx) return;

  const expenseId = String(formData.get('expense_id') ?? '');
  const decision = String(formData.get('decision') ?? 'approved');
  if (!expenseId || !['approved', 'rejected'].includes(decision)) return;

  const { data: exp } = await ctx.supabase
    .from('expenses')
    .select('recorded_by')
    .eq('id', expenseId)
    .maybeSingle();

  if (!exp || exp.recorded_by === ctx.profile.id) return;

  await ctx.supabase
    .from('expenses')
    .update({
      status: decision,
      approved_by: ctx.profile.id,
      approved_at: new Date().toISOString(),
    })
    .eq('id', expenseId);

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: `expense_${decision}`,
    targetTable: 'expenses',
    targetId: expenseId,
  });

  revalidatePath('/admin/accounts');
}

export async function addAuditNoteAction(formData: FormData) {
  const ctx = await getActorContext();
  if (!ctx) return;

  const note = String(formData.get('note') ?? '').trim();
  const severity = String(formData.get('severity') ?? 'info');
  if (!note) return;

  await ctx.supabase.from('audit_notes').insert({
    auditor_id: ctx.profile.id,
    target_type: 'general',
    note,
    severity,
  });

  revalidatePath('/admin/accounts');
}

export async function togglePaystackAction(formData: FormData) {
  const ctx = await getActorContext();
  if (!ctx || ctx.profile.role_type !== 'super_admin') return;

  const enabled = formData.get('enabled') === 'true';
  await ctx.supabase
    .from('system_settings')
    .update({ value: { enabled }, updated_by: ctx.profile.id })
    .eq('key', 'paystack_enabled');

  revalidatePath('/admin/accounts');
  revalidatePath('/member/accounts');
}


export async function archiveReversedPaymentsAction(formData: FormData) {
  const ctx = await getActorContext();
  if (!ctx || ctx.profile.role_type !== 'super_admin') return;

  const ids = formData.getAll('payment_ids').map((v) => String(v)).filter(Boolean);
  if (ids.length === 0) return;

  const db = createAdminClient() ?? ctx.supabase;
  await db
    .from('payments')
    .update({
      is_archived_by_admin: true,
      archived_at: new Date().toISOString(),
      archived_by: ctx.profile.id,
    })
    .in('id', ids)
    .eq('status', 'reversed');

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: 'archive_reversed_payments',
    targetTable: 'payments',
    newData: { count: ids.length, ids },
  });

  revalidatePath('/admin/accounts');
  revalidatePath('/member/accounts');
  revalidatePath('/member');
  revalidatePath('/executive/accounts');
  revalidatePath('/school');
}

export async function restoreReversedPaymentAction(formData: FormData) {
  const ctx = await getActorContext();
  if (!ctx || ctx.profile.role_type !== 'super_admin') return;

  const paymentId = String(formData.get('payment_id') ?? '');
  if (!paymentId) return;

  const db = createAdminClient() ?? ctx.supabase;
  await db
    .from('payments')
    .update({
      is_archived_by_admin: false,
      archived_at: null,
      archived_by: null,
    })
    .eq('id', paymentId)
    .eq('status', 'reversed');

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: 'restore_reversed_payment',
    targetTable: 'payments',
    targetId: paymentId,
  });

  revalidatePath('/admin/accounts');
  revalidatePath('/member/accounts');
  revalidatePath('/member');
  revalidatePath('/executive/accounts');
  revalidatePath('/school');
}
