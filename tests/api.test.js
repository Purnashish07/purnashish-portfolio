const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.NODE_ENV = 'test';
process.env.ALLOWED_ORIGINS = 'https://allowed.example.com';
process.env.SITE_URL = 'https://portfolio.example.com';

const { createApp } = require('../src/app');

let server;
let baseUrl;

async function request(routePath, options = {}) {
  const response = await fetch(`${baseUrl}${routePath}`, options);
  return {
    status: response.status,
    headers: response.headers,
    text: await response.text()
  };
}

test.before(async () => {
  server = http.createServer(createApp());
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

test('Portfolio pages, assets, and contact links are available', async () => {
  const home = await request('/');
  assert.equal(home.status, 200);
  assert.match(home.text, /Purnashish Atroliya/);
  assert.match(home.text, /id="about"/);
  assert.match(home.text, /id="work"/);
  assert.match(home.text, /id="skills"/);
  assert.match(home.text, /id="journey"/);
  assert.match(home.text, /id="recognition"/);
  const ids = new Set([...home.text.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
  const missingAnchors = [...home.text.matchAll(/\bhref="#([^"]+)"/g)]
    .map((match) => match[1])
    .filter((id) => !ids.has(id));
  assert.deepEqual(missingAnchors, []);

  const contact = home.text.match(/<section class="contact-band" id="contact">([\s\S]*?)<\/section>/i);
  assert.ok(contact);
  assert.match(contact[1], /mailto:purnashatroliya0116@gmail\.com/);
  assert.match(contact[1], /linkedin\.com\/in\/purnashish-atroliya-33781936b/);
  assert.match(contact[1], /github\.com\/Purnashish07/);
  assert.doesNotMatch(contact[1], /<form|query|resume|whatsapp/i);

  const projectPage = await request('/project.html?id=sathi');
  assert.equal(projectPage.status, 200);
  assert.doesNotMatch(projectPage.text, /#(?:query|qna)|\/admin/i);

  const friendlyProjectPage = await request('/projects/sathi');
  assert.equal(friendlyProjectPage.status, 200);

  const projectsScript = await request('/projects.js');
  assert.equal(projectsScript.status, 200);
  assert.match(projectsScript.text, /AquaPredict AI/);
  assert.match(projectsScript.text, /https:\/\/aqua-predict-ai-qlyv-alpha\.vercel\.app\//);
  assert.doesNotMatch(projectsScript.text, /ProjectPilot|projectpilot/i);

  const scrollScript = await request('/scroll.js');
  assert.equal(scrollScript.status, 200);
  assert.match(scrollScript.text, /history\.scrollRestoration\s*=\s*['"]manual['"]/);
  assert.match(scrollScript.text, /window\.scrollTo/);

  const script = await request('/script.js');
  assert.equal(script.status, 200);
  assert.match(script.text, /renderProjects/);
  assert.doesNotMatch(script.text, /\/api\/(?:queries|qna|admin)/i);

  const styles = await request('/styles.css');
  assert.equal(styles.status, 200);
  assert.match(styles.headers.get('content-type'), /text\/css/);

  const avatar = await request('/assets/avatar-3d.webp');
  assert.equal(avatar.status, 200);
  assert.match(avatar.headers.get('content-type'), /image\/webp/);
});

test('Query and Admin pages and APIs are no longer available', async () => {
  const home = await request('/');
  assert.doesNotMatch(home.text, /id="(?:query|qna)"|queryForm|qnaList|Private Admin Dashboard/i);

  for (const routePath of ['/admin', '/admin.html', '/admin.js', '/admin.css']) {
    const response = await request(routePath);
    assert.equal(response.status, 404, `${routePath} should not be served`);
    assert.doesNotMatch(response.text, /Private Admin Dashboard/i);
  }

  for (const routePath of ['/api/queries', '/api/qna', '/api/admin/login', '/api/admin/queries']) {
    const response = await request(routePath, { method: 'GET' });
    assert.equal(response.status, 404, `${routePath} should not be registered`);
  }

  const health = await request('/api/health');
  assert.equal(health.status, 200);
  assert.deepEqual(JSON.parse(health.text), { ok: true });

  for (const privatePath of ['/server.js', '/.env.example', '/src/app.js']) {
    assert.equal((await request(privatePath)).status, 404);
  }
});

test('Health endpoint preserves configured CORS origin checks without credentials', async () => {
  const allowed = await request('/api/health', {
    headers: { Origin: 'https://allowed.example.com' }
  });
  assert.equal(allowed.status, 200);
  assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://allowed.example.com');
  assert.equal(allowed.headers.get('access-control-allow-credentials'), null);

  const blocked = await request('/api/health', {
    headers: { Origin: 'https://untrusted.example.com' }
  });
  assert.equal(blocked.status, 403);
  assert.equal(JSON.parse(blocked.text).error, 'Cross-origin request blocked.');
});
