import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);

const FROM = "WAILTH <onboarding@resend.dev>";
const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export async function sendPasswordResetEmail(email: string, token: string) {
  const resetUrl = `${APP_URL}/reset-password?token=${token}`;

  await resend.emails.send({
    from: FROM,
    to: email,
    subject: "Reset your WAILTH password",
    html: `
      <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; padding: 32px 24px; color: #0A0A0A;">
        <h1 style="font-size: 24px; font-weight: 700; margin: 0 0 8px;">Reset your password</h1>
        <p style="color: #666; margin: 0 0 24px;">Click the button below to set a new password. This link expires in 1 hour.</p>
        <a href="${resetUrl}"
           style="display: inline-block; background: #FE4800; color: #fff; text-decoration: none;
                  padding: 12px 24px; border-radius: 10px; font-weight: 600; font-size: 14px;">
          Reset password
        </a>
        <p style="margin: 24px 0 0; color: #999; font-size: 13px;">
          If you didn't request this, you can safely ignore this email.
        </p>
        <hr style="border: none; border-top: 1px solid #eee; margin: 24px 0;" />
        <p style="color: #bbb; font-size: 12px; margin: 0;">WAILTH · AI-powered wealth management</p>
      </div>
    `,
  });
}
