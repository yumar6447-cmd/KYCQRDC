'use server';

import { revalidatePath } from 'next/cache';
import * as XLSX from 'xlsx';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';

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
  const ageOrClass = String(formData.get('age_or_class') ?? '').trim();
  const subjectName = String(formData.get('subject_name') ?? '').trim();

  if (!programId || !studentName || !['male', 'female'].includes(gender) || !ageOrClass || !subjectName) {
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
    .select('status')
    .eq('school_id', school.id)
    .eq('program_id', programId)
    .maybeSingle();

  if (!req || req.status !== 'accepted') return;

  await supabase.from('program_students').insert({
    school_id: school.id,
    program_id: programId,
    student_name: studentName,
    gender,
    age_or_class: ageOrClass,
    subject_name: subjectName,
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
      const ageOrClass = String(r.age_or_class ?? r.class ?? r.age ?? r.Class ?? r.Age ?? '').trim();
      const subjectName = String(r.subject ?? r.subject_name ?? r.Subject ?? '').trim();
      if (!name || !ageOrClass || !subjectName) return null;
      return {
        school_id: school.id,
        program_id: programId,
        student_name: name,
        gender,
        age_or_class: ageOrClass,
        subject_name: subjectName,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  if (toInsert.length > 0) {
    await supabase.from('program_students').insert(toInsert);
  }

  revalidatePath('/school');
}
