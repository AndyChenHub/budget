import { execSync } from 'node:child_process';

function run(cmd) {
  console.log(`\n> ${cmd}`);
  return execSync(cmd, { stdio: 'inherit' });
}

function capture(cmd) {
  return execSync(cmd, { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
}

try {
  const status = capture('git status --porcelain');
  if (status) {
    console.error('Uncommitted local changes detected. Commit or stash them before pulling updates:\n' + status);
    process.exit(1);
  }

  const beforeSha = capture('git rev-parse --short HEAD');
  run('git fetch origin main');
  const behind = Number(capture('git rev-list --count HEAD..origin/main') || '0');

  if (behind === 0) {
    console.log(`\n✅ Already up to date with GitHub origin/main (${beforeSha}).`);
    process.exit(0);
  }

  const changedFiles = capture('git diff --name-only HEAD..origin/main');
  const depsChanged = /(^|\n)package(-lock)?\.json(\n|$)/.test(changedFiles);

  run('git pull --ff-only origin main');
  const afterSha = capture('git rev-parse --short HEAD');

  if (depsChanged) {
    run('npm install --no-audit --no-fund');
  }

  run('npm run build');
  console.log(`\n✅ Updated Revolut Budget from GitHub (${beforeSha} -> ${afterSha}, ${behind} commit${behind === 1 ? '' : 's'} pulled).`);
} catch (err) {
  console.error('\n❌ GitHub update failed:', err.message || err);
  process.exit(1);
}
