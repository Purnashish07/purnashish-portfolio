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

router.get('/health', async (req, res, next) => {
  try {
    await query('SELECT 1');
    const emailStatus = getEmailConfigurationStatus();
    res.json({
      ok: true,
      dbMode: getDbMode(),
      emailConfigured: emailStatus.configured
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

    const queryId = generatePrefixedId('QRY');
    const created = await repo.createQuery({
      queryId,
      ...validation.data
    });

    // Attempt admin notification email; failure to email does not undo DB persistence
    const notifyResult = await sendNewQueryAdminNotification(created);

    return res.status(201).json({
      queryId: created.queryId,
      status: 'submitted',
      message: 'Your query has been saved privately and assigned a tracking ID.',
      notificationStatus: notifyResult.deliveryStatus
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
