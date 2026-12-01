import type {
  AppSettings,
  AppState,
  CategoryItem,
  Expenditure,
  Member,
} from '../types';

export const DEFAULT_SPREADSHEET_ID = '1rfRU2vSCe7pQ5n2-JiXmTYZutVyJETvT5po_a_gMIXk';
export const DEFAULT_SPREADSHEET_URL =
  'https://docs.google.com/spreadsheets/d/1rfRU2vSCe7pQ5n2-JiXmTYZutVyJETvT5po_a_gMIXk/edit';

export interface RawCategory {
  id: string;
  kind: 'Main' | 'Sub';
  fullPath: string;
  mainCategory: string;
  subcategory: string;
  monthlyLimit: number;
  color: string;
  icon: string;
}

export interface RawStore {
  settings: AppSettings;
  members: Omit<
    Member,
    'splitWeight' | 'totalPaid' | 'personalSpend' | 'sharedPaid' | 'fairShare' | 'netSettlement'
  >[];
  categories: RawCategory[];
  expenditures: Expenditure[];
}

export function createDefaultRawStore(): RawStore {
  return {
    settings: {
      Currency: 'USD',
      CurrencySymbol: '$',
      MonthlyBudgetLimit: 4800,
      ActiveMonthStart: '2026-12-01',
      ActiveMonthEnd: '2026-12-31',
      SplitRule: '50/50',
      HouseholdName: 'Alex & Sam',
      PairCode: 'BUDGET-26',
    },
    members: [
      {
        id: 'mem-1',
        name: 'Alex',
        role: 'Partner 1',
        monthlyIncome: 5600,
        personalAllowance: 800,
        initials: 'AL',
        accentColor: '#38BDF8',
      },
      {
        id: 'mem-2',
        name: 'Sam',
        role: 'Partner 2',
        monthlyIncome: 4400,
        personalAllowance: 800,
        initials: 'SM',
        accentColor: '#C084FC',
      },
    ],
    categories: [
      { id: 'cat-mortgage', kind: 'Main', fullPath: 'Mortgage', mainCategory: 'Mortgage', subcategory: '', monthlyLimit: 2200, color: '#818CF8', icon: 'home' },
      { id: 'cat-house', kind: 'Main', fullPath: 'House', mainCategory: 'House', subcategory: '', monthlyLimit: 750, color: '#34D399', icon: 'zap' },
      { id: 'cat-expenditure', kind: 'Main', fullPath: 'Expenditure', mainCategory: 'Expenditure', subcategory: '', monthlyLimit: 1850, color: '#38BDF8', icon: 'shopping-bag' },
      { id: 'sub-mort-repay', kind: 'Sub', fullPath: 'Mortgage.Repayment', mainCategory: 'Mortgage', subcategory: 'Repayment', monthlyLimit: 2000, color: '#818CF8', icon: 'home' },
      { id: 'sub-mort-offset', kind: 'Sub', fullPath: 'Mortgage.Offset', mainCategory: 'Mortgage', subcategory: 'Offset', monthlyLimit: 200, color: '#A5B4FC', icon: 'piggy-bank' },
      { id: 'sub-house-util', kind: 'Sub', fullPath: 'House.Utilities', mainCategory: 'House', subcategory: 'Utilities', monthlyLimit: 280, color: '#34D399', icon: 'zap' },
      { id: 'sub-house-net', kind: 'Sub', fullPath: 'House.Internet', mainCategory: 'House', subcategory: 'Internet', monthlyLimit: 95, color: '#2DD4BF', icon: 'wifi' },
      { id: 'sub-house-maint', kind: 'Sub', fullPath: 'House.Maintenance', mainCategory: 'House', subcategory: 'Maintenance', monthlyLimit: 225, color: '#6EE7B7', icon: 'wrench' },
      { id: 'sub-house-ins', kind: 'Sub', fullPath: 'House.Insurance', mainCategory: 'House', subcategory: 'Insurance', monthlyLimit: 150, color: '#10B981', icon: 'shield' },
      { id: 'sub-exp-groc', kind: 'Sub', fullPath: 'Expenditure.Groceries', mainCategory: 'Expenditure', subcategory: 'Groceries', monthlyLimit: 650, color: '#38BDF8', icon: 'shopping-bag' },
      { id: 'sub-exp-travel', kind: 'Sub', fullPath: 'Expenditure.Travel', mainCategory: 'Expenditure', subcategory: 'Travel', monthlyLimit: 350, color: '#F472B6', icon: 'plane' },
      { id: 'sub-exp-dining', kind: 'Sub', fullPath: 'Expenditure.Dining', mainCategory: 'Expenditure', subcategory: 'Dining', monthlyLimit: 300, color: '#FB923C', icon: 'coffee' },
      { id: 'sub-exp-shop', kind: 'Sub', fullPath: 'Expenditure.Shopping', mainCategory: 'Expenditure', subcategory: 'Shopping', monthlyLimit: 250, color: '#C084FC', icon: 'tag' },
      { id: 'sub-exp-health', kind: 'Sub', fullPath: 'Expenditure.Health', mainCategory: 'Expenditure', subcategory: 'Health', monthlyLimit: 180, color: '#2DD4BF', icon: 'heart' },
      { id: 'sub-exp-fun', kind: 'Sub', fullPath: 'Expenditure.Entertainment', mainCategory: 'Expenditure', subcategory: 'Entertainment', monthlyLimit: 120, color: '#FBBF24', icon: 'film' },
    ],
    expenditures: [
      { id: 'exp-001', date: '2026-12-01', title: 'Home Loan Repayment', fullPath: 'Mortgage.Repayment', mainCategory: 'Mortgage', subcategory: 'Repayment', amount: 1980, paidBy: 'Alex', scope: 'Shared', note: 'Monthly mortgage payment' },
      { id: 'exp-002', date: '2026-12-01', title: 'Electricity & Gas', fullPath: 'House.Utilities', mainCategory: 'House', subcategory: 'Utilities', amount: 168.5, paidBy: 'Sam', scope: 'Shared', note: 'Monthly utility bill' },
      { id: 'exp-003', date: '2026-12-01', title: 'Fiber Internet', fullPath: 'House.Internet', mainCategory: 'House', subcategory: 'Internet', amount: 89, paidBy: 'Sam', scope: 'Shared', note: 'Home NBN fiber' },
      { id: 'exp-004', date: '2026-12-01', title: 'Woolworths Market', fullPath: 'Expenditure.Groceries', mainCategory: 'Expenditure', subcategory: 'Groceries', amount: 184.6, paidBy: 'Alex', scope: 'Shared', note: 'Weekly groceries' },
      { id: 'exp-005', date: '2026-12-01', title: 'Airport Express & Flight Hold', fullPath: 'Expenditure.Travel', mainCategory: 'Expenditure', subcategory: 'Travel', amount: 215, paidBy: 'Sam', scope: 'Shared', note: 'Holiday weekend travel' },
      { id: 'exp-006', date: '2026-12-01', title: 'Home Building Insurance', fullPath: 'House.Insurance', mainCategory: 'House', subcategory: 'Insurance', amount: 142, paidBy: 'Alex', scope: 'Shared', note: 'Monthly home policy' },
      { id: 'exp-007', date: '2026-12-01', title: 'Blue Bottle Coffee', fullPath: 'Expenditure.Dining', mainCategory: 'Expenditure', subcategory: 'Dining', amount: 18.5, paidBy: 'Alex', scope: 'Personal', note: 'Morning flat white & pastry' },
      { id: 'exp-008', date: '2026-12-01', title: "Trader Joe's Pantry", fullPath: 'Expenditure.Groceries', mainCategory: 'Expenditure', subcategory: 'Groceries', amount: 146.4, paidBy: 'Sam', scope: 'Shared', note: 'Mid-week fresh produce' },
      { id: 'exp-009', date: '2026-12-01', title: 'Ramen Date Night', fullPath: 'Expenditure.Dining', mainCategory: 'Expenditure', subcategory: 'Dining', amount: 84, paidBy: 'Alex', scope: 'Shared', note: 'Dinner for two' },
      { id: 'exp-010', date: '2026-12-01', title: 'Bunnings Garden Supplies', fullPath: 'House.Maintenance', mainCategory: 'House', subcategory: 'Maintenance', amount: 94.5, paidBy: 'Alex', scope: 'Shared', note: 'Outdoor lighting & soil' },
      { id: 'exp-011', date: '2026-12-01', title: 'Pilates & Gym', fullPath: 'Expenditure.Health', mainCategory: 'Expenditure', subcategory: 'Health', amount: 115, paidBy: 'Sam', scope: 'Personal', note: 'Monthly fitness pass' },
      { id: 'exp-012', date: '2026-12-01', title: 'Uniqlo Linen Shirt', fullPath: 'Expenditure.Shopping', mainCategory: 'Expenditure', subcategory: 'Shopping', amount: 79.9, paidBy: 'Sam', scope: 'Personal', note: 'Summer wardrobe' },
      { id: 'exp-013', date: '2026-12-01', title: 'IMAX Movie Tickets', fullPath: 'Expenditure.Entertainment', mainCategory: 'Expenditure', subcategory: 'Entertainment', amount: 62, paidBy: 'Alex', scope: 'Shared', note: 'Weekend cinema' },
    ],
  };
}

function getMonthEnd(startDateStr: string): string {
  const [y, m] = String(startDateStr || '2026-12-01').split('-').map(Number);
  const lastDay = new Date(Date.UTC(y || 2026, m || 12, 0));
  return lastDay.toISOString().slice(0, 10);
}

export function resolveCategoryLink(
  categories: Pick<RawCategory, 'kind' | 'fullPath' | 'mainCategory' | 'subcategory'>[],
  input: string
) {
  const raw = String(input || '').trim();
  if (!raw) return { fullPath: 'Expenditure', mainCategory: 'Expenditure', subcategory: '' };

  const exactFull = categories.find((c) => c.fullPath.toLowerCase() === raw.toLowerCase());
  if (exactFull) {
    return {
      fullPath: exactFull.fullPath,
      mainCategory: exactFull.mainCategory,
      subcategory: exactFull.subcategory || '',
    };
  }

  const subMatch = categories.find(
    (c) => c.kind === 'Sub' && c.subcategory.toLowerCase() === raw.toLowerCase()
  );
  if (subMatch) {
    return {
      fullPath: subMatch.fullPath,
      mainCategory: subMatch.mainCategory,
      subcategory: subMatch.subcategory,
    };
  }

  if (raw.includes('.')) {
    const [m, ...rest] = raw.split('.');
    const main = m.trim() || 'Expenditure';
    const sub = rest.join('.').trim();
    return { fullPath: sub ? `${main}.${sub}` : main, mainCategory: main, subcategory: sub };
  }

  return { fullPath: raw, mainCategory: raw, subcategory: '' };
}

export function computeClientState(raw: RawStore, webAppUrl = ''): AppState {
  const settings: AppSettings = {
    ...raw.settings,
    ActiveMonthEnd: getMonthEnd(raw.settings.ActiveMonthStart),
  };
  const start = settings.ActiveMonthStart;
  const end = settings.ActiveMonthEnd;
  const symbol = settings.CurrencySymbol || '$';

  const expenditures = [...raw.expenditures].sort((a, b) => {
    const cmp = String(b.date).localeCompare(String(a.date));
    return cmp !== 0 ? cmp : String(b.id).localeCompare(String(a.id));
  });
  const periodExps = expenditures.filter((e) => e.date >= start && e.date <= end);

  const totalMemberIncome = raw.members.reduce((s, m) => s + Number(m.monthlyIncome || 0), 0);
  const sharedSpend = periodExps.filter((e) => e.scope === 'Shared').reduce((s, e) => s + e.amount, 0);
  const personalSpend = periodExps.filter((e) => e.scope === 'Personal').reduce((s, e) => s + e.amount, 0);

  const members: Member[] = raw.members.map((m) => {
    const splitWeight =
      settings.SplitRule === 'Proportional' && totalMemberIncome > 0
        ? Number(m.monthlyIncome || 0) / totalMemberIncome
        : raw.members.length > 0
        ? 1 / raw.members.length
        : 0.5;
    const totalPaid = periodExps.filter((e) => e.paidBy === m.name).reduce((s, e) => s + e.amount, 0);
    const pSpend = periodExps.filter((e) => e.paidBy === m.name && e.scope === 'Personal').reduce((s, e) => s + e.amount, 0);
    const sPaid = periodExps.filter((e) => e.paidBy === m.name && e.scope === 'Shared').reduce((s, e) => s + e.amount, 0);
    const fairShare = sharedSpend * splitWeight;
    const netSettlement = sPaid - fairShare;

    return {
      ...m,
      splitWeight: Number(splitWeight.toFixed(4)),
      totalPaid: Number(totalPaid.toFixed(2)),
      personalSpend: Number(pSpend.toFixed(2)),
      sharedPaid: Number(sPaid.toFixed(2)),
      fairShare: Number(fairShare.toFixed(2)),
      netSettlement: Number(netSettlement.toFixed(2)),
    };
  });

  const p1Name = members[0]?.name || 'Alex';
  const p2Name = members[1]?.name || 'Sam';

  const categories: CategoryItem[] = raw.categories.map((cat) => {
    const matched =
      cat.kind === 'Main'
        ? periodExps.filter((e) => e.mainCategory === cat.mainCategory)
        : periodExps.filter((e) => e.fullPath === cat.fullPath);

    const person1Spent = matched.filter((e) => e.paidBy === p1Name).reduce((s, e) => s + e.amount, 0);
    const person2Spent = matched.filter((e) => e.paidBy === p2Name).reduce((s, e) => s + e.amount, 0);
    const sharedSpent = matched.filter((e) => e.scope === 'Shared').reduce((s, e) => s + e.amount, 0);
    const totalSpent = matched.reduce((s, e) => s + e.amount, 0);
    const limit = Number(cat.monthlyLimit || 0);
    const remaining = limit - totalSpent;
    const pctUsed = limit > 0 ? totalSpent / limit : 0;
    const status =
      limit === 0 ? 'No Limit' : totalSpent > limit ? 'Over Budget' : totalSpent >= limit * 0.85 ? 'Near Limit' : 'On Track';

    return {
      ...cat,
      person1Spent: Number(person1Spent.toFixed(2)),
      person2Spent: Number(person2Spent.toFixed(2)),
      sharedSpent: Number(sharedSpent.toFixed(2)),
      totalSpent: Number(totalSpent.toFixed(2)),
      remaining: Number(remaining.toFixed(2)),
      pctUsed: Number(pctUsed.toFixed(4)),
      status,
      txCount: matched.length,
    };
  });

  const totalSpent = periodExps.reduce((s, e) => s + e.amount, 0);
  const budgetLimit = Number(settings.MonthlyBudgetLimit || 0);
  const budgetRemaining = budgetLimit - totalSpent;
  const pctUsed = budgetLimit > 0 ? totalSpent / budgetLimit : 0;

  let settlementText = 'All settled up!';
  if (members.length >= 2) {
    const diff = members[0].netSettlement;
    if (diff > 0.01) settlementText = `${members[1].name} owes ${members[0].name} ${symbol}${diff.toFixed(2)}`;
    else if (diff < -0.01) settlementText = `${members[0].name} owes ${members[1].name} ${symbol}${Math.abs(diff).toFixed(2)}`;
  }

  return {
    settings,
    members,
    categories,
    expenditures,
    summary: {
      totalSpent: Number(totalSpent.toFixed(2)),
      budgetLimit: Number(budgetLimit.toFixed(2)),
      budgetRemaining: Number(budgetRemaining.toFixed(2)),
      pctUsed: Number(pctUsed.toFixed(4)),
      sharedSpend: Number(sharedSpend.toFixed(2)),
      personalSpend: Number(personalSpend.toFixed(2)),
      expenditureCount: periodExps.length,
      settlementText,
    },
    connection: {
      mode: webAppUrl ? 'google-sheets-live' : 'local-mirror',
      connected: Boolean(webAppUrl),
      spreadsheetId: DEFAULT_SPREADSHEET_ID,
      spreadsheetUrl: DEFAULT_SPREADSHEET_URL,
      webAppUrl,
      lastSyncedAt: new Date().toISOString(),
    },
  };
}
