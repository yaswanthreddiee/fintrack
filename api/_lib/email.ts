export interface EmailDeliveryResult {
  delivered: boolean;
  provider: string | null;
  message: string;
}

export interface PasswordResetEmailPayload {
  toEmail: string;
  fullName: string;
  username: string;
  resetUrl: string;
  expiresMinutes: number;
}

/**
 * Sends a password reset link using the configured email provider.
 * Never logs raw reset tokens or reset URLs, and never claims delivery
 * unless the provider API confirms acceptance.
 */
export async function sendPasswordResetEmail(
  payload: PasswordResetEmailPayload
): Promise<EmailDeliveryResult> {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail = process.env.EMAIL_FROM?.trim();

  if (resendKey && fromEmail) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [payload.toEmail],
          subject: 'FinTrack — Approved Password Reset Link',
          html: [
            `<p>Hello ${escapeHtml(payload.fullName)},</p>`,
            `<p>Your password reset request for FinTrack account <strong>${escapeHtml(payload.username)}</strong> has been approved by an administrator.</p>`,
            `<p>Use the single-use link below within ${payload.expiresMinutes} minutes to set a new password:</p>`,
            `<p><a href="${escapeHtml(payload.resetUrl)}">Reset Your FinTrack Password</a></p>`,
            `<p>If you did not request this reset, contact your FinTrack Super Admin immediately.</p>`,
          ].join(''),
        }),
      });

      if (!response.ok) {
        return {
          delivered: false,
          provider: 'Resend',
          message: `Email provider rejected delivery (HTTP ${response.status}).`,
        };
      }

      return {
        delivered: true,
        provider: 'Resend',
        message: 'Password reset link delivered to the staff member’s registered official email.',
      };
    } catch {
      return {
        delivered: false,
        provider: 'Resend',
        message: 'Email delivery failed due to a network error with the email provider.',
      };
    }
  }

  return {
    delivered: false,
    provider: null,
    message:
      'No email provider is configured (RESEND_API_KEY and EMAIL_FROM are not set). Reset token was created, but email delivery could not be sent.',
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
