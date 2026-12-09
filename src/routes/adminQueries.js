const express = require('express');
const repo = require('../db/repositories');
const { sendReplyToVisitor } = require('../services/email');
const {
  QUERY_STATUSES,
  QUERY_CATEGORIES,
  cleanString,
  generatePrefixedId,
  validateReplyInput,
  validatePublicQnaInput
} = require('../utils/validation');
const { noCache, requireAdminAuth, requireCsrf } = require('../middleware/auth');

const router = express.Router();
router.use(noCache);
router.use(requireAdminAuth);

router.get('/stats', async (req, res, next) => {
  try {
    const stats = await repo.getAdminStats();
    res.json({ stats });
  } catch (err) {
    next(err);
  }
});

router.get('/queries', async (req, res, next) => {
  try {
    const search = cleanString(String(req.query.q || '')).slice(0, 120);
    const category = cleanString(String(req.query.category || 'all'));
    const status = cleanString(String(req.query.status || 'all'));
    const archived = cleanString(String(req.query.archived || 'active'));
    const sort = req.query.sort === 'oldest' ? 'oldest' : 'newest';
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 15);

    if (category !== 'all' && !QUERY_CATEGORIES.includes(category)) {
      return res.status(400).json({ error: 'Invalid category filter.' });
    }
    if (status !== 'all' && !QUERY_STATUSES.includes(status)) {
      return res.status(400).json({ error: 'Invalid status filter.' });
    }

    const result = await repo.listAdminQueries({
      search,
      category,
      status,
      archived,
      sort,
      page,
      limit
    });

    return res.json(result);
  } catch (err) {
    return next(err);
  }
});

router.get('/queries/:queryId', async (req, res, next) => {
  try {
    const queryId = cleanString(req.params.queryId);
    const details = await repo.getQueryWithDetails(queryId);
    if (!details) {
      return res.status(404).json({ error: 'Query not found.' });
    }
    return res.json(details);
  } catch (err) {
    return next(err);
  }
});

router.patch('/queries/:queryId', requireCsrf, async (req, res, next) => {
  try {
    const queryId = cleanString(req.params.queryId);
    const updates = {};

    if (req.body?.status !== undefined) {
      const nextStatus = cleanString(String(req.body.status));
      if (!QUERY_STATUSES.includes(nextStatus)) {
        return res.status(400).json({ error: 'Invalid query status.' });
      }
      updates.status = nextStatus;
    }

    if (req.body?.isRead !== undefined) {
      updates.isRead = Boolean(req.body.isRead);
      // Automatically promote 'New' -> 'Read' when marked read without explicit status
      if (updates.isRead && updates.status === undefined) {
        const current = await repo.getQueryWithDetails(queryId);
        if (current && current.query.status === 'New') {
          updates.status = 'Read';
        }
      }
      // If marked unread while status was 'Read', restore to 'New'
      if (!updates.isRead && updates.status === undefined) {
        const current = await repo.getQueryWithDetails(queryId);
        if (current && current.query.status === 'Read') {
          updates.status = 'New';
        }
      }
    }

    if (req.body?.isArchived !== undefined) {
      updates.isArchived = Boolean(req.body.isArchived);
    }

    const updated = await repo.updateQueryState(queryId, updates);
    if (!updated) {
      return res.status(404).json({ error: 'Query not found.' });
    }
    return res.json({ query: updated });
  } catch (err) {
    return next(err);
  }
});

router.post('/queries/:queryId/reply', requireCsrf, async (req, res, next) => {
  try {
    const queryId = cleanString(req.params.queryId);
    const details = await repo.getQueryWithDetails(queryId);
    if (!details) {
      return res.status(404).json({ error: 'Query not found.' });
    }

    const validation = validateReplyInput(req.body);
    if (!validation.valid) {
      return res.status(400).json({
        error: validation.errors.message || 'Invalid reply message.',
        fields: validation.errors
      });
    }

    const targetQuery = details.query;
    const delivery = await sendReplyToVisitor({
      visitorName: targetQuery.fullName,
      visitorEmail: targetQuery.email,
      queryId: targetQuery.queryId,
      originalSubject: targetQuery.subject,
      replyMessage: validation.data.message
    });

    const replyId = generatePrefixedId('RPL');
    const sentAt = delivery.deliveryStatus === 'sent' ? new Date().toISOString() : null;

    const savedReply = await repo.createReply({
      replyId,
      queryId: targetQuery.queryId,
      senderType: 'admin',
      message: validation.data.message,
      deliveryStatus: delivery.deliveryStatus,
      deliveryProvider: delivery.provider,
      deliveryError: delivery.error,
      providerMessageId: delivery.messageId,
      sentAt
    });

    let updatedQuery = targetQuery;
    if (delivery.deliveryStatus === 'sent') {
      updatedQuery = await repo.updateQueryState(targetQuery.queryId, {
        status: 'Replied',
        isRead: true
      });
    } else {
      updatedQuery = await repo.updateQueryState(targetQuery.queryId, {
        isRead: true
      });
    }

    return res.status(delivery.deliveryStatus === 'sent' ? 201 : 200).json({
      reply: savedReply,
      query: updatedQuery,
      delivery
    });
  } catch (err) {
    return next(err);
  }
});

router.put('/queries/:queryId/publish', requireCsrf, async (req, res, next) => {
  try {
    const queryId = cleanString(req.params.queryId);
    const details = await repo.getQueryWithDetails(queryId);
    if (!details) {
      return res.status(404).json({ error: 'Query not found.' });
    }

    const validation = validatePublicQnaInput(req.body);
    if (!validation.valid) {
      return res.status(400).json({
        error: 'Please check the public question, answer, and category fields.',
        fields: validation.errors
      });
    }

    const qnaId = details.publicQna?.qnaId || generatePrefixedId('QNA');
    const publicQna = await repo.upsertPublicQnaForQuery({
      qnaId,
      originalQueryId: queryId,
      publicQuestion: validation.data.publicQuestion,
      publicAnswer: validation.data.publicAnswer,
      category: validation.data.category,
      tags: validation.data.tags,
      approvedBy: req.adminSession.email
    });

    return res.json({ publicQna });
  } catch (err) {
    return next(err);
  }
});

router.post('/queries/:queryId/unpublish', requireCsrf, async (req, res, next) => {
  try {
    const queryId = cleanString(req.params.queryId);
    const details = await repo.getQueryWithDetails(queryId);
    if (!details) {
      return res.status(404).json({ error: 'Query not found.' });
    }
    if (!details.publicQna) {
      return res.status(404).json({ error: 'No public Q&A entry exists for this query.' });
    }

    const publicQna = await repo.unpublishQnaByQueryId(queryId);
    return res.json({ publicQna });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
