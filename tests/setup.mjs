// Mark test workers explicitly before any server module selects its data source.
process.env.NODE_ENV = 'test';
// Tests that let the starter tools commit must not depend on the machine's git identity (CI runners have none).
process.env.GIT_AUTHOR_NAME ??= 'Starter Test';
process.env.GIT_AUTHOR_EMAIL ??= 'starter@example.invalid';
process.env.GIT_COMMITTER_NAME ??= 'Starter Test';
process.env.GIT_COMMITTER_EMAIL ??= 'starter@example.invalid';
