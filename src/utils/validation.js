const crypto = require('node:crypto');

const QUERY_CATEGORIES = [
  'AI & Machine Learning',
  'Web Development',
  'Software Development',
  'Cybersecurity',
  'Project Collaboration',
  'Internship & Career',
  'Technical Help',
  'General Questions',
  'Other'
];

const QUERY_STATUSES = ['New', 'Read', 'Replied', 'Resolved'];

const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;

function cleanString(value) {
  if (typeof value !== 'string') return '';
  // Strip null bytes and normalize line endings
  return value.replace(/\0/g, '').replace(/\r\n/g, '\n').trim();
}

function generatePrefixedId(prefix) {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${datePart}-${randPart}`;
}

function validateQuerySubmission(body) {
  const errors = {};
  const fullName = cleanString(body?.fullName);
  const email = cleanString(body?.email).toLowerCase();
  const category = cleanString(body?.category);
  const subject = cleanString(body?.subject);
  const message = cleanString(body?.message);
  const honeypot = cleanString(body?.website || body?.company || body?.hp_field || '');

  if (honeypot.length > 0) {
    return { isSpam: true, errors: {}, data: null };
  }

  if (!fullName || fullName.length < 2 || fullName.length > 100) {
    errors.fullName = 'Please enter your full name (2 to 100 characters).';
  }

  if (!email || email.length > 180 || !EMAIL_REGEX.test(email)) {
    errors.email = 'Please enter a valid email address.';
  }

  if (!category || !QUERY_CATEGORIES.includes(category)) {
    errors.category = 'Please select a valid query category.';
  }

  if (
    !subject ||
    subject.length < 4 ||
    subject.length > 160 ||
    /[\u0000-\u001f\u007f]/.test(subject)
  ) {
    errors.subject = 'Please enter a subject (4 to 160 characters).';
  }

  if (!message || message.length < 15 || message.length > 5000) {
    errors.message = 'Please enter a detailed question or message (15 to 5,000 characters).';
  }

  if (Object.keys(errors).length > 0) {
    return { isSpam: false, errors, data: null };
  }

  return {
    isSpam: false,
    errors: {},
    data: { fullName, email, category, subject, message }
  };
}

function validateReplyInput(body) {
  const errors = {};
  const message = cleanString(body?.message);
  if (!message || message.length < 2 || message.length > 8000) {
    errors.message = 'Reply message must be between 2 and 8,000 characters.';
  }
  return {
    valid: Object.keys(errors).length === 0,
    errors,
    data: { message }
  };
}

function validatePublicQnaInput(body) {
  const errors = {};
  const publicQuestion = cleanString(body?.publicQuestion);
  const publicAnswer = cleanString(body?.publicAnswer);
  const category = cleanString(body?.category);

  let tags = [];
  if (Array.isArray(body?.tags)) {
    tags = body.tags.map((t) => cleanString(String(t))).filter(Boolean).slice(0, 8);
  } else if (typeof body?.tags === 'string') {
    tags = body.tags
      .split(',')
      .map((t) => cleanString(t))
      .filter(Boolean)
      .slice(0, 8);
  }
  tags = tags.map((t) => t.slice(0, 32));

  if (!publicQuestion || publicQuestion.length < 8 || publicQuestion.length > 500) {
    errors.publicQuestion = 'Public question title/prompt must be 8 to 500 characters.';
  }
  if (!publicAnswer || publicAnswer.length < 10 || publicAnswer.length > 10000) {
    errors.publicAnswer = 'Public answer must be 10 to 10,000 characters.';
  }
  if (!category || !QUERY_CATEGORIES.includes(category)) {
    errors.category = 'Please choose a valid category.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    data: { publicQuestion, publicAnswer, category, tags }
  };
}

module.exports = {
  QUERY_CATEGORIES,
  QUERY_STATUSES,
  cleanString,
  generatePrefixedId,
  validateQuerySubmission,
  validateReplyInput,
  validatePublicQnaInput
};
