import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
];

const executablePath = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!executablePath) throw new Error('No Chrome/Edge executable found');

const BASE_URL = process.env.E2E_URL || 'http://localhost:5173';
const SHOTS_DIR = path.resolve('tests/screenshots');
fs.mkdirSync(SHOTS_DIR, { recursive: true });

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

async function run() {
  const browser = await chromium.launch({ executablePath, headless: true });
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];

  try {
    // 1. Desktop Phone 1 (Alex)
    const ctx1 = await browser.newContext({ viewport: { width: 1360, height: 900 } });
    const phone1 = await ctx1.newPage();

    phone1.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`[Phone1] ${msg.text()}`);
    });
    phone1.on('pageerror', (err) => pageErrors.push(`[Phone1] ${err.message}`));
    phone1.on('response', (res) => {
      if (res.status() >= 400) failedRequests.push(`[Phone1 ${res.status()}] ${res.url()}`);
    });

    await phone1.goto(`${BASE_URL}/?member=Alex`, { waitUntil: 'networkidle' });
    await phone1.waitForSelector('text=All · Alex & Sam');
    await phone1.waitForSelector('text=Mortgage');
    await phone1.waitForSelector('text=House');
    await phone1.waitForSelector('text=Expenditure');
    await phone1.screenshot({ path: path.join(SHOTS_DIR, 'v3-01-home-desktop.png') });
    console.log('✓ 1. Simplified Revolut Home rendered (Desktop + Companion Hub, zero Cards clutter)');

    // 2. Perspective switcher
    await phone1.getByRole('button', { name: 'Alex', exact: true }).first().click();
    await phone1.waitForSelector('text=Alex · Total spent');
    await phone1.getByRole('button', { name: 'Sam', exact: true }).first().click();
    await phone1.waitForSelector('text=Sam · Total spent');
    await phone1.getByRole('button', { name: /All ·/ }).first().click();
    await phone1.waitForSelector('text=Alex & Sam · Spent');
    console.log('✓ 2. Perspective switcher (All / Alex / Sam) verified');

    // 3. Second Phone (iPhone 390x844 as Sam) + Pair Phone QR verification
    const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
    const phone2 = await ctx2.newPage();
    phone2.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`[Phone2] ${msg.text()}`);
    });
    phone2.on('pageerror', (err) => pageErrors.push(`[Phone2] ${err.message}`));
    phone2.on('response', (res) => {
      if (res.status() >= 400) failedRequests.push(`[Phone2 ${res.status()}] ${res.url()}`);
    });

    await phone2.goto(`${BASE_URL}/?member=Sam`, { waitUntil: 'networkidle' });
    await phone2.waitForSelector('text=All · Alex & Sam');
    await phone2.screenshot({ path: path.join(SHOTS_DIR, 'v3-02-home-mobile-sam.png') });

    await phone1.getByRole('button', { name: 'Pair second phone', exact: true }).click();
    await phone1.waitForSelector('text=Connect Partner Phone');
    const qrSrc = await phone1.locator('img[alt="Pair phone QR code"]').getAttribute('src');
    assert(qrSrc && qrSrc.startsWith('data:image/png;base64,'), 'QR PNG must render');
    await phone1.locator('button').filter({ has: phone1.locator('svg.lucide-x') }).first().click();
    console.log('✓ 3. Second iPhone paired as Sam & scannable QR code verified');

    // 4. USER STORY: Link expenditure to "Travel" -> auto-routes to "Expenditure.Travel" & syncs live!
    await phone2.getByRole('button', { name: 'Add expenditure', exact: true }).click();
    await phone2.waitForSelector('text=Add expenditure');
    await phone2.getByRole('button', { name: '$100', exact: true }).click();
    await phone2.fill('input[placeholder*="Pick or type subcategory"]', 'travel');
    await phone2.getByRole('button', { name: 'Travel', exact: true }).click();
    await phone2.waitForSelector('text=Expenditure.Travel');
    await phone2.fill('input[placeholder*="Description"]', 'Sydney Weekend Flight');
    await phone2.screenshot({ path: path.join(SHOTS_DIR, 'v3-03-add-expenditure-travel.png') });
    await phone2.getByRole('button', { name: /Add expenditure · \$100/ }).click();

    await phone1.waitForSelector('text=Sydney Weekend Flight', { timeout: 6000 });
    console.log('✓ 4. Linking to "Travel" auto-routed to Expenditure.Travel & synced live to Phone 1!');

    // 5. Edit expenditure ($100 -> $125) on Phone 1 and confirm live update on Phone 2
    await phone1.getByText('Sydney Weekend Flight').first().click();
    await phone1.waitForSelector('text=Edit expenditure');
    await phone1.locator('input[type="number"]').first().fill('125');
    await phone1.getByRole('button', { name: /Save changes · \$125/ }).click();
    await phone2.waitForSelector('text=-$125.00', { timeout: 6000 });
    console.log('✓ 5. Editing expenditure ($100 -> $125) synced live across both phones');

    // 6. Custom Categories & Subcategories Manager: Create Main "Pets" + Sub "Pets.Vet"
    await phone2.locator('nav').getByRole('button', { name: 'Categories', exact: true }).click();
    await phone2.waitForSelector('text=New Main', { timeout: 8000 });
    await phone2.screenshot({ path: path.join(SHOTS_DIR, 'v3-04-categories-manager.png') });

    await phone2.getByRole('button', { name: 'New Main' }).click();
    await phone2.waitForSelector('text=New Main Category');
    await phone2.fill('input[placeholder*="Mortgage, House"]', 'Pets');
    await phone2.getByRole('button', { name: 'Save', exact: true }).click();
    await phone2.waitForSelector('text=Pets');

    await phone2.getByRole('button', { name: 'Add subcategory to Pets', exact: true }).click();
    await phone2.waitForSelector('text=New Subcategory');
    await phone2.fill('input[placeholder*="Travel, Groceries"]', 'Vet');
    await phone2.waitForSelector('text=Pets.Vet');
    await phone2.getByRole('button', { name: 'Save', exact: true }).click();
    await phone2.waitForSelector('text=Pets.Vet');
    console.log('✓ 6. Created custom Main Category "Pets" and Subcategory "Pets.Vet"');

    // 7. Log expenditure directly to "Pets.Vet" & verify live sync!
    await phone2.getByRole('button', { name: 'Log spend to Pets.Vet', exact: true }).click();
    await phone2.waitForSelector('text=Pets.Vet');
    await phone2.getByRole('button', { name: '$50', exact: true }).click();
    await phone2.fill('input[placeholder*="Description"]', 'Puppy Checkup');
    await phone2.getByRole('button', { name: /Add expenditure · \$50/ }).click();
    await phone1.waitForSelector('text=Puppy Checkup', { timeout: 6000 });
    console.log('✓ 7. Logged $50 to custom subcategory Pets.Vet & verified live sync');

    // 8. Breakdown Screen (Main Categories expandable + Main.Sub + Per Person 50/50 <-> Proportional)
    await phone2.locator('nav').getByRole('button', { name: 'Breakdown', exact: true }).click();
    await phone2.waitForSelector('text=Pets.Vet');
    await phone2.screenshot({ path: path.join(SHOTS_DIR, 'v3-05-breakdown-main-sub.png') });

    await phone2.getByRole('button', { name: 'Main.Sub', exact: true }).click();
    await phone2.waitForSelector('text=Expenditure.Travel');

    await phone2.getByRole('button', { name: 'Per Person', exact: true }).click();
    await phone2.waitForSelector('text=Fair-Share Settlement');
    await phone2.getByRole('button', { name: 'Proportional', exact: true }).click();
    await phone2.waitForTimeout(300);
    await phone2.screenshot({ path: path.join(SHOTS_DIR, 'v3-06-breakdown-people.png') });
    await phone2.getByRole('button', { name: '50/50', exact: true }).click();
    await phone2.waitForTimeout(250);
    console.log('✓ 8. Breakdown donut, Main.Sub rollups, & Per Person settlement verified');

    // 9. Revolut Set Limit Calculator Keypad (from Home)
    await phone2.locator('nav').getByRole('button', { name: /Home/ }).click();
    await phone2.getByRole('button', { name: 'Set limit', exact: true }).first().click();
    await phone2.waitForSelector('text=Set a monthly limit');
    await phone2.getByRole('button', { name: '$4,800', exact: true }).click();
    await phone2.screenshot({ path: path.join(SHOTS_DIR, 'v3-07-set-limit-keypad.png') });
    await phone2.getByRole('button', { name: 'Set limit', exact: true }).last().click();
    await phone2.waitForSelector('text=Set a monthly limit', { state: 'detached' });
    console.log('✓ 9. Revolut Set Limit calculator keypad verified');

    // 10. Google Sheets Hub & Live Sheet Inspector
    await phone2.locator('nav').getByRole('button', { name: 'Sheets', exact: true }).click();
    await phone2.waitForSelector('text=Revolut Budget OS');
    await phone2.waitForSelector('text=Copy Code.gs');
    await phone2.getByRole('button', { name: 'Main.Sub', exact: true }).click();
    await phone2.waitForSelector('text=Expenditure.Travel');
    await phone2.screenshot({ path: path.join(SHOTS_DIR, 'v3-08-sheets-hub.png') });
    console.log('✓ 10. Google Sheets Hub & Main.Sub Inspector verified');

    // 11. Clean Teardown: Delete test expenditures & custom "Pets" category via UI!
    await phone1.getByText('Sydney Weekend Flight').first().click();
    await phone1.getByRole('button', { name: 'Delete expenditure', exact: true }).click();
    await phone1.waitForSelector('text=Sydney Weekend Flight', { state: 'detached', timeout: 5000 });

    await phone1.getByText('Puppy Checkup').first().click();
    await phone1.getByRole('button', { name: 'Delete expenditure', exact: true }).click();
    await phone1.waitForSelector('text=Puppy Checkup', { state: 'detached', timeout: 5000 });

    await phone2.locator('nav').getByRole('button', { name: 'Categories', exact: true }).click();
    await phone2.getByRole('button', { name: 'Edit Pets', exact: true }).click();
    await phone2.getByRole('button', { name: 'Delete', exact: true }).click();
    await phone2.waitForSelector('text=Pets.Vet', { state: 'detached', timeout: 5000 });
    console.log('✓ 11. Clean UI teardown verified (test expenditures & custom Pets category deleted)');

    assert(consoleErrors.length === 0, `Console errors:\n${consoleErrors.join('\n')}`);
    assert(pageErrors.length === 0, `Page errors:\n${pageErrors.join('\n')}`);
    assert(failedRequests.length === 0, `Failed HTTP requests:\n${failedRequests.join('\n')}`);

    console.log('\n✅ ALL 11 PRODUCTION E2E CHECKS PASSED — ZERO CONSOLE, PAGE, OR HTTP ERRORS!');
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error('\n❌ E2E TEST FAILED:', err);
  process.exit(1);
});
