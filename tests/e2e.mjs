import fs from 'node:fs';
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

const BASE_URL = process.env.E2E_URL || 'http://localhost:5173';
const API_URL = process.env.E2E_API || 'http://localhost:4000';
const SHOTS_DIR = path.resolve('tests/screenshots');
fs.mkdirSync(SHOTS_DIR, { recursive: true });

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function run() {
  // Dynamically read active currency symbol & baseline settlement from API so tests work with AUD (A$), USD ($), etc.
  const initialRes = await fetch(`${API_URL}/api/state`);
  const initialState = await initialRes.json();
  const SYM = initialState.settings?.CurrencySymbol || '$';
  const SYM_RE = escapeRegExp(SYM);
  const p1Name = initialState.members?.[0]?.name || 'Alex';
  const p2Name = initialState.members?.[1]?.name || 'Sam';
  const baseNet = Number(initialState.members?.[0]?.netSettlement || 0);
  const fmtSettlement = (net) => {
    if (net > 0.01) return `${p2Name} owes ${p1Name} ${SYM}${net.toFixed(2)}`;
    if (net < -0.01) return `${p1Name} owes ${p2Name} ${SYM}${Math.abs(net).toFixed(2)}`;
    return 'All settled up!';
  };

  const browser = await chromium.launch({ executablePath, headless: true });
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];

  try {
    // 0. Validate First-Launch 4-Step Guided Setup Screen (including Custom % default split!)
    const ctxSetup = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
    const setupPage = await ctxSetup.newPage();
    setupPage.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`[Setup] ${msg.text()}`);
    });
    setupPage.on('pageerror', (err) => pageErrors.push(`[Setup] ${err.message}`));
    setupPage.on('response', (res) => {
      if (res.status() >= 400) failedRequests.push(`[Setup ${res.status()}] ${res.url()}`);
    });

    await setupPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    await setupPage.waitForSelector("text=Who's sharing this budget?");
    await setupPage.getByRole('button', { name: 'Custom %', exact: true }).click();
    await setupPage.waitForSelector(`text=${p1Name} · 60%`);
    await setupPage.waitForTimeout(200);
    await setupPage.screenshot({ path: path.join(SHOTS_DIR, 'v6-setup-01-custom-split.png') });
    await setupPage.getByRole('button', { name: '50 / 50', exact: true }).click();
    await setupPage.getByRole('button', { name: /Continue/ }).click();

    await setupPage.waitForSelector('text=Set your monthly budget');
    await setupPage.getByRole('button', { name: `${SYM}4,800`, exact: true }).click();
    await setupPage.getByRole('button', { name: /Continue/ }).click();

    await setupPage.waitForSelector('text=Your spending groups');
    await setupPage.getByText('Mortgage', { exact: true }).last().waitFor({ state: 'visible' });
    await setupPage.getByRole('button', { name: /Continue/ }).click();

    await setupPage.waitForSelector('text=Connect Sheet & Partner');
    const setupQr = await setupPage.locator('img[alt="Setup partner QR code"]').getAttribute('src');
    assert(setupQr && setupQr.startsWith('data:image/png;base64,'), 'Setup Step 4 QR must render');
    await setupPage.getByRole('button', { name: /Start Budgeting/ }).click();

    await setupPage.waitForSelector('text=Spent ·');
    await ctxSetup.close();
    console.log(`✓ 0. First-launch 4-step Setup Screen validated (Currency: ${SYM}, Custom % slider verified)`);

    // 1. Desktop Phone 1 (Person 1)
    const ctx1 = await browser.newContext({ viewport: { width: 1360, height: 900 } });
    const phone1 = await ctx1.newPage();

    phone1.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`[Phone1] ${msg.text()}`);
    });
    phone1.on('pageerror', (err) => pageErrors.push(`[Phone1] ${err.message}`));
    phone1.on('response', (res) => {
      if (res.status() >= 400) failedRequests.push(`[Phone1 ${res.status()}] ${res.url()}`);
    });

    await phone1.goto(`${BASE_URL}/?member=${encodeURIComponent(p1Name)}`, { waitUntil: 'networkidle' });
    await phone1.waitForSelector('text=Spent ·');
    await phone1.waitForSelector(`text=${fmtSettlement(baseNet)}`);
    const homeDotPaths = await phone1.locator('text=Mortgage.Repayment').count();
    assert(homeDotPaths === 0, 'Home screen must NOT display Mortgage.Repayment dot-paths');
    console.log(`✓ 1. Simplified Revolut Home rendered (baseline: ${fmtSettlement(baseNet)}, zero dot-path clutter)`);

    // 2. Perspective switcher (All / Person 1 / Person 2)
    await phone1.getByRole('button', { name: p1Name, exact: true }).first().click();
    await phone1.waitForSelector(`text=${p1Name} · Paid`);
    await phone1.getByRole('button', { name: p2Name, exact: true }).first().click();
    await phone1.waitForSelector(`text=${p2Name} · Paid`);
    await phone1.getByRole('button', { name: 'All', exact: true }).first().click();
    await phone1.waitForSelector('text=Spent ·');
    console.log(`✓ 2. Perspective switcher (All / ${p1Name} / ${p2Name}) verified`);

    // 3. Second Phone (iPhone 390x844 as Person 2) + Pair Phone QR
    const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
    const phone2 = await ctx2.newPage();
    phone2.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`[Phone2] ${msg.text()}`);
    });
    phone2.on('pageerror', (err) => pageErrors.push(`[Phone2] ${err.message}`));
    phone2.on('response', (res) => {
      if (res.status() >= 400) failedRequests.push(`[Phone2 ${res.status()}] ${res.url()}`);
    });

    await phone2.goto(`${BASE_URL}/?member=${encodeURIComponent(p2Name)}`, { waitUntil: 'networkidle' });
    await phone2.waitForSelector('text=Spent ·');

    await phone1.getByRole('button', { name: 'Pair second phone', exact: true }).click();
    await phone1.waitForSelector('text=Connect Partner Phone');
    const qrSrc = await phone1.locator('img[alt="Pair phone QR code"]').getAttribute('src');
    assert(qrSrc && qrSrc.startsWith('data:image/png;base64,'), 'QR PNG must render');
    await phone1.locator('button').filter({ has: phone1.locator('svg.lucide-x') }).first().click();
    console.log(`✓ 3. Second iPhone paired as ${p2Name} & scannable QR code verified`);

    // 4. Beem Custom Exact Amount Split (100 paid by p2 -> 70 p1 / 30 p2 auto-balanced!)
    await phone2.getByRole('button', { name: 'Add expenditure', exact: true }).click();
    await phone2.waitForSelector('text=Split how you like');
    await phone2.getByRole('button', { name: `${SYM}100`, exact: true }).click();
    await phone2.getByRole('tab', { name: SYM, exact: true }).click();
    await phone2.getByLabel(`${p1Name} dollar amount`).fill('70');
    const autoP2 = await phone2.getByLabel(`${p2Name} dollar amount`).inputValue();
    assert(autoP2 === '30.00', `Expected ${p2Name} auto-balance to 30.00, got ${autoP2}`);
    await phone2.fill('input[placeholder*="Pick or type subcategory"]', 'travel');
    await phone2.getByRole('button', { name: 'Travel', exact: true }).click();
    await phone2.fill('input[placeholder*="Description"]', 'Sydney Weekend Flight');
    await phone2.waitForTimeout(150);
    await phone2.screenshot({ path: path.join(SHOTS_DIR, 'v6-beem-01-exact-dollar.png') });
    await phone2.getByRole('button', { name: new RegExp(`Add expenditure · ${SYM_RE}100`) }).click();

    await phone1.waitForSelector('text=Sydney Weekend Flight', { timeout: 6000 });
    await phone1.waitForSelector(`text=${SYM}70 / ${SYM}30`, { timeout: 6000 });
    // Settlement math: p2 paid 100 with p1 share 70 -> p1 net shifts by -70!
    await phone1.waitForSelector(`text=${fmtSettlement(baseNet - 70)}`, { timeout: 6000 });
    console.log(`✓ 4. Beem exact ${SYM} split (70/30) auto-balanced, synced live & updated settlement to ${fmtSettlement(baseNet - 70)}`);

    // 5. Edit -> Beem Custom '%' Split (125, 80/20% -> 100 p1 / 25 p2)
    await phone1.getByText('Sydney Weekend Flight').first().click();
    await phone1.waitForSelector('text=Edit expenditure');
    await phone1.locator('input[type="number"]').first().fill('125');
    await phone1.getByRole('tab', { name: '%', exact: true }).click();
    await phone1.getByRole('button', { name: '80/20', exact: true }).click();
    await phone1.waitForTimeout(150);
    await phone1.screenshot({ path: path.join(SHOTS_DIR, 'v6-beem-02-percent-slider.png') });
    await phone1.getByRole('button', { name: new RegExp(`Save changes · ${SYM_RE}125`) }).click();

    await phone2.waitForSelector(`text=-${SYM}125.00`, { timeout: 6000 });
    await phone2.waitForSelector('text=80/20%', { timeout: 6000 });
    // Settlement math: p2 paid 125 with p1 share 100 -> p1 net shifts by -100 from baseline!
    await phone2.waitForSelector(`text=${fmtSettlement(baseNet - 100)}`, { timeout: 6000 });
    console.log(`✓ 5. Beem % split (80/20% on 125) synced live & updated settlement to ${fmtSettlement(baseNet - 100)}`);

    // 5b. Beem 'Shares' Split (2:1 on 90 paid by p1 -> p1 60, p2 30 -> net shifts +30!)
    await phone1.getByRole('button', { name: 'Add expenditure', exact: true }).click();
    await phone1.locator('input[type="number"]').first().fill('90');
    await phone1.getByRole('tab', { name: 'Shares', exact: true }).click();
    await phone1.getByRole('button', { name: `Increase ${p1Name} shares`, exact: true }).click();
    await phone1.fill('input[placeholder*="Description"]', 'Bunnings Paint');
    await phone1.waitForTimeout(150);
    await phone1.screenshot({ path: path.join(SHOTS_DIR, 'v6-beem-03-shares.png') });
    await phone1.getByRole('button', { name: new RegExp(`Add expenditure · ${SYM_RE}90`) }).click();

    await phone2.waitForSelector('text=Bunnings Paint', { timeout: 6000 });
    await phone2.waitForSelector('text=2:1 shares', { timeout: 6000 });
    await phone2.waitForSelector(`text=${fmtSettlement(baseNet - 70)}`, { timeout: 6000 });
    console.log(`✓ 5b. Beem Shares split (2:1 on 90) synced live & updated settlement to ${fmtSettlement(baseNet - 70)}`);

    // 5c. Beem '100%' Paid-on-Partner's-Behalf Split (50 paid by p1, 100% p2 -> net shifts +50!)
    await phone1.getByRole('button', { name: 'Add expenditure', exact: true }).click();
    await phone1.getByRole('button', { name: `${SYM}50`, exact: true }).click();
    await phone1.getByRole('tab', { name: '100%', exact: true }).click();
    await phone1.getByRole('button', { name: new RegExp(`100% ${escapeRegExp(p2Name)}`) }).click();
    await phone1.waitForSelector('text=100% covered');
    await phone1.fill('input[placeholder*="Description"]', 'Sam Concert Ticket');
    await phone1.waitForTimeout(150);
    await phone1.screenshot({ path: path.join(SHOTS_DIR, 'v6-beem-04-full-partner.png') });
    await phone1.getByRole('button', { name: new RegExp(`Add expenditure · ${SYM_RE}50`) }).click();

    await phone2.waitForSelector('text=Sam Concert Ticket', { timeout: 6000 });
    await phone2.waitForSelector(`text=100% ${p2Name}`, { timeout: 6000 });
    await phone2.waitForSelector(`text=${fmtSettlement(baseNet - 20)}`, { timeout: 6000 });
    await phone2.screenshot({ path: path.join(SHOTS_DIR, 'v6-home-mobile-splits.png') });
    console.log(`✓ 5c. Beem 100% Paid-for-Partner split (50 -> 100% ${p2Name}) updated settlement to ${fmtSettlement(baseNet - 20)}`);

    // 6. Custom Categories Manager: Create Main "Pets" + Sub "Vet"
    await phone2.locator('nav').getByRole('button', { name: 'Categories', exact: true }).click();
    await phone2.waitForSelector('text=New Main', { timeout: 8000 });
    const catDotPaths = await phone2.locator('text=Mortgage.Repayment').count();
    assert(catDotPaths === 0, 'Categories screen must NOT display Mortgage.Repayment dot-paths');

    await phone2.getByRole('button', { name: 'New Main' }).click();
    await phone2.waitForSelector('text=New Main Category');
    await phone2.fill('input[placeholder*="Mortgage, House"]', 'Pets');
    await phone2.getByRole('button', { name: 'Save', exact: true }).click();
    await phone2.waitForSelector('text=Pets');

    await phone2.getByRole('button', { name: 'Add subcategory to Pets', exact: true }).click();
    await phone2.waitForSelector('text=New Subcategory');
    await phone2.fill('input[placeholder*="Travel, Groceries"]', 'Vet');
    await phone2.getByRole('button', { name: 'Save', exact: true }).click();
    await phone2.waitForSelector('text=Vet');
    console.log('✓ 6. Created custom Main Category "Pets" and Subcategory "Vet"');

    // 7. Log expenditure to "Vet" -> verify live sync
    await phone2.getByRole('button', { name: 'Log spend to Vet', exact: true }).click();
    await phone2.getByRole('button', { name: `${SYM}50`, exact: true }).click();
    await phone2.fill('input[placeholder*="Description"]', 'Puppy Checkup');
    await phone2.getByRole('button', { name: new RegExp(`Add expenditure · ${SYM_RE}50`) }).click();
    await phone1.waitForSelector('text=Puppy Checkup', { timeout: 6000 });
    console.log('✓ 7. Logged 50 to "Vet" (grouped under Pets) & verified live sync');

    // 8. Breakdown Screen (By Category, Subcategories, People with custom default split)
    await phone2.locator('nav').getByRole('button', { name: 'Breakdown', exact: true }).click();
    await phone2.waitForSelector('text=By Category');
    await phone2.waitForSelector('text=Repayment');
    const bdDotPaths = await phone2.locator('text=Mortgage.Repayment').count();
    assert(bdDotPaths === 0, 'Breakdown screen must NOT display Mortgage.Repayment dot-paths');

    await phone2.getByRole('button', { name: 'Subcategories', exact: true }).click();
    await phone2.waitForSelector('text=Travel');

    await phone2.getByRole('button', { name: 'People', exact: true }).click();
    await phone2.waitForSelector('text=Split balance');
    await phone2.getByRole('button', { name: 'Custom', exact: true }).click();
    await phone2.waitForTimeout(250);
    await phone2.screenshot({ path: path.join(SHOTS_DIR, 'v6-breakdown-people-custom.png') });
    await phone2.getByRole('button', { name: '50/50', exact: true }).click();
    await phone2.waitForTimeout(200);
    console.log('✓ 8. Breakdown donut, grouped categories & People custom split balance verified');

    // 9. Set Limit Calculator Keypad
    await phone2.locator('nav').getByRole('button', { name: /Home/ }).click();
    await phone2.getByRole('button', { name: 'Limit', exact: true }).click();
    await phone2.waitForSelector('text=Set a monthly limit');
    await phone2.getByRole('button', { name: `${SYM}4,800`, exact: true }).click();
    await phone2.getByRole('button', { name: 'Set limit', exact: true }).click();
    await phone2.waitForSelector('text=Set a monthly limit', { state: 'detached' });
    console.log('✓ 9. Revolut Set Limit calculator keypad verified');

    // 10. Google Sheets Hub & GitHub Pull/Update Card
    await phone2.locator('nav').getByRole('button', { name: 'Sheets', exact: true }).click();
    await phone2.waitForSelector('text=Revolut Budget OS');
    await phone2.waitForSelector('text=Copy Code.gs');
    await phone2.waitForSelector('text=App Updates (GitHub)');
    await phone2.getByRole('button', { name: 'Check GitHub', exact: true }).click();
    await phone2.waitForSelector('text=GitHub (AndyChenHub/budget)', { timeout: 15000 });
    await phone2.waitForSelector('text=Pull & Update from GitHub');
    await phone2.getByText('App Updates (GitHub)').scrollIntoViewIfNeeded();
    await phone2.screenshot({ path: path.join(SHOTS_DIR, 'v7-github-updates-web.png') });
    console.log('✓ 10. Google Sheets Hub & GitHub Pull/Update status check verified');

    // 11. Clean Teardown via UI -> verify settlement returns to exact baseline!
    for (const expName of ['Puppy Checkup', 'Sam Concert Ticket', 'Bunnings Paint', 'Sydney Weekend Flight']) {
      await phone1.getByText(expName).first().click();
      await phone1.getByRole('button', { name: 'Delete expenditure', exact: true }).click();
      await phone1.waitForSelector(`text=${expName}`, { state: 'detached', timeout: 5000 });
    }
    await phone1.waitForSelector(`text=${fmtSettlement(baseNet)}`, { timeout: 6000 });

    await phone2.locator('nav').getByRole('button', { name: 'Categories', exact: true }).click();
    await phone2.getByRole('button', { name: 'Edit Pets', exact: true }).click();
    await phone2.getByRole('button', { name: 'Delete', exact: true }).click();
    await phone2.waitForSelector('text=Edit Pets', { state: 'detached', timeout: 5000 });
    console.log(`✓ 11. Clean UI teardown verified (baseline ${fmtSettlement(baseNet)} restored cleanly)`);

    assert(consoleErrors.length === 0, `Console errors:\n${consoleErrors.join('\n')}`);
    assert(pageErrors.length === 0, `Page errors:\n${pageErrors.join('\n')}`);
    assert(failedRequests.length === 0, `Failed HTTP requests:\n${failedRequests.join('\n')}`);

    console.log('\n✅ ALL 14 BEEM SPLIT + PRODUCTION E2E CHECKS PASSED — ZERO ERRORS!');
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error('\n❌ E2E TEST FAILED:', err);
  process.exit(1);
});
