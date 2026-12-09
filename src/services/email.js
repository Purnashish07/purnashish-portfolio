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

function getEmailConfigurationStatus() {
  if (config.resendApiKey) {
    return { configured: true, provider: 'resend' };
  }
  if (config.smtp.host && config.smtp.user && config.smtp.pass) {
    return { configured: true, provider: 'smtp' };
  }
  return { configured: false, provider: null };
}

async function sendViaResend({ to, subject, text, html, replyTo }) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.resendApiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: config.emailFrom,
      to: [to],
      subject,
      text,
      html,
      reply_to: replyTo || undefined
    })
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const errMsg = payload?.message || payload?.error || `Resend HTTP ${response.status}`;
    throw new Error(errMsg);
  }
  return { provider: 'resend', messageId: payload?.id || null };
}

async function sendViaSmtp({ to, subject, text, html, replyTo }) {
  const transporter = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.secure,
    auth: {
      user: config.smtp.user,
      pass: config.smtp.pass
    }
  });

  const info = await transporter.sendMail({
    from: config.emailFrom,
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
      error: 'Email service is not configured. Set RESEND_API_KEY or SMTP_* variables in .env.'
    };
  }

  try {
    const result =
      status.provider === 'resend'
        ? await sendViaResend({ to, subject, text, html, replyTo })
        : await sendViaSmtp({ to, subject, text, html, replyTo });
    return {
      deliveryStatus: 'sent',
      provider: result.provider,
      messageId: result.messageId,
      error: null
    };
  } catch (err) {
    return {
      deliveryStatus: 'failed',
      provider: status.provider,
      messageId: null,
      error: err?.message || 'Email delivery failed.'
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
  if (!status.configured || !config.notifyAdminEmail) {
    return { deliveryStatus: 'not_configured' };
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
