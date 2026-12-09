# Purnashish Atroliya — Personal Portfolio

A responsive personal portfolio built with semantic HTML, CSS, vanilla JavaScript, and an Express 5 server. It showcases Purnashish's background, skills, projects, experience, achievements, and contact links.

## Features

- Home, About, Skills, Projects, Experience, Certificates, and Contact sections.
- Responsive navigation, project filters, and individual project case-study pages.
- Contact links for email, LinkedIn, and GitHub.
- Express security headers and an explicit allowlist for public files.
- A database-independent `/api/health` endpoint.

## Local Development

Requires Node.js `24.x`.

```bash
npm install
npm start
```

Open `http://localhost:3000/`. Run the test suite with:

```bash
npm test
```

## Deployment

The application can be deployed on Vercel using the existing project configuration and Node.js 24 runtime. The portfolio pages and health endpoint do not require a database, admin credentials, session secrets, or an email provider. Configure `SITE_URL` and `ALLOWED_ORIGINS` only when cross-origin browser access to `/api/health` is needed.

Static browser assets are served from `public/`; server-side source files and environment files are not included in the public static-file allowlist.

## Legacy Database Artifacts

The prior query/admin database schema, PostgreSQL/SQLite database module, and migration script are retained as legacy artifacts. The portfolio server no longer opens database connections or exposes query, reply, or admin APIs. Existing database tables and records are not modified by the application changes.

`npm run migrate` remains a manual legacy maintenance command. It is not run automatically by the server or deployment. Database connection variables are only needed when deliberately using that command; they are not required for normal portfolio operation. The existing environment files and their variables are intentionally left unchanged.

## Security

- Helmet security headers and a Content Security Policy are enabled.
- CORS origins are checked against `ALLOWED_ORIGINS` and `SITE_URL`.
- Public file serving is restricted to the portfolio pages, assets, and frontend scripts.
- No admin panel, authentication, query submission, public Q&A, or email workflow is exposed.
