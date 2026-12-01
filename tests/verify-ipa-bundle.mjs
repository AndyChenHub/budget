import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright-core';

const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
];

const executablePath = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!executablePath) throw new Error('No Chrome/Edge executable found');

const TARGET_DIR = path.resolve(process.argv[2] || 'dist');
if (!fs.existsSync(path.join(TARGET_DIR, 'index.html'))) {
  throw new Error(`index.html not found in ${TARGET_DIR}`);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.png': 'image/png',
};

function assert(cond, msg) {
  if (!cond) throw new Error(`STANDALONE IPA ASSERTION FAILED: ${msg}`);
}

// Serve static files ONLY (ZERO Express /api server — simulates standalone iPhone IPA!)
function startStaticServer(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const cleanPath = decodeURIComponent((req.url || '/').split('?')[0]);
      if (cleanPath.startsWith('/api/')) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('No local API in standalone IPA mode');
        return;
      }
      const rel = cleanPath === '/' ? 'index.html' : cleanPath.replace(/^\/+/, '');
      const fullPath = path.join(rootDir, rel);
      if (!fullPath.startsWith(rootDir) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(fullPath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(fullPath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, url: `http://127.0.0.1:${port}` });
    });
  });
}

async function run() {
  // 1. Static check: index.html must use relative ./ asset paths and every referenced asset must exist
  const html = fs.readFileSync(path.join(TARGET_DIR, 'index.html'), 'utf8');
  const refs = [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map((m) => m[1]);
  assert(refs.length >= 2, `Expected relative ./ asset links in index.html, found: ${JSON.stringify(refs)}`);
  for (const ref of refs) {
    const p = path.join(TARGET_DIR, ref.slice(2));
    assert(fs.existsSync(p), `Missing bundled asset: ${ref}`);
  }
  console.log(`✓ 1. Verified ${TARGET_DIR}/index.html relative ./ assets (${refs.join(', ')})`);

  const { server, url } = await startStaticServer(TARGET_DIR);
  const browser = await chromium.launch({ executablePath, headless: true });
  const consoleErrors = [];
  const pageErrors = [];
  const assetErrors = [];

  try {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const page = await ctx.newPage();

    // Simulate authentic iOS WKWebView Capacitor bridge BEFORE page scripts load!
    await page.addInitScript(() => {
      window.webkit = {
        messageHandlers: {
          bridge: {
            postMessage: () => {},
          },
        },
      };
    });

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('response', (res) => {
      if (res.status() >= 400 && !res.url().includes('/api/')) {
        assetErrors.push(`${res.status()} ${res.url()}`);
      }
    });

    // 2. First launch Setup Screen on standalone iPhone (ZERO backend!)
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForSelector("text=Who's sharing this budget?");
    await page.getByRole('button', { name: 'AUD (A$)', exact: true }).click();
    await page.getByRole('button', { name: /Continue/ }).click();

    await page.waitForSelector('text=Set your monthly budget');
    await page.getByRole('button', { name: /Continue/ }).click();

    await page.waitForSelector('text=Your spending groups');
    await page.getByRole('button', { name: /Continue/ }).click();

    await page.waitForSelector('text=Connect Sheet & Partner');
    // Verify Step 4 generates native revolutbudget://pair deep link (NOT broken capacitor://localhost!)
    await page.waitForSelector('text=revolutbudget://pair');
    const qrSrc = await page.locator('img[alt="Setup partner QR code"]').getAttribute('src');
    assert(qrSrc && qrSrc.startsWith('data:image/png;base64,'), 'Setup QR must render in standalone iOS');
    await page.getByRole('button', { name: /Start Budgeting/ }).click();

    await page.waitForSelector('text=Spent ·');
    await page.waitForSelector('text=Sam owes Alex A$964.10');
    console.log('✓ 2. Standalone iOS Setup Screen (Steps 1→4, AUD, revolutbudget://pair QR) verified');

    // 3. Add a Beem custom '$' expense in standalone iOS mode & verify persistence across reload!
    await page.getByRole('button', { name: 'Add expenditure', exact: true }).click();
    await page.waitForSelector('text=Split how you like');
    await page.getByRole('button', { name: 'A$100', exact: true }).click();
    await page.getByRole('tab', { name: 'A$', exact: true }).click();
    await page.getByLabel('Alex dollar amount').fill('20');
    const samVal = await page.getByLabel('Sam dollar amount').inputValue();
    assert(samVal === '80.00', `Expected Sam auto-balance 80.00, got ${samVal}`);
    await page.fill('input[placeholder*="Description"]', 'Offline iPhone Dinner');
    await page.getByRole('button', { name: /Add expenditure · A\$100/ }).click();

    await page.waitForSelector('text=Offline iPhone Dinner');
    // Alex paid A$100, Sam share A$80 -> 964.10 + 80 = 1044.10!
    await page.waitForSelector('text=Sam owes Alex A$1044.10');

    // Reload standalone app to confirm localStorage persistence!
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('text=Offline iPhone Dinner');
    await page.waitForSelector('text=Sam owes Alex A$1044.10');
    console.log('✓ 3. Standalone iOS Beem split (A$20/A$80 -> A$1044.10) persisted cleanly across reload');

    // 4. Verify Pair Phone modal uses revolutbudget://pair and hides broken Safari localhost test button
    await page.getByRole('button', { name: 'Pair second phone', exact: true }).click();
    await page.waitForSelector('text=revolutbudget://pair');
    const brokenSafariBtn = await page.locator("text=Test Sam's View").count();
    assert(brokenSafariBtn === 0, 'Broken capacitor:// Test View link must be hidden in native iOS');
    await page.locator('button').filter({ has: page.locator('svg.lucide-x') }).first().click();
    console.log('✓ 4. Native iOS Pair modal (revolutbudget://pair + paste-to-pair) verified');

    // 5. Verify Sheets tab Copy Code.gs AND GitHub App Updates card (Download .ipa + SideStore/AltStore Feed!)
    await page.locator('nav').getByRole('button', { name: 'Sheets', exact: true }).click();
    await page.waitForSelector('text=Copy Code.gs');
    await page.getByRole('button', { name: /Copy Code\.gs/ }).click();
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    assert(clip.includes('function doPost(e)') && clip.includes('person1Share'), 'Bundled Code.gs must contain full Apps Script with Beem splits!');

    await page.waitForSelector('text=App Updates (GitHub)');
    await page.waitForSelector('text=Download Latest .ipa from GitHub');
    await page.waitForSelector('text=SideStore Feed');
    await page.waitForSelector('text=AltStore Feed');
    await page.getByRole('button', { name: 'Check GitHub', exact: true }).click();
    await page.waitForSelector('text=GitHub (AndyChenHub/budget)', { timeout: 15000 });
    await page.getByText('App Updates (GitHub)').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.resolve('tests/screenshots/v7-github-updates-ios.png') });
    console.log(`✓ 5. Bundled Code.gs (${clip.length} chars) + iOS GitHub Update check & SideStore/AltStore feeds verified`);

    // 6. Verify Breakdown & Categories tabs render cleanly
    await page.locator('nav').getByRole('button', { name: 'Breakdown', exact: true }).click();
    await page.waitForSelector('text=By Category');
    await page.locator('nav').getByRole('button', { name: 'Categories', exact: true }).click();
    await page.waitForSelector('text=New Main');
    console.log('✓ 6. Breakdown & Categories tabs verified cleanly in standalone iOS mode');

    assert(consoleErrors.length === 0, `Console errors:\n${consoleErrors.join('\n')}`);
    assert(pageErrors.length === 0, `Page errors:\n${pageErrors.join('\n')}`);
    assert(assetErrors.length === 0, `Asset load errors:\n${assetErrors.join('\n')}`);

    console.log(`\n✅ STANDALONE iOS IPA BUNDLE VERIFICATION PASSED (${TARGET_DIR}) — ZERO ERRORS!`);
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error('\n❌ STANDALONE IPA VERIFICATION FAILED:', err);
  process.exit(1);
});
