const readline = require('node:readline/promises');
const { stdin: input, stdout: output } = require('node:process');
const { config } = require('../src/config/env');
const { initDb, closeDb, getDbMode } = require('../src/db');
const repo = require('../src/db/repositories');
const { hashPassword } = require('../src/services/auth');

async function main() {
  await initDb();
  console.log(`Connected to database (${getDbMode()}).`);
  console.log(`Configured ADMIN_EMAIL: ${config.adminEmail}`);

  let password = process.env.ADMIN_SETUP_PASSWORD || '';

  if (!password) {
    const rl = readline.createInterface({ input, output });
    try {
      const enteredEmail = (await rl.question(`Admin email [${config.adminEmail}]: `)).trim().toLowerCase();
      if (enteredEmail && enteredEmail !== config.adminEmail) {
        console.error(
          `Entered email (${enteredEmail}) does not match ADMIN_EMAIL (${config.adminEmail}). Update ADMIN_EMAIL in .env first.`
        );
        process.exitCode = 1;
        return;
      }
      password = (await rl.question('Enter new admin password (min 10 chars): ')).trim();
      const confirm = (await rl.question('Confirm admin password: ')).trim();
      if (password !== confirm) {
        console.error('Passwords do not match.');
        process.exitCode = 1;
        return;
      }
    } finally {
      rl.close();
    }
  }

  if (password.length < 10) {
    console.error('Password must be at least 10 characters long.');
    process.exitCode = 1;
    return;
  }

  const passwordHash = hashPassword(password);
  const admin = await repo.upsertAdminUser({
    email: config.adminEmail,
    passwordHash,
    authProviderId: 'cli-setup'
  });

  console.log(`Admin account ready for ${admin.email} (ID: ${admin.id}).`);
}

main()
  .catch((err) => {
    console.error('Setup failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });
