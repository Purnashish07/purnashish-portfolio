const nodemailer = require('nodemailer');
const { config } = require('../config/env');

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHeader(value) {
  return String(value || '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getEmailConfigurationStatus() {
  const commonMissing = [];
  if (!config.emailFrom) commonMissing.push('EMAIL_FROM');

  if (config.resendApiKey) {
    const status = {
      configured: commonMissing.length === 0,
      provider: 'resend',
      missing: commonMissing
    };
    status.queryNotificationsConfigured =
      status.configured && Boolean(config.notifyAdminEmail);
    return status;
  }

  const smtpValues = {
    SMTP_HOST: config.smtp.host,
    SMTP_USER: config.smtp.user,
    SMTP_PASS: config.smtp.pass
  };
  const smtpConfigured = Object.values(smtpValues).some(Boolean);
  if (smtpConfigured) {
    const missing = [
      ...commonMissing,
      ...Object.entries(smtpValues)
        .filter(([, value]) => !value)
        .map(([name]) => name)
    ];
    const status = {
      configured: missing.length === 0,
      provider: 'smtp',
      missing
    };
    status.queryNotificationsConfigured =
      status.configured && Boolean(config.notifyAdminEmail);
    return status;
  }

  const status = {
    configured: false,
    provider: null,
    missing: [...commonMissing, 'RESEND_API_KEY or SMTP_HOST, SMTP_USER, and SMTP_PASS']
  };
  status.queryNotificationsConfigured = false;
  return status;
}

async function sendViaResend({ from, to, subject, text, html, replyTo }) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(8000),
    headers: {
      Authorization: `Bearer ${config.resendApiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject,
      text,
      html,
      reply_to: replyTo || undefined
    })
  });

  if (!response.ok) {
    const err = new Error('Resend request failed.');
    err.code = `RESEND_HTTP_${response.status}`;
    throw err;
  }

  const payload = await response.json().catch(() => ({}));
  return { provider: 'resend', messageId: payload?.id || null };
}

async function sendViaSmtp({ from, to, subject, text, html, replyTo }) {
  const transporter = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.secure,
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
    auth: {
      user: config.smtp.user,
      pass: config.smtp.pass
    }
  });

  const info = await transporter.sendMail({
    from,
    to,
    subject,
    text,
    html,
    replyTo: replyTo || undefined
  });

  return { provider: 'smtp', messageId: info?.messageId || null };
}

async function sendEmail({ to, subject, text, html, replyTo }) {
  const status = getEmailConfigurationStatus();
  if (!status.configured) {
    return {
      deliveryStatus: 'not_configured',
      provider: null,
      messageId: null,
      error: `Email service is not configured. Missing: ${status.missing.join(', ')}.`
    };
  }

  const safePayload = {
    to: sanitizeHeader(to),
    subject: sanitizeHeader(subject),
    text,
    html,
    replyTo: sanitizeHeader(replyTo),
    from: sanitizeHeader(config.emailFrom)
  };

  try {
    const result =
      status.provider === 'resend'
        ? await sendViaResend(safePayload)
        : await sendViaSmtp(safePayload);
    return {
      deliveryStatus: 'sent',
      provider: result.provider,
      messageId: result.messageId,
      error: null
    };
  } catch (err) {
    const code =
      typeof err?.code === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(err.code)
        ? err.code
        : 'EMAIL_DELIVERY_FAILED';
    console.error('[Email Delivery Failed]', { provider: status.provider, code });
    return {
      deliveryStatus: 'failed',
      provider: status.provider,
      messageId: null,
      error: 'Email delivery failed. Check the configured provider and try again.'
    };
  }
}

async function sendReplyToVisitor({ visitorName, visitorEmail, queryId, originalSubject, replyMessage }) {
  const subject = `Re: ${originalSubject} [${queryId}]`;
  const text = [
    `Hi ${visitorName},`,
    '',
    replyMessage,
    '',
    '---',
    `Reference Query ID: ${queryId}`,
    'Purnashish Atroliya',
    'AI Engineer | Full Stack Developer',
    config.siteUrl
  ].join('\n');

  const html = `
    <div style="font-family:Inter,Segoe UI,Arial,sans-serif;max-width:640px;margin:0 auto;background:#0b101c;color:#eef3ff;padding:28px;border:1px solid #1f2b47;border-radius:10px;">
      <p style="font-family:monospace;font-size:11px;letter-spacing:0.1em;color:#62d7e8;margin:0 0 12px;">QUERY RESPONSE · ${escapeHtml(queryId)}</p>
      <h2 style="margin:0 0 18px;font-size:20px;color:#ffffff;">Re: ${escapeHtml(originalSubject)}</h2>
      <p style="color:#c8d3eb;font-size:15px;line-height:1.7;">Hi ${escapeHtml(visitorName)},</p>
      <div style="background:#11192c;border-left:3px solid #6d8cff;padding:16px 18px;border-radius:6px;margin:16px 0;white-space:pre-wrap;color:#eef3ff;font-size:15px;line-height:1.75;">${escapeHtml(replyMessage)}</div>
      <hr style="border:0;border-top:1px solid #1f2b47;margin:24px 0;" />
      <p style="font-size:13px;color:#9aa6bd;margin:0;">
        <strong style="color:#ffffff;">Purnashish Atroliya</strong><br/>
        AI Engineer | Full Stack Developer<br/>
        <a href="${escapeHtml(config.siteUrl)}" style="color:#6d8cff;">${escapeHtml(config.siteUrl)}</a>
      </p>
    </div>
  `;

  return sendEmail({
    to: visitorEmail,
    subject,
    text,
    html,
    replyTo: config.adminEmail
  });
}

async function sendNewQueryAdminNotification(queryRecord) {
  const status = getEmailConfigurationStatus();
  if (!status.queryNotificationsConfigured) {
    const missing = [...status.missing];
    if (!config.notifyAdminEmail) {
      missing.push('NOTIFY_ADMIN_EMAIL or explicitly configured ADMIN_EMAIL');
    }
    return {
      deliveryStatus: 'not_configured',
      provider: status.provider,
      messageId: null,
      error: `Email notifications are not configured. Missing: ${missing.join(', ')}.`
    };
  }

  const adminUrl = `${config.siteUrl}/admin`;
  const subject = `[New Portfolio Query] ${queryRecord.subject} (${queryRecord.queryId})`;
  const text = [
    `New private query received on your portfolio.`,
    ``,
    `Query ID: ${queryRecord.queryId}`,
    `From: ${queryRecord.fullName} <${queryRecord.email}>`,
    `Category: ${queryRecord.category}`,
    `Subject: ${queryRecord.subject}`,
    ``,
    `Message:`,
    queryRecord.message,
    ``,
    `Manage & reply in Admin Dashboard: ${adminUrl}`
  ].join('\n');

  const html = `
    <div style="font-family:Inter,Segoe UI,Arial,sans-serif;max-width:640px;margin:0 auto;background:#0b101c;color:#eef3ff;padding:28px;border:1px solid #1f2b47;border-radius:10px;">
      <p style="font-family:monospace;font-size:11px;letter-spacing:0.1em;color:#62d7e8;margin:0 0 10px;">NEW PRIVATE QUERY · ${escapeHtml(queryRecord.queryId)}</p>
      <h2 style="margin:0 0 16px;font-size:20px;color:#ffffff;">${escapeHtml(queryRecord.subject)}</h2>
      <p style="margin:4px 0;color:#b8c4de;font-size:14px;"><strong>Sender:</strong> ${escapeHtml(queryRecord.fullName)} (${escapeHtml(queryRecord.email)})</p>
      <p style="margin:4px 0 16px;color:#b8c4de;font-size:14px;"><strong>Category:</strong> ${escapeHtml(queryRecord.category)}</p>
      <div style="background:#11192c;border:1px solid #223052;padding:16px;border-radius:6px;white-space:pre-wrap;color:#eef3ff;font-size:14px;line-height:1.7;">${escapeHtml(queryRecord.message)}</div>
      <p style="margin:22px 0 0;">
        <a href="${escapeHtml(adminUrl)}" style="display:inline-block;background:#557cff;color:#ffffff;padding:11px 18px;border-radius:5px;text-decoration:none;font-weight:600;font-size:13px;">Open Private Admin Dashboard</a>
      </p>
    </div>
  `;

  return sendEmail({
    to: config.notifyAdminEmail,
    subject,
    text,
    html,
    replyTo: queryRecord.email
  });
}

module.exports = {
  getEmailConfigurationStatus,
  sendReplyToVisitor,
  sendNewQueryAdminNotification
};
