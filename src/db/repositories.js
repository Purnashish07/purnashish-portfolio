const { query, queryOne, getDbMode } = require('./index');

function toBool(v) {
  return v === true || v === 1 || v === '1' || v === 'true';
}

function parseTags(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function mapQueryRow(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    queryId: row.query_id,
    fullName: row.full_name,
    email: row.email,
    category: row.category,
    subject: row.subject,
    message: row.message,
    status: row.status,
    isRead: toBool(row.is_read),
    isArchived: toBool(row.is_archived),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    replyCount: row.reply_count !== undefined ? Number(row.reply_count) : undefined,
    isPublishedQna: row.is_published_qna !== undefined ? toBool(row.is_published_qna) : undefined
  };
}

function mapReplyRow(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    replyId: row.reply_id,
    queryId: row.query_id,
    senderType: row.sender_type,
    message: row.message,
    deliveryStatus: row.delivery_status,
    deliveryProvider: row.delivery_provider || null,
    deliveryError: row.delivery_error || null,
    providerMessageId: row.provider_message_id || null,
    createdAt: row.created_at,
    sentAt: row.sent_at || null
  };
}

function mapPublicQnaRow(row, includePrivateLink = false) {
  if (!row) return null;
  const base = {
    qnaId: row.qna_id,
    publicQuestion: row.public_question,
    publicAnswer: row.public_answer,
    category: row.category,
    tags: parseTags(row.tags),
    answeredBy: 'Purnashish Atroliya',
    publishedAt: row.published_at || row.updated_at,
    updatedAt: row.updated_at
  };
  if (includePrivateLink) {
    base.id = Number(row.id);
    base.originalQueryId = row.original_query_id || null;
    base.isPublished = toBool(row.is_published);
    base.approvedBy = row.approved_by || null;
    base.createdAt = row.created_at;
  }
  return base;
}

// ---------- Admin Users & Sessions ----------

async function countAdminUsers() {
  const row = await queryOne('SELECT COUNT(*) AS count FROM admin_users');
  return Number(row?.count || 0);
}

async function findAdminByEmail(email) {
  return queryOne('SELECT * FROM admin_users WHERE LOWER(email) = LOWER($1)', [email]);
}

async function findAdminById(id) {
  return queryOne('SELECT * FROM admin_users WHERE id = $1', [id]);
}

async function upsertAdminUser({ email, passwordHash, authProviderId = null }) {
  const normalizedEmail = email.trim().toLowerCase();
  const now = new Date().toISOString();
  const existing = await findAdminByEmail(normalizedEmail);
  if (existing) {
    const row = await queryOne(
      `UPDATE admin_users
       SET password_hash = $1, auth_provider_id = COALESCE($2, auth_provider_id), updated_at = $3
       WHERE id = $4
       RETURNING id, email, auth_provider_id, created_at, updated_at`,
      [passwordHash, authProviderId, now, existing.id]
    );
    return row;
  }
  return queryOne(
    `INSERT INTO admin_users (email, password_hash, auth_provider_id, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $4)
     RETURNING id, email, auth_provider_id, created_at, updated_at`,
    [normalizedEmail, passwordHash, authProviderId, now]
  );
}

async function createSession({ tokenHash, adminId, csrfToken, ipAddress, userAgent, expiresAt }) {
  const now = new Date().toISOString();
  await query(
    `INSERT INTO admin_sessions (id, admin_id, csrf_token, ip_address, user_agent, expires_at, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [tokenHash, adminId, csrfToken, ipAddress || null, userAgent || null, expiresAt.toISOString(), now]
  );
}

async function findValidSession(tokenHash) {
  const now = new Date().toISOString();
  return queryOne(
    `SELECT s.id AS session_id, s.admin_id, s.csrf_token, s.expires_at, u.email AS admin_email
     FROM admin_sessions s
     JOIN admin_users u ON u.id = s.admin_id
     WHERE s.id = $1 AND s.expires_at > $2`,
    [tokenHash, now]
  );
}

async function deleteSession(tokenHash) {
  await query('DELETE FROM admin_sessions WHERE id = $1', [tokenHash]);
}

async function purgeExpiredSessions() {
  const now = new Date().toISOString();
  await query('DELETE FROM admin_sessions WHERE expires_at <= $1', [now]);
}

// ---------- Queries ----------

async function createQuery({ queryId, fullName, email, category, subject, message }) {
  const now = new Date().toISOString();
  const row = await queryOne(
    `INSERT INTO queries (query_id, full_name, email, category, subject, message, status, is_read, is_archived, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, 'New', $7, $8, $9, $9)
     RETURNING *`,
    [queryId, fullName, email, category, subject, message, false, false, now]
  );
  return mapQueryRow(row);
}

async function findQueryByQueryId(queryId) {
  const row = await queryOne('SELECT * FROM queries WHERE query_id = $1', [queryId]);
  return mapQueryRow(row);
}

async function getAdminStats() {
  const row = await queryOne(`
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN status = 'New' AND is_archived = ${getDbMode() === 'postgres' ? 'FALSE' : '0'} THEN 1 ELSE 0 END) AS new_count,
      SUM(CASE WHEN is_read = ${getDbMode() === 'postgres' ? 'FALSE' : '0'} AND is_archived = ${getDbMode() === 'postgres' ? 'FALSE' : '0'} THEN 1 ELSE 0 END) AS unread_count,
      SUM(CASE WHEN status = 'Replied' AND is_archived = ${getDbMode() === 'postgres' ? 'FALSE' : '0'} THEN 1 ELSE 0 END) AS replied_count,
      SUM(CASE WHEN status = 'Resolved' AND is_archived = ${getDbMode() === 'postgres' ? 'FALSE' : '0'} THEN 1 ELSE 0 END) AS resolved_count,
      SUM(CASE WHEN is_archived = ${getDbMode() === 'postgres' ? 'TRUE' : '1'} THEN 1 ELSE 0 END) AS archived_count
    FROM queries
  `);
  const qnaRow = await queryOne(
    `SELECT COUNT(*) AS published_qna FROM public_qna WHERE is_published = ${getDbMode() === 'postgres' ? 'TRUE' : '1'}`
  );
  return {
    totalQueries: Number(row?.total || 0),
    newQueries: Number(row?.new_count || 0),
    unreadQueries: Number(row?.unread_count || 0),
    repliedQueries: Number(row?.replied_count || 0),
    resolvedQueries: Number(row?.resolved_count || 0),
    archivedQueries: Number(row?.archived_count || 0),
    publishedQna: Number(qnaRow?.published_qna || 0)
  };
}

async function listAdminQueries({ search = '', category = '', status = '', archived = 'active', sort = 'newest', page = 1, limit = 20 }) {
  const conditions = [];
  const params = [];
  const isPg = getDbMode() === 'postgres';

  if (archived === 'active') {
    conditions.push(`q.is_archived = ${isPg ? 'FALSE' : '0'}`);
  } else if (archived === 'archived') {
    conditions.push(`q.is_archived = ${isPg ? 'TRUE' : '1'}`);
  }

  if (category && category !== 'all') {
    params.push(category);
    conditions.push(`q.category = $${params.length}`);
  }

  if (status && status !== 'all') {
    params.push(status);
    conditions.push(`q.status = $${params.length}`);
  }

  if (search && search.trim()) {
    const term = `%${search.trim().toLowerCase()}%`;
    params.push(term);
    const pIdx = params.length;
    conditions.push(
      `(LOWER(q.query_id) LIKE $${pIdx} OR LOWER(q.full_name) LIKE $${pIdx} OR LOWER(q.email) LIKE $${pIdx} OR LOWER(q.subject) LIKE $${pIdx} OR LOWER(q.message) LIKE $${pIdx})`
    );
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const orderDir = sort === 'oldest' ? 'ASC' : 'DESC';

  const countRow = await queryOne(
    `SELECT COUNT(*) AS total FROM queries q ${whereClause}`,
    params
  );
  const total = Number(countRow?.total || 0);

  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
  const safePage = Math.max(1, Number(page) || 1);
  const offset = (safePage - 1) * safeLimit;

  const listParams = [...params, safeLimit, offset];
  const limitIdx = params.length + 1;
  const offsetIdx = params.length + 2;

  const { rows } = await query(
    `SELECT
       q.*,
       (SELECT COUNT(*) FROM replies r WHERE r.query_id = q.query_id) AS reply_count,
       COALESCE((SELECT pq.is_published FROM public_qna pq WHERE pq.original_query_id = q.query_id LIMIT 1), ${isPg ? 'FALSE' : '0'}) AS is_published_qna
     FROM queries q
     ${whereClause}
     ORDER BY q.created_at ${orderDir}, q.id ${orderDir}
     LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
    listParams
  );

  return {
    items: rows.map(mapQueryRow),
    pagination: {
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.max(1, Math.ceil(total / safeLimit))
    }
  };
}

async function getQueryWithDetails(queryId) {
  const qRow = await queryOne('SELECT * FROM queries WHERE query_id = $1', [queryId]);
  if (!qRow) return null;

  const { rows: replyRows } = await query(
    'SELECT * FROM replies WHERE query_id = $1 ORDER BY created_at ASC, id ASC',
    [queryId]
  );

  const qnaRow = await queryOne(
    'SELECT * FROM public_qna WHERE original_query_id = $1',
    [queryId]
  );

  return {
    query: mapQueryRow(qRow),
    replies: replyRows.map(mapReplyRow),
    publicQna: mapPublicQnaRow(qnaRow, true)
  };
}

async function updateQueryState(queryId, updates) {
  const existing = await queryOne('SELECT * FROM queries WHERE query_id = $1', [queryId]);
  if (!existing) return null;

  const nextStatus = updates.status !== undefined ? updates.status : existing.status;
  const nextIsRead = updates.isRead !== undefined ? Boolean(updates.isRead) : toBool(existing.is_read);
  const nextIsArchived = updates.isArchived !== undefined ? Boolean(updates.isArchived) : toBool(existing.is_archived);
  const now = new Date().toISOString();

  const updated = await queryOne(
    `UPDATE queries
     SET status = $1, is_read = $2, is_archived = $3, updated_at = $4
     WHERE query_id = $5
     RETURNING *`,
    [nextStatus, nextIsRead, nextIsArchived, now, queryId]
  );
  return mapQueryRow(updated);
}

// ---------- Replies ----------

async function createReply({
  replyId,
  queryId,
  senderType = 'admin',
  message,
  deliveryStatus,
  deliveryProvider = null,
  deliveryError = null,
  providerMessageId = null,
  sentAt = null
}) {
  const now = new Date().toISOString();
  const row = await queryOne(
    `INSERT INTO replies (reply_id, query_id, sender_type, message, delivery_status, delivery_provider, delivery_error, provider_message_id, created_at, sent_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING *`,
    [replyId, queryId, senderType, message, deliveryStatus, deliveryProvider, deliveryError, providerMessageId, now, sentAt]
  );
  return mapReplyRow(row);
}

// ---------- Public Q&A ----------

async function upsertPublicQnaForQuery({
  qnaId,
  originalQueryId,
  publicQuestion,
  publicAnswer,
  category,
  tags,
  approvedBy
}) {
  const now = new Date().toISOString();
  const isPg = getDbMode() === 'postgres';
  const tagsParam = isPg ? JSON.stringify(tags) : JSON.stringify(tags);
  const existing = await queryOne('SELECT * FROM public_qna WHERE original_query_id = $1', [originalQueryId]);

  if (existing) {
    const publishedAt = existing.published_at || now;
    const row = await queryOne(
      `UPDATE public_qna
       SET public_question = $1,
           public_answer = $2,
           category = $3,
           tags = ${isPg ? '$4::jsonb' : '$4'},
           is_published = $5,
           approved_by = $6,
           published_at = $7,
           updated_at = $8
       WHERE original_query_id = $9
       RETURNING *`,
      [publicQuestion, publicAnswer, category, tagsParam, true, approvedBy, publishedAt, now, originalQueryId]
    );
    return mapPublicQnaRow(row, true);
  }

  const row = await queryOne(
    `INSERT INTO public_qna (qna_id, original_query_id, public_question, public_answer, category, tags, is_published, approved_by, published_at, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, ${isPg ? '$6::jsonb' : '$6'}, $7, $8, $9, $9, $9)
     RETURNING *`,
    [qnaId, originalQueryId, publicQuestion, publicAnswer, category, tagsParam, true, approvedBy, now]
  );
  return mapPublicQnaRow(row, true);
}

async function unpublishQnaByQueryId(originalQueryId) {
  const now = new Date().toISOString();
  const row = await queryOne(
    `UPDATE public_qna
     SET is_published = $1, updated_at = $2
     WHERE original_query_id = $3
     RETURNING *`,
    [false, now, originalQueryId]
  );
  return mapPublicQnaRow(row, true);
}

async function listPublishedPublicQna({ search = '', category = '' } = {}) {
  const isPg = getDbMode() === 'postgres';
  const conditions = [`is_published = ${isPg ? 'TRUE' : '1'}`];
  const params = [];

  if (category && category !== 'all') {
    params.push(category);
    conditions.push(`category = $${params.length}`);
  }

  if (search && search.trim()) {
    const term = `%${search.trim().toLowerCase()}%`;
    params.push(term);
    const pIdx = params.length;
    conditions.push(
      `(LOWER(public_question) LIKE $${pIdx} OR LOWER(public_answer) LIKE $${pIdx} OR LOWER(CAST(tags AS TEXT)) LIKE $${pIdx})`
    );
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;
  const { rows } = await query(
    `SELECT qna_id, public_question, public_answer, category, tags, published_at, updated_at
     FROM public_qna
     ${whereClause}
     ORDER BY published_at DESC, id DESC`,
    params
  );

  return rows.map((r) => mapPublicQnaRow(r, false));
}

module.exports = {
  countAdminUsers,
  findAdminByEmail,
  findAdminById,
  upsertAdminUser,
  createSession,
  findValidSession,
  deleteSession,
  purgeExpiredSessions,
  createQuery,
  findQueryByQueryId,
  getAdminStats,
  listAdminQueries,
  getQueryWithDetails,
  updateQueryState,
  createReply,
  upsertPublicQnaForQuery,
  unpublishQnaByQueryId,
  listPublishedPublicQna
};
