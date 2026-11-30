# Revolut Budget OS — Shared Household Budgeting + Google Sheets Backend

A Revolut-inspired budgeting & wealth web app built for individuals and couples, powered by a live 7-tab Google Sheets backend with automated **Budget Sheet Breakdown** (`50/30/20` rule, Category × Person matrix, and `50/50` or `Proportional` fair-share settlement) and real-time **Two-Phone QR Pairing**.

## Live Google Sheet Backend

- **Spreadsheet:** [Revolut Budget OS](https://docs.google.com/spreadsheets/d/1rfRU2vSCe7pQ5n2-JiXmTYZutVyJETvT5po_a_gMIXk/edit)
- **Tabs:**
  1. `Dashboard` — Live household KPIs, budget performance, per-person expenditure, and wealth breakdown.
  2. `Budget Breakdown` — Dedicated breakdown tab with 50/30/20 allocation, Category × Person matrix, and Fair-Share Settlement verdict.
  3. `Members` — Per-person income, split weight (`50/50` or `Proportional`), personal allowance, paid amounts, and net settlement formulas.
  4. `Transactions` — Single-source ledger with `PaidBy`, `Scope` (`Shared`/`Personal`), `SplitMode`, and dropdown validations.
  5. `Budgets` — Monthly category limits with live per-person & combined `SUMIFS` actuals and status badges.
  6. `Accounts` — Joint, individual, savings pocket, investment, and credit card accounts with live balance formulas.
  7. `Settings` — Currency, master monthly budget cap, active month period, card finish, split rule, and pair code.

## Quick Start

```bash
npm install
npm run dev
```

- **Frontend (Revolut UI):** `http://localhost:5173` (and automatically exposed on your local Wi-Fi LAN IP for Phone 2!)
- **Realtime Sync API:** `http://localhost:4000`

## Connect a Second Phone (2-Person Sync)

1. Tap **Pair phone** on the Home screen (or in the desktop companion hub).
2. Choose which partner profile Phone 2 will open as (e.g., **Sam**).
3. Scan the QR code with Phone 2's iPhone/Android camera (on the same Wi-Fi network) or tap **Test Partner's View** in a second browser window.
4. Changes sync in under 100ms via Server-Sent Events (`/api/events`) and write to the shared Google Sheet backend.

## Build & Download iOS `.ipa` via GitHub Actions

Pushing to `main` (or triggering **Actions → Build iOS IPA → Run workflow**) automatically compiles the Capacitor iOS native app on `macos-latest` and publishes **`RevolutBudget.ipa`** to both:
- **GitHub Actions Artifacts** (`RevolutBudget-iOS-IPA`)
- **GitHub Releases** (`ipa-latest` → `RevolutBudget.ipa`)

### Installing `RevolutBudget.ipa` on Both iPhones
1. **Sideloadly (Windows/Mac):** Download `RevolutBudget.ipa`, connect iPhone via USB, drag into Sideloadly, sign with your Apple ID.
2. **AltStore / SideStore:** Download `RevolutBudget.ipa` on your iPhone and open it in AltStore / SideStore.
3. **Standalone Sync:** Inside the iOS app, paste your Google Apps Script `/exec` URL once on Phone 1 (Sheets tab), then scan Phone 1's QR code from Phone 2 to sync both iPhones directly to the same Google Sheet over Wi-Fi or 5G.

## Enable Live Bi-Directional Google Sheets Sync (60 Seconds)

1. Open your **Revolut Budget OS** Google Sheet → **Extensions → Apps Script**.
2. Open the **Sheets** tab inside the app and click **Copy Code.gs** (or copy `apps-script/Code.gs`).
3. Paste into Apps Script, save, then click **Deploy → New deployment → Web app**:
   - **Execute as:** Me
   - **Who has access:** Anyone
4. Paste the generated `/exec` URL into the app's **Sheets** tab and click **Connect & Sync Live**.
