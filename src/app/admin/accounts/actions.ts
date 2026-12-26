'use server';

import { revalidatePath } from 'next/cache';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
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
  const targetMemberId = String(formData.get('member_profile_id') ?? 'all');
  const dueDate = String(formData.get('due_date') ?? '');
  if (amount <= 0) return;

  const labelPrefix = chargeType === 'program_fee' ? 'Program Contribution' : 'Project Contribution';
  let description = `${labelPrefix}: All ${chargeType === 'program_fee' ? 'Programs' : 'Projects'}`;
  let primaryProgramId: string | null = null;

  if (scope !== 'all_projects') {
    if (selectedIds.length === 0) return;
    const { data: progs } = await ctx.supabase
      .from('programs')
      .select('id, title_en')
      .in('id', selectedIds);
    const titles = (progs ?? []).map((p) => p.title_en).join(', ');
    description = `${labelPrefix}: ${titles || 'Selected'}`;
    primaryProgramId = selectedIds.length === 1 ? selectedIds[0] : null;
  }

  if (targetMemberId === 'all') {
    const { data: members } = await ctx.supabase
      .from('profiles')
      .select('id')
      .eq('status', 'active')
      .in('role_type', ['member', 'executive', 'super_admin']);

    if (members && members.length > 0) {
      await ctx.supabase.from('invoices_and_charges').insert(
        members.map((m) => ({
          payer_type: 'member',
          member_profile_id: m.id,
          program_id: primaryProgramId,
          charge_type: chargeType,
          description,
          amount,
          due_date: dueDate || null,
          created_by: ctx.profile.id,
        }))
      );
    }
  } else {
    await ctx.supabase.from('invoices_and_charges').insert({
      payer_type: 'member',
      member_profile_id: targetMemberId,
      program_id: primaryProgramId,
      charge_type: chargeType,
      description,
      amount,
      due_date: dueDate || null,
      created_by: ctx.profile.id,
    });
  }

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: `charge_${chargeType}`,
    targetTable: 'invoices_and_charges',
    targetId: primaryProgramId ?? 'all',
    newData: { amount, targetMemberId, scope, selectedIds },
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
  const targetMemberId = String(formData.get('member_profile_id') ?? 'all');
  const dueDate = String(formData.get('due_date') ?? '');
  if (!title || amount <= 0) return;

  if (targetMemberId === 'all') {
    const { data: members } = await ctx.supabase
      .from('profiles')
      .select('id')
      .eq('status', 'active')
      .in('role_type', ['member', 'executive', 'super_admin']);

    if (members && members.length > 0) {
      await ctx.supabase.from('invoices_and_charges').insert(
        members.map((m) => ({
          payer_type: 'member',
          member_profile_id: m.id,
          charge_type: chargeType,
          description: title,
          amount,
          due_date: dueDate || null,
          created_by: ctx.profile.id,
        }))
      );
    }
  } else {
    await ctx.supabase.from('invoices_and_charges').insert({
      payer_type: 'member',
      member_profile_id: targetMemberId,
      charge_type: chargeType,
      description: title,
      amount,
      due_date: dueDate || null,
      created_by: ctx.profile.id,
    });
  }

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: `charge_${chargeType}`,
    targetTable: 'invoices_and_charges',
    newData: { title, amount, targetMemberId },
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

  const memberId = String(formData.get('member_profile_id') ?? '');
  const amount = Number(formData.get('amount') ?? 0);
  const method = String(formData.get('method') ?? 'cash');
  const reference = String(formData.get('reference') ?? '').trim();

  if (!memberId || amount <= 0 || !reference) return;

  const receiptNo = `RCP-${Date.now().toString(36).toUpperCase()}`;

  const { data: inserted } = await ctx.supabase
    .from('payments')
    .insert({
      payer_type: 'member',
      member_profile_id: memberId,
      amount,
      method,
      reference,
      receiving_officer_id: ctx.profile.id,
      receipt_no: receiptNo,
      status: 'recorded',
    })
    .select('id')
    .single();

  if (inserted) {
    await writeAuditLog({
      actorUserId: ctx.user.id,
      actorProfileId: ctx.profile.id,
      action: 'record_payment',
      targetTable: 'payments',
      targetId: inserted.id,
      newData: { amount, method, reference, receiptNo },
    });
  }

  revalidatePath('/admin/accounts');
  revalidatePath('/member/accounts');
  revalidatePath('/member');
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
