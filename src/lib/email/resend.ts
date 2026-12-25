interface SendEmailParams {
  to: string;
  subject: string;
  html: string;
}

export async function sendEmail({ to, subject, html }: SendEmailParams): Promise<{
  sent: boolean;
  error?: string;
}> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    // Gracefully skip when Resend is not configured in local dev
    return { sent: false, error: 'RESEND_API_KEY not configured' };
  }

  const from = process.env.RESEND_FROM_EMAIL ?? 'KYCQRDC <noreply@kycqrdc.org>';

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to, subject, html }),
    });

    if (!res.ok) {
      const text = await res.text();
      return { sent: false, error: text };
    }

    return { sent: true };
  } catch (err) {
    return { sent: false, error: err instanceof Error ? err.message : 'Email send failed' };
  }
}

export function buildApplicationReceivedEmail(fullName: string) {
  return {
    subject: 'KYCQRDC Membership Application Received (Pending Review)',
    html: `
      <div style="font-family:sans-serif;max-width:560px;margin:0 auto;color:#0f172a;">
        <h2 style="color:#0A6B34;">Assalamu Alaikum, ${escapeHtml(fullName)}</h2>
        <p>Thank you for applying to join <strong>Kadaure Youth Committee for Qur'anic Recitation and Development Concept (KYCQRDC)</strong>.</p>
        <p>Your application has been <strong>received and is currently pending review</strong> by the committee administration. We will notify you by email once a decision is made.</p>
        <p style="font-size:12px;color:#64748b;">Sarki Magaji Road, Kadaure New Millennium City, Kaduna</p>
      </div>
    `,
  };
}

export function buildApplicationAcceptedEmail(params: {
  fullName: string;
  membershipNo: string;
  setupLink: string;
  joiningFee: number;
  idCardFee: number;
}) {
  return {
    subject: 'KYCQRDC Membership Application Accepted!',
    html: `
      <div style="font-family:sans-serif;max-width:560px;margin:0 auto;color:#0f172a;">
        <h2 style="color:#0A6B34;">Congratulations, ${escapeHtml(params.fullName)}!</h2>
        <p>Your application to join <strong>KYCQRDC</strong> has been <strong>accepted</strong>.</p>
        <p><strong>Membership Number:</strong> ${escapeHtml(params.membershipNo)}</p>
        <p>Please set your account password using the secure link below:</p>
        <p><a href="${params.setupLink}" style="display:inline-block;background:#0A6B34;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold;">Set Your Password</a></p>
        <h3 style="margin-top:20px;">Applicable Fees</h3>
        <ul>
          <li>Member Joining Fee: ₦${params.joiningFee.toLocaleString()}</li>
          <li>Member ID Card Fee: ₦${params.idCardFee.toLocaleString()}</li>
        </ul>
        <p style="font-size:12px;color:#64748b;">Sarki Magaji Road, Kadaure New Millennium City, Kaduna</p>
      </div>
    `,
  };
}

export function buildApplicationRejectedEmail(fullName: string, reason?: string | null) {
  return {
    subject: 'Update on Your KYCQRDC Membership Application',
    html: `
      <div style="font-family:sans-serif;max-width:560px;margin:0 auto;color:#0f172a;">
        <h2 style="color:#0F2942;">Assalamu Alaikum, ${escapeHtml(fullName)}</h2>
        <p>Thank you for your interest in joining <strong>KYCQRDC</strong>.</p>
        <p>After careful review, we regret to inform you that your membership application was not approved at this time.</p>
        ${reason ? `<p><strong>Reason:</strong> ${escapeHtml(reason)}</p>` : ''}
        <p>We appreciate your goodwill and encourage you to stay connected with our public programs and community events.</p>
        <p style="font-size:12px;color:#64748b;">Sarki Magaji Road, Kadaure New Millennium City, Kaduna</p>
      </div>
    `,
  };
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
