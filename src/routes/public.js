const crypto = require('node:crypto');
const express = require('express');
const rateLimit = require('express-rate-limit');
const repo = require('../db/repositories');
const { getDbMode, query } = require('../db');
const { getEmailConfigurationStatus, sendNewQueryAdminNotification } = require('../services/email');
const { generatePrefixedId, validateQuerySubmission, cleanString } = require('../utils/validation');
const { config } = require('../config/env');

const router = express.Router();

const querySubmissionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: config.nodeEnv === 'production' ? 8 : 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many submissions from this IP. Please wait a few minutes before trying again.'
  }
});

function getIdempotentQueryId(rawKey) {
  if (!/^[a-f0-9]{32}$/i.test(rawKey)) {
    const err = new Error('A valid submission key is required.');
    err.status = 400;
    throw err;
  }
  const digest = crypto.createHash('sha256').update(rawKey.toLowerCase()).digest('hex');
  return `QRY-${digest.toUpperCase()}`;
}

function isUniqueConstraintError(err) {
  return (
    err?.code === '23505' ||
    err?.code === 'ERR_SQLITE_CONSTRAINT_UNIQUE' ||
    err?.errcode === 2067
  );
}

function matchesSubmission(queryRecord, submission) {
  return ['fullName', 'email', 'category', 'subject', 'message'].every(
    (field) => queryRecord[field] === submission[field]
  );
}

router.get('/health', async (req, res, next) => {
  try {
    await query('SELECT 1');
    const emailStatus = getEmailConfigurationStatus();
    res.json({
      ok: true,
      dbMode: getDbMode(),
      emailConfigured: emailStatus.configured,
      queryNotificationsConfigured: emailStatus.queryNotificationsConfigured
    });
  } catch (err) {
    err.status = 503;
    next(err);
  }
});

router.post('/queries', querySubmissionLimiter, async (req, res, next) => {
  try {
    const validation = validateQuerySubmission(req.body);

    if (validation.isSpam) {
      // Silently reject automated honeypot submissions without writing to DB
      return res.status(400).json({ error: 'Submission rejected by spam filter.' });
    }

    if (Object.keys(validation.errors).length > 0) {
      return res.status(400).json({
        error: 'Please review the highlighted fields and try again.',
        fields: validation.errors
      });
    }

    const rawIdempotencyKey = req.get('Idempotency-Key');
    const idempotencyKey = rawIdempotencyKey !== undefined;
    const queryId = idempotencyKey
      ? getIdempotentQueryId(rawIdempotencyKey)
      : generatePrefixedId('QRY');
    let created;

    try {
      created = await repo.createQuery({
        queryId,
        ...validation.data
      });
    } catch (err) {
      if (!idempotencyKey || !isUniqueConstraintError(err)) throw err;

      const existing = await repo.findQueryByQueryId(queryId);
      if (!existing) throw err;
      if (!matchesSubmission(existing, validation.data)) {
        return res.status(409).json({
          error: 'This submission key has already been used with different details.'
        });
      }

      return res.status(200).json({
        queryId: existing.queryId,
        status: 'submitted',
        message: 'Your query was already saved privately.',
        notificationStatus: 'not_resent',
        duplicate: true
      });
    }

    // Attempt admin notification email; failure to email does not undo DB persistence
    let notificationStatus;
    try {
      const notifyResult = await sendNewQueryAdminNotification(created);
      notificationStatus = notifyResult.deliveryStatus;
    } catch (err) {
      const code =
        typeof err.code === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(err.code)
          ? err.code
          : 'EMAIL_DELIVERY_FAILED';
      console.error('[Query Notification Failed]', { code });
      notificationStatus = 'failed';
    }

    return res.status(201).json({
      queryId: created.queryId,
      status: 'submitted',
      message: 'Your query has been saved privately and assigned a tracking ID.',
      notificationStatus
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/qna', async (req, res, next) => {
  try {
    const search = cleanString(String(req.query.q || '')).slice(0, 120);
    const category = cleanString(String(req.query.category || 'all')).slice(0, 60);
    const items = await repo.listPublishedPublicQna({ search, category });
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
