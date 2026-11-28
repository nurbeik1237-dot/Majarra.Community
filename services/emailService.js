/* ==========================================================================
   MAJARRA COMMUNITY CENTER - EMAIL SERVICE (Nodemailer / SMTP)
   - Official System Sender: nur.beik1237@gmail.com ("مركز مجرّة المجتمعي")
   - Supports SMTP_USER / SMTP_PASS & EMAIL_USER / EMAIL_PASS
   - Strict Password Recovery & General Notification Delivery
   ========================================================================== */

const nodemailer = require('nodemailer');
const { getSettingGroupSync } = require('./settingsService');
const { decryptSecret, isEncrypted } = require('./encryptionService');

function getSmtpCredentials() {
  const notifCfg = getSettingGroupSync('notifications_config') || {};
  const siteCfg = getSettingGroupSync('site_config') || {};
  const contactCfg = getSettingGroupSync('contact_config') || {};

  const user = (process.env.SMTP_USER || process.env.EMAIL_USER || notifCfg.smtpUser || contactCfg.adminEmail || 'nur.beik1237@gmail.com').trim();
  let pass = (process.env.SMTP_PASS || process.env.EMAIL_PASS || notifCfg.smtpPass || '').trim();
  if (isEncrypted(pass)) {
    pass = decryptSecret(pass);
  }
  const host = (process.env.SMTP_HOST || notifCfg.smtpHost || '').trim();
  const port = Number(process.env.SMTP_PORT || notifCfg.smtpPort) || 465;
  const secure = (process.env.SMTP_SECURE !== 'false') && (notifCfg.smtpSecure !== false);
  const siteName = siteCfg.siteName || 'مركز مجرّة المجتمعي';
  const from = `"${siteName}" <${user}>`;

  return { user, pass, host, port, secure, from, siteName, isConfigured: Boolean(user && pass) };
}

function createTransporter() {
  const creds = getSmtpCredentials();
  if (!creds.isConfigured) return null;

  if (creds.host) {
    return nodemailer.createTransport({
      host: creds.host,
      port: creds.port,
      secure: creds.secure,
      auth: {
        user: creds.user,
        pass: creds.pass
      }
    });
  }

  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: creds.user,
      pass: creds.pass
    }
  });
}

/**
 * General notification email sender (for bookings, reminders, feedbacks).
 * Gracefully ignores if SMTP credentials are not yet configured.
 */
async function sendNotificationEmail(to, subject, htmlContent) {
  if (!to) return;
  const creds = getSmtpCredentials();
  if (!creds.isConfigured) {
    console.log(`ℹ️ [Email Service] SMTP not configured. Notification to ${to} skipped.`);
    return;
  }

  try {
    const transporter = createTransporter();
    if (!transporter) return;

    await transporter.sendMail({
      from: creds.from,
      to,
      subject,
      html: htmlContent
    });
    console.log(`✉️ [Email Service] Notification sent successfully to: ${to}`);
  } catch (error) {
    console.warn(`⚠️ [Email Service] Notification failed: ${error.message}`);
  }
}

/**
 * Strict Password Recovery Email Delivery
 * Returns an explicit status object so the auth controller can verify real delivery.
 */
async function sendPasswordResetEmail(toEmail, recipientName, resetLink) {
  const creds = getSmtpCredentials();

  if (!creds.isConfigured) {
    return {
      success: false,
      error: 'SMTP_CONFIG_MISSING',
      message: 'إعدادات كلمة مرور خادم البريد (SMTP_PASS / EMAIL_PASS) غير متوفرة في بيئة الخادم.'
    };
  }

  const cleanName = recipientName ? String(recipientName).trim() : 'عضو فريق مجرّة';
  const cleanEmail = String(toEmail).trim();

  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>استعادة كلمة المرور | ${creds.siteName}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #060911; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; color: #F8FAFC; direction: rtl; text-align: right;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #060911; padding: 32px 12px;">
    <tr>
      <td align="center">
        <!-- Main Card Container -->
        <table role="presentation" width="100%" style="max-width: 580px; background: #0B0F19; border: 1px solid rgba(212, 175, 55, 0.35); border-radius: 20px; overflow: hidden; box-shadow: 0 16px 40px rgba(0, 0, 0, 0.6);" cellspacing="0" cellpadding="0" border="0">
          
          <!-- Header Banner -->
          <tr>
            <td style="background: linear-gradient(135deg, #74214D 0%, #4A1331 100%); padding: 32px 28px; text-align: center; border-bottom: 2px solid #D4AF37;">
              <div style="font-size: 32px; margin-bottom: 8px;">🌌</div>
              <h1 style="margin: 0; color: #FFFFFF; font-size: 22px; font-weight: 800; letter-spacing: -0.5px;">${creds.siteName}</h1>
              <p style="margin: 6px 0 0; color: #E8C677; font-size: 13px; font-weight: 600;">منصة إدارة الحجوزات وفعاليات المجتمع</p>
            </td>
          </tr>

          <!-- Body Content -->
          <tr>
            <td style="padding: 32px 28px; background: #0B0F19;">
              <h2 style="margin: 0 0 16px; color: #F8FAFC; font-size: 18px; font-weight: 700;">
                طلب استعادة كلمة المرور
              </h2>
              
              <p style="margin: 0 0 14px; color: #94A3B8; font-size: 14px; line-height: 1.7;">
                مرحباً <strong style="color: #F8FAFC;">${cleanName}</strong>،
              </p>
              
              <p style="margin: 0 0 20px; color: #CBD5E1; font-size: 14px; line-height: 1.7;">
                تلقينا طلباً لتعيين كلمة مرور جديدة لحسابك المرتبط بالبريد الإلكتروني:
                <br>
                <span style="display: inline-block; margin-top: 6px; padding: 4px 12px; background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 8px; font-family: monospace; color: #D4AF37; font-size: 13.5px; direction: ltr;">${cleanEmail}</span>
              </p>

              <!-- CTA Button Box -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin: 28px 0 24px;">
                <tr>
                  <td align="center">
                    <a href="${resetLink}" target="_blank" style="display: inline-block; background: linear-gradient(135deg, #74214D, #822442); color: #FFFFFF; text-decoration: none; padding: 14px 34px; border-radius: 12px; font-weight: 800; font-size: 15px; border: 1px solid #D4AF37; box-shadow: 0 4px 16px rgba(116, 33, 77, 0.45); letter-spacing: 0.2px;">
                      🔑 تعيين كلمة المرور الجديدة
                    </a>
                  </td>
                </tr>
              </table>

              <!-- Expiry Alert Pill -->
              <div style="background: rgba(212, 175, 55, 0.08); border: 1px solid rgba(212, 175, 55, 0.25); border-radius: 12px; padding: 12px 16px; margin-bottom: 24px; text-align: right;">
                <p style="margin: 0; color: #E8C677; font-size: 12.5px; font-weight: 700; line-height: 1.6;">
                  ⏳ <strong>تنبيه أمني:</strong> هذا الرابط صالح للاستخدام <strong>لمرة واحدة فقط</strong>، وتنتهي صلاحيته تلقائياً بعد <strong>15 دقيقة</strong> من وقت صدوره.
                </p>
              </div>

              <!-- Direct Link Fallback -->
              <div style="background: #121726; border: 1px solid rgba(255, 255, 255, 0.06); border-radius: 12px; padding: 14px 16px; margin-bottom: 24px;">
                <p style="margin: 0 0 6px; color: #94A3B8; font-size: 12px;">إذا لم يعمل الزر أعلاه، يمكنك نسخ الرابط المباشر ولصقه في المتصفح:</p>
                <a href="${resetLink}" style="color: #D4AF37; font-size: 12px; word-break: break-all; text-decoration: underline; direction: ltr; display: block; text-align: left;">${resetLink}</a>
              </div>

              <!-- Security Notice -->
              <p style="margin: 0; color: #64748B; font-size: 12px; line-height: 1.6;">
                🛡️ إذا لم تكن أنت من قام بهذا الطلب، يمكنك تجاهل هذه الرسالة بأمان وستظل كلمة مرورك الحالية دون أي تغيير.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background: #080B12; padding: 20px 28px; text-align: center; border-top: 1px solid rgba(255, 255, 255, 0.06);">
              <p style="margin: 0; color: #64748B; font-size: 11.5px; line-height: 1.6;">
                ${creds.siteName} © ${new Date().getFullYear()} — نظام الحجوزات والإدارة
                <br>
                البريد الرسمي: <a href="mailto:${creds.user}" style="color: #94A3B8; text-decoration: none;">${creds.user}</a>
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  try {
    const transporter = createTransporter();
    if (!transporter) {
      return {
        success: false,
        error: 'TRANSPORTER_CREATION_FAILED',
        message: 'تعذر إنشاء عميل الإرسال البريدي'
      };
    }

    const info = await transporter.sendMail({
      from: creds.from,
      to: cleanEmail,
      subject: `🔐 رابط استعادة كلمة المرور | ${creds.siteName}`,
      html
    });

    console.log(`✅ [Password Recovery] Reset email successfully delivered to ${cleanEmail}. Message ID: ${info.messageId}`);
    return {
      success: true,
      messageId: info.messageId
    };
  } catch (error) {
    console.error(`❌ [Password Recovery] Error delivering reset email to ${cleanEmail}:`, error.message);
    return {
      success: false,
      error: 'SMTP_SEND_FAILED',
      message: error.message
    };
  }
}

module.exports = {
  sendNotificationEmail,
  sendPasswordResetEmail,
  getSmtpCredentials
};
