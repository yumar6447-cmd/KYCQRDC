'use server';

import { revalidatePath } from 'next/cache';
import * as XLSX from 'xlsx';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { uploadToBucket } from '@/lib/supabase/storage';
import { validateStrongPassword } from '@/lib/auth/password';

export async function requestJoinProgramAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const programId = String(formData.get('program_id') ?? '');
  if (!programId) return;

  const { data: school } = await supabase
    .from('schools')
    .select('id, status')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!school || school.status !== 'approved') return;

  await supabase.from('school_program_requests').upsert(
    {
      school_id: school.id,
      program_id: programId,
      status: 'requested',
    },
    { onConflict: 'school_id,program_id' }
  );

  revalidatePath('/school');
}

export async function registerSingleStudentAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const programId = String(formData.get('program_id') ?? '');
  const studentName = String(formData.get('student_name') ?? '').trim();
  const gender = String(formData.get('gender') ?? '').trim().toLowerCase();
  const studentAge = Number(formData.get('student_age') ?? 0);
  const studentClass = String(formData.get('student_class') ?? '').trim();
  const subjectName = String(formData.get('subject_name') ?? '').trim();

  if (!programId || !studentName || !['male', 'female'].includes(gender) || !studentAge || !studentClass || !subjectName) {
    return;
  }

  const { data: school } = await supabase
    .from('schools')
    .select('id, status')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!school || school.status !== 'approved') return;

  // Server-side gate: verify school's program request is accepted
  const { data: req } = await supabase
    .from('school_program_requests')
    .select('status, max_students_override')
    .eq('school_id', school.id)
    .eq('program_id', programId)
    .maybeSingle();

  if (!req || req.status !== 'accepted') return;

  // Enforce program limits (age, class, max students)
  const { data: prog } = await supabase
    .from('programs')
    .select('max_students_per_school, min_age, max_age, allowed_classes')
    .eq('id', programId)
    .maybeSingle();

  if (prog) {
    if (prog.min_age && studentAge < prog.min_age) return;
    if (prog.max_age && studentAge > prog.max_age) return;
    if (prog.allowed_classes) {
      const allowed = prog.allowed_classes.split(',').map((c: string) => c.trim().toLowerCase()).filter(Boolean);
      if (allowed.length > 0 && !allowed.includes(studentClass.toLowerCase())) return;
    }

    const maxStudents = req.max_students_override ?? prog.max_students_per_school;
    if (maxStudents) {
      const { count } = await supabase
        .from('program_students')
        .select('*', { count: 'exact', head: true })
        .eq('school_id', school.id)
        .eq('program_id', programId);
      if ((count ?? 0) >= maxStudents) return;
    }
  }

  await supabase.from('program_students').insert({
    school_id: school.id,
    program_id: programId,
    student_name: studentName,
    gender,
    student_age: studentAge,
    student_class: studentClass,
    age_or_class: `${studentAge} yrs / ${studentClass}`,
    subject_name: subjectName,
  });

  // Add student fee to school account
  const admin = createAdminClient();
  const db = admin ?? supabase;
  const { data: studentFeeSetting } = await db
    .from('system_settings')
    .select('value')
    .eq('key', 'fee_school_student_default')
    .maybeSingle();
  const defaultStudentFee = Number((studentFeeSetting?.value as { amount?: number } | undefined)?.amount ?? 2000);
  await db.from('invoices_and_charges').insert({
    payer_type: 'school',
    school_id: school.id,
    program_id: programId,
    charge_type: 'program_fee',
    description: `Student Registration Fee: ${studentName}`,
    amount: defaultStudentFee,
  });

  revalidatePath('/school');
}

export async function importStudentsExcelAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const programId = String(formData.get('program_id') ?? '');
  const file = formData.get('excel_file') as File | null;
  if (!programId || !file || file.size === 0) return;

  const { data: school } = await supabase
    .from('schools')
    .select('id, status')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!school || school.status !== 'approved') return;

  const { data: req } = await supabase
    .from('school_program_requests')
    .select('status')
    .eq('school_id', school.id)
    .eq('program_id', programId)
    .maybeSingle();

  if (!req || req.status !== 'accepted') return;

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);

  const toInsert = rows
    .map((r) => {
      const name = String(r.name ?? r.student_name ?? r.Name ?? '').trim();
      const genderRaw = String(r.gender ?? r.Gender ?? '').trim().toLowerCase();
      const gender = genderRaw === 'female' || genderRaw === 'f' ? 'female' : 'male';
      const ageVal = Number(r.age ?? r.student_age ?? r.Age ?? 0);
      const classVal = String(r.class ?? r.student_class ?? r.Class ?? '').trim();
      const ageOrClass = String(r.age_or_class ?? (ageVal && classVal ? `${ageVal} yrs / ${classVal}` : classVal || ageVal)).trim();
      const subjectName = String(r.subject ?? r.subject_name ?? r.Subject ?? '').trim();
      if (!name || !ageOrClass || !subjectName) return null;
      return {
        school_id: school.id,
        program_id: programId,
        student_name: name,
        gender,
        student_age: ageVal > 0 ? ageVal : null,
        student_class: classVal || null,
        age_or_class: ageOrClass,
        subject_name: subjectName,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  if (toInsert.length > 0) {
    await supabase.from('program_students').insert(toInsert);

    const admin = createAdminClient();
    const db = admin ?? supabase;
    const { data: studentFeeSetting } = await db
      .from('system_settings')
      .select('value')
      .eq('key', 'fee_school_student_default')
      .maybeSingle();
    const defaultStudentFee = Number((studentFeeSetting?.value as { amount?: number } | undefined)?.amount ?? 2000);
    await db.from('invoices_and_charges').insert({
      payer_type: 'school',
      school_id: school.id,
      program_id: programId,
      charge_type: 'program_fee',
      description: `Bulk Student Registration (${toInsert.length} students)`,
      amount: toInsert.length * defaultStudentFee,
    });
  }

  revalidatePath('/school');
}

export async function uploadSchoolReceiptAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data: school } = await supabase
    .from('schools')
    .select('id, status')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!school || school.status !== 'approved') return;

  const programId = String(formData.get('program_id') ?? '').trim();
  const amount = Number(formData.get('amount') ?? 0);
  const method = String(formData.get('method') ?? 'bank_transfer');
  const reference = String(formData.get('reference') ?? '').trim();
  const receiptFile = formData.get('receipt_file') as File | null;

  if (!amount || amount <= 0 || !reference) return;

  let receiptUrl: string | null = null;
  if (receiptFile && receiptFile.size > 0 && receiptFile.size <= 5 * 1024 * 1024) {
    const ext = receiptFile.name.split('.').pop() ?? 'jpg';
    const path = `school-receipts/${school.id}-${Date.now()}.${ext}`;
    const { publicUrl } = await uploadToBucket({
      bucket: 'receipts',
      path,
      file: receiptFile,
      fallbackClient: supabase,
    });
    receiptUrl = publicUrl ?? null;
  }

  const receiptNo = `SCH-${Date.now().toString(36).toUpperCase()}`;

  await supabase.from('payments').insert({
    payer_type: 'school',
    school_id: school.id,
    program_id: programId || null,
    amount,
    method: method === 'cash' ? 'cash' : 'bank_transfer',
    reference,
    receipt_no: receiptNo,
    receipt_url: receiptUrl,
    status: 'pending_verification',
  });

  revalidatePath('/school');
  revalidatePath('/admin/accounts');
}

export async function updateSchoolProfileAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const name = String(formData.get('name') ?? '').trim();
  const address = String(formData.get('address') ?? '').trim();
  const headName = String(formData.get('head_name') ?? '').trim();
  const contactPerson = String(formData.get('contact_person') ?? '').trim();
  const phone = String(formData.get('phone') ?? '').trim();
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  const newPassword = String(formData.get('new_password') ?? '');
  const confirmPassword = String(formData.get('confirm_password') ?? '');

  if (!name || !address || !headName || !contactPerson || !phone || !email) return;

  if (newPassword) {
    if (newPassword !== confirmPassword) return;
    const pwErr = validateStrongPassword(newPassword);
    if (pwErr) return;
  }

  const admin = createAdminClient();
  if (email !== user.email?.toLowerCase() || newPassword) {
    if (admin) {
      await admin.auth.admin.updateUserById(user.id, {
        ...(email !== user.email?.toLowerCase() ? { email, email_confirm: true } : {}),
        ...(newPassword ? { password: newPassword } : {}),
      });
    } else {
      await supabase.auth.updateUser({
        ...(email !== user.email?.toLowerCase() ? { email } : {}),
        ...(newPassword ? { password: newPassword } : {}),
      });
    }
  }

  await supabase
    .from('schools')
    .update({
      name,
      address,
      head_name: headName,
      contact_person: contactPerson,
      phone,
      email,
    })
    .eq('user_id', user.id);

  await supabase
    .from('profiles')
    .update({ full_name: name, email, phone, address })
    .eq('user_id', user.id);

  revalidatePath('/school');
}

export async function updateStudentAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data: school } = await supabase
    .from('schools')
    .select('id, status')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!school || school.status !== 'approved') return;

  const studentId = String(formData.get('student_id') ?? '');
  const studentName = String(formData.get('student_name') ?? '').trim();
  const gender = String(formData.get('gender') ?? 'male').toLowerCase();
  const studentAge = Number(formData.get('student_age') ?? 0);
  const studentClass = String(formData.get('student_class') ?? '').trim();
  const subjectName = String(formData.get('subject_name') ?? '').trim();

  if (!studentId || !studentName || !studentClass || !subjectName) return;

  await supabase
    .from('program_students')
    .update({
      student_name: studentName,
      gender: gender === 'female' ? 'female' : 'male',
      student_age: studentAge > 0 ? studentAge : null,
      student_class: studentClass,
      age_or_class: `${studentAge > 0 ? `${studentAge} yrs / ` : ''}${studentClass}`,
      subject_name: subjectName,
    })
    .eq('id', studentId)
    .eq('school_id', school.id);

  revalidatePath('/school');
}

export async function deleteStudentAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data: school } = await supabase
    .from('schools')
    .select('id, status')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!school || school.status !== 'approved') return;

  const studentId = String(formData.get('student_id') ?? '');
  if (!studentId) return;

  await supabase
    .from('program_students')
    .delete()
    .eq('id', studentId)
    .eq('school_id', school.id);

  revalidatePath('/school');
}
