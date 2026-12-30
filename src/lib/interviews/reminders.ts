import { sendEmail } from '@/lib/email/resend';

export interface InterviewEmailPayload {
  applicantName: string;
  applicantEmail: string;
  isUnder18: boolean;
  guardianName?: string | null;
  guardianEmail?: string | null;
  scheduledAt: string;
  venueOrLink: string;
  isOnline: boolean;
  whatToBring?: string | null;
  contactPerson?: string | null;
  contactPhone?: string | null;
  applicantToken: string;
  subjectPrefix?: string;
  introLine?: string;
}

export async function sendInterviewEmails(payload: InterviewEmailPayload) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
  const respondUrl = `${appUrl}/apply/interview/${payload.applicantToken}`;
  const formattedDate = new Date(payload.scheduledAt).toLocaleString();
  const subject = `${payload.subjectPrefix ?? 'KYCQRDC Membership Interview Schedule'} — ${formattedDate}`;

  const html = `
    <p>Assalamu Alaikum ${payload.applicantName},</p>
    <p>${payload.introLine ?? 'Your KYCQRDC membership interview has been scheduled.'}</p>
    <ul>
      <li><strong>Date &amp; Time:</strong> ${formattedDate}</li>
      <li><strong>${payload.isOnline ? 'Online Meeting Link' : 'Venue'}:</strong> ${payload.venueOrLink}</li>
      <li><strong>What to Bring:</strong> ${payload.whatToBring || 'Valid ID and original credentials/documents'}</li>
      <li><strong>Contact Person:</strong> ${payload.contactPerson || 'KYCQRDC Secretariat'} ${payload.contactPhone ? `(${payload.contactPhone})` : ''}</li>
    </ul>
    <p>Please confirm your attendance or request a new time with a reason using this link:</p>
    <p><a href="${respondUrl}">Confirm Attendance or Request Reschedule</a></p>
  `;

  await sendEmail({
    to: payload.applicantEmail,
    subject,
    html,
  });

  if (payload.isUnder18 && payload.guardianEmail) {
    await sendEmail({
      to: payload.guardianEmail,
      subject: `Parent/Guardian Copy: ${subject}`,
      html: `<p>Assalamu Alaikum ${payload.guardianName || 'Parent / Guardian'},</p><p>As the parent/guardian of <strong>${payload.applicantName}</strong> (under 18), please find the interview details below:</p>${html}`,
    });
  }
}
