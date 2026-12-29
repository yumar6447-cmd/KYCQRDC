import crypto from 'crypto';

function getSecret(): string {
  return (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    'kycqrdc-agreement-secret'
  );
}

export interface AgreementConfig {
  version: string;
  title: string;
  body: string;
}

export const DEFAULT_MEMBER_AGREEMENT: AgreementConfig = {
  version: 'v1',
  title: 'MEMBER AGREEMENT: JOINING KYCQRDC',
  body: `By joining, I agree that I will:
1. Obey the committee's bye-law and lawful decisions.
2. Attend meetings on time and give a reason if I cannot attend.
3. Carry out my assigned duties and report truthfully.
4. Pay the ₦1,500 joining fee, ₦1,000 ID card fee and ₦500 monthly dues.
5. Pay applicable fines: ₦300 for missing a meeting, ₦100 for lateness, and ₦1,000 for missing the AGM, breaking rules or failing to do my duty.
6. Respect leaders and members, and keep committee matters private.
7. Avoid threats, fighting, bribery and favouritism.
I understand that breaking these rules can lead to a warning, fine, suspension or removal.
For applicants under 18, a parent or guardian must also agree.`,
};

export const DEFAULT_SCHOOL_AGREEMENT: AgreementConfig = {
  version: 'v1',
  title: 'SCHOOL AGREEMENT: REGISTERING FOR A KYCQRDC PROGRAM',
  body: `On behalf of our school, I agree that:
1. I am authorised to register this school.
2. The information we provide is true and complete.
3. Our school will pay the program fee of ₦5,000 and ₦2,000 for each registered student, by the deadline.
4. Our registration must be approved by the committee before we register students.
5. Our school and students will obey the program rules and respect the judges and organisers.
6. We have parents' or guardians' consent for students to participate, and will state whether they may be photographed or recorded.
I understand that false information or breaking the rules can lead to rejection or disqualification.`,
};

export function createAgreementToken(kind: 'member' | 'school', version: string, acceptedAt: string): string {
  const payload = `${kind}:${version}:${acceptedAt}`;
  const sig = crypto.createHmac('sha256', getSecret()).update(payload).digest('hex');
  return `${payload}:${sig}`;
}

export function verifyAgreementToken(
  token: string,
  expectedKind: 'member' | 'school'
): { valid: boolean; version?: string; acceptedAt?: string } {
  if (!token) return { valid: false };
  const parts = token.split(':');
  if (parts.length < 4) return { valid: false };
  const sig = parts.pop()!;
  const kind = parts[0];
  const version = parts[1];
  const acceptedAt = parts.slice(2).join(':');
  if (kind !== expectedKind || !version || !acceptedAt) return { valid: false };

  const expectedSig = crypto
    .createHmac('sha256', getSecret())
    .update(`${kind}:${version}:${acceptedAt}`)
    .digest('hex');

  try {
    const valid = crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig));
    return valid ? { valid: true, version, acceptedAt } : { valid: false };
  } catch {
    return { valid: false };
  }
}
