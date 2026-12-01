# Revolut Budget — Simplified Expenditure & Custom Subcategory Tracker

A focused, Revolut-inspired shared expenditure budgeting app for individuals and couples—with **custom Main Categories & `Main.Sub` Subcategories**, real-time **two-phone QR pairing**, a live **6-tab Google Sheets backend**, and automated **iOS `.ipa` builds** via GitHub Actions.

## Core Features
- **Zero Banking/Cards Clutter:** Built purely to log, categorize, and analyze household & personal expenditures.
- **Custom Main Categories & `Main.Sub` Subcategories:** Create, rename, recolor, cap, or delete any Main Category (e.g., `Mortgage`, `House`, `Expenditure`, `Pets`) and Subcategory (e.g., `Expenditure.Groceries`, `Expenditure.Travel`, `House.Utilities`).
- **Smart Auto-Routing:** Link any expenditure to `Travel` and it automatically routes to `Expenditure.Travel` and rolls up into `Expenditure` across both the app and Google Sheets. Create new subcategories inline while logging.
- **Two-Phone Live Sync:** Pair a second phone via QR code (same Wi-Fi instant SSE sync + direct Google Sheets Apps Script cloud sync from anywhere). Track combined expenditure, per-person spending, and live `50/50` or `Proportional` fair-share settlement.
- **Live Google Sheets Backend:** [Revolut Budget OS](https://docs.google.com/spreadsheets/d/1rfRU2vSCe7pQ5n2-JiXmTYZutVyJETvT5po_a_gMIXk/edit) (`Dashboard`, `Budget Breakdown`, `Categories`, `Expenditures`, `Members`, `Settings`).

## Run Locally & Test

```bash
npm install
npm run dev          # Starts Express sync API (:4000) + Vite Revolut UI (:5173)
npm run build        # TypeScript check + production bundle
npm run test:e2e     # Full 11-step two-phone Playwright real-browser E2E suite
```

## Download iOS `.ipa` via GitHub Actions

Every push to `main` builds an unsigned **`RevolutBudget.ipa`** on `macos-latest` and publishes it to:
- **GitHub Releases:** `https://github.com/AndyChenHub/budget/releases` (`ipa-latest`)
- **GitHub Actions Artifacts:** `RevolutBudget-iOS-IPA`

Install on both iPhones with **Sideloadly**, **AltStore**, **SideStore**, or **TrollStore**. Inside the `.ipa`, paste your Google Apps Script `/exec` URL once on Phone 1 (**Sheets** tab), then scan Phone 1's QR code from Phone 2 to sync both phones directly with Google Sheets over Wi-Fi or 5G.
