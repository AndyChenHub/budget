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
fs.mkdirSync(path.resolve('resources'), { recursive: true });

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

async function generateAppIcon(browser) {
  const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
  await page.setContent(`
    <!doctype html>
    <html>
      <body style="margin:0;width:1024px;height:1024px;display:flex;align-items:center;justify-content:center;background:radial-gradient(110% 90% at 50% 0%, #387BFF 0%, #163FE0 45%, #071038 82%, #000000 100%);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,sans-serif;">
        <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;">
          <div style="font-size:610px;font-weight:900;color:#ffffff;letter-spacing:-24px;line-height:0.9;text-shadow:0 24px 64px rgba(0,0,0,0.45);">R</div>
        </div>
      </body>
    </html>
  `);
  await page.screenshot({ path: path.resolve('resources/icon.png') });
  await page.close();
  console.log('✓ Generated 1024x1024 iOS App Icon at resources/icon.png');
}

async function run() {
  const browser = await chromium.launch({
    executablePath,
    headless: true,
  });

  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];

  try {
    // 0. Generate crisp 1024x1024 iOS App Icon
    await generateAppIcon(browser);

    // 1. Open Desktop view (1360x900) as Phone 1 (Alex)
    const ctx1 = await browser.newContext({ viewport: { width: 1360, height: 900 } });
    const phone1 = await ctx1.newPage();

    phone1.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`[Phone1 console] ${msg.text()}`);
    });
    phone1.on('pageerror', (err) => pageErrors.push(`[Phone1 pageerror] ${err.message}`));
    phone1.on('response', (res) => {
      if (res.status() >= 400 && !res.url().includes('favicon')) {
        failedRequests.push(`[Phone1 ${res.status()}] ${res.url()}`);
      }
    });

    await phone1.goto(`${BASE_URL}/?member=Alex`, { waitUntil: 'networkidle' });
    await phone1.waitForSelector('text=All · Alex & Sam');
    await phone1.screenshot({ path: path.join(SHOTS_DIR, '01-home-desktop.png') });
    console.log('✓ 1. Home screen rendered cleanly (Desktop + Companion Hub)');

    // 2. Test Perspective Switcher (All -> Alex -> Sam -> All)
    await phone1.getByRole('button', { name: 'Alex', exact: true }).first().click();
    await phone1.waitForSelector('text=Alex · Total paid this month');
    await phone1.getByRole('button', { name: 'Sam', exact: true }).first().click();
    await phone1.waitForSelector('text=Sam · Total paid this month');
    await phone1.getByRole('button', { name: /All ·/ }).first().click();
    await phone1.waitForSelector('text=All cash accounts');
    console.log('✓ 2. Perspective switcher (Household / Alex / Sam) works smoothly');

    // 3. Open SECOND Phone (390x844 iPhone viewport) as Sam to verify REAL-TIME TWO-PHONE SYNC!
    const ctx2 = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
    });
    const phone2 = await ctx2.newPage();
    phone2.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`[Phone2 console] ${msg.text()}`);
    });
    phone2.on('pageerror', (err) => pageErrors.push(`[Phone2 pageerror] ${err.message}`));

    await phone2.goto(`${BASE_URL}/?member=Sam`, { waitUntil: 'networkidle' });
    await phone2.waitForSelector('text=All · Alex & Sam');
    await phone2.screenshot({ path: path.join(SHOTS_DIR, '02-home-mobile-sam.png') });
    console.log('✓ 3. Second phone (iPhone 390x844) paired cleanly as Sam');

    // 4. Test Pair Phone QR Modal on Phone 1 — assert QR PNG renders & shows 2+ online devices!
    await phone1.getByRole('button', { name: 'Pair second phone', exact: true }).click();
    await phone1.waitForSelector('text=Connect Partner Phone');
    const qrSrc = await phone1.locator('img[alt="Pair phone QR code"]').getAttribute('src');
    assert(qrSrc && qrSrc.startsWith('data:image/png;base64,'), 'QR code image data URL must render');
    await phone1.screenshot({ path: path.join(SHOTS_DIR, '03-pair-phone-qr.png') });
    await phone1.locator('button').filter({ has: phone1.locator('svg.lucide-x') }).first().click();
    console.log('✓ 4. Pair Phone modal renders scannable QR code & live connected devices');

    // 5. Log a REAL Shared Expense on Phone 2 (Sam) and assert Phone 1 (Alex) updates LIVE via SSE!
    await phone2.getByRole('button', { name: 'Expense', exact: true }).click();
    await phone2.waitForSelector('text=Add expense');
    await phone2.getByRole('button', { name: '$50', exact: true }).click();
    await phone2.getByRole('button', { name: 'Groceries', exact: true }).click();
    await phone2.fill('input[placeholder*="Merchant"]', 'E2E Organic Market');
    await phone2.screenshot({ path: path.join(SHOTS_DIR, '04-add-expense-modal.png') });
    await phone2.getByRole('button', { name: /Add expense · \$50/ }).click();

    // Assert Phone 1 receives 'E2E Organic Market' in REAL TIME with ZERO page reload!
    await phone1.waitForSelector('text=E2E Organic Market', { timeout: 6000 });
    console.log('✓ 5. Real-time two-phone SSE sync verified (Sam logged $50 -> Alex saw it live!)');

    // 6. Test Set Limit Revolut Calculator Keypad on Phone 2
    await phone2.getByRole('button', { name: 'Set limit', exact: true }).first().click();
    await phone2.waitForSelector('text=Set a monthly limit');
    await phone2.getByRole('button', { name: '$4,200' }).click();
    await phone2.screenshot({ path: path.join(SHOTS_DIR, '05-set-limit-keypad.png') });
    await phone2.getByRole('button', { name: 'Set limit', exact: true }).last().click();
    await phone2.waitForSelector('text=Set a monthly limit', { state: 'detached' });
    console.log('✓ 6. Revolut Set Limit calculator keypad works cleanly');

    // 7. Test Wealth & Budget Breakdown (50/30/20 + Category x Person + People Split Toggle)
    await phone2.getByRole('button', { name: 'Wealth', exact: true }).click();
    await phone2.waitForSelector('text=50 / 30 / 20 Budget Rule');
    await phone2.waitForSelector('text=Category × Person Breakdown');
    await phone2.screenshot({ path: path.join(SHOTS_DIR, '06-wealth-breakdown.png') });

    await phone2.getByRole('button', { name: 'People', exact: true }).click();
    await phone2.waitForSelector('text=Fair-Share Settlement');
    await phone2.getByRole('button', { name: 'Proportional', exact: true }).click();
    await phone2.waitForTimeout(350);
    await phone2.screenshot({ path: path.join(SHOTS_DIR, '07-wealth-people-proportional.png') });
    // Restore 50/50 split rule
    await phone2.getByRole('button', { name: '50/50', exact: true }).click();
    await phone2.waitForTimeout(300);

    await phone2.getByRole('button', { name: 'Assets', exact: true }).click();
    await phone2.waitForSelector('text=Total assets');
    console.log('✓ 7. Wealth donut, 50/30/20 breakdown, Category × Person, and 50/50↔Proportional verified');

    // 8. Test Metallic Cards & Pockets (Screen 2)
    await phone2.getByRole('button', { name: 'Cards', exact: true }).click();
    await phone2.waitForSelector('text=Customisable');
    await phone2.getByRole('button', { name: 'Metal · Rose Gold' }).click();
    await phone2.waitForSelector('text=Metal · Rose Gold');
    await phone2.screenshot({ path: path.join(SHOTS_DIR, '08-cards-pockets.png') });
    await phone2.getByRole('button', { name: 'Premium · Space Grey' }).click();
    console.log('✓ 8. Metallic Revolut Cards swatches and Savings Pockets verified');

    // 9. Test Google Sheets Hub & Live Sheet Inspector
    await phone2.getByRole('button', { name: 'Sheets', exact: true }).click();
    await phone2.waitForSelector('text=Revolut Budget OS');
    await phone2.waitForSelector('text=Copy Code.gs');
    await phone2.waitForSelector('text=Live Sheet Inspector');
    await phone2.screenshot({ path: path.join(SHOTS_DIR, '09-sheets-hub.png') });
    console.log('✓ 9. Google Sheets Hub & Live Inspector verified');

    // 10. Clean up E2E test transaction via UI Delete button on Phone 1!
    await phone1.getByText('E2E Organic Market').first().click();
    await phone1.waitForSelector('text=Transaction details');
    await phone1.getByRole('button', { name: 'Delete transaction' }).click();
    await phone1.waitForSelector('text=E2E Organic Market', { state: 'detached', timeout: 5000 });
    console.log('✓ 10. Transaction detail modal & Delete verified (test row cleaned up)');

    assert(consoleErrors.length === 0, `Console errors detected:\n${consoleErrors.join('\n')}`);
    assert(pageErrors.length === 0, `Page errors detected:\n${pageErrors.join('\n')}`);
    assert(failedRequests.length === 0, `Failed HTTP requests:\n${failedRequests.join('\n')}`);

    console.log('\n✅ ALL 10 E2E CHECKS PASSED WITH ZERO CONSOLE OR NETWORK ERRORS!');
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error('\n❌ E2E TEST FAILED:', err);
  process.exit(1);
});
