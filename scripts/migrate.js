const { initDb, closeDb, getDbMode } = require('../src/db');

async function main() {
  await initDb();
  console.log(`Database schema verified and migrated (${getDbMode()}).`);
}

main()
  .catch((err) => {
    console.error('Migration failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });
