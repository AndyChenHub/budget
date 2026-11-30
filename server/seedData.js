export const DEFAULT_SPREADSHEET_ID = '1rfRU2vSCe7pQ5n2-JiXmTYZutVyJETvT5po_a_gMIXk';
export const DEFAULT_SPREADSHEET_URL =
  'https://docs.google.com/spreadsheets/d/1rfRU2vSCe7pQ5n2-JiXmTYZutVyJETvT5po_a_gMIXk/edit';

export function createInitialStore() {
  return {
    settings: {
      Currency: 'USD',
      CurrencySymbol: '$',
      MonthlyOverallLimit: 4200,
      ActiveMonthStart: '2026-11-01',
      ActiveMonthEnd: '2026-11-30',
      CardTheme: 'space-grey',
      AppName: 'Revolut Budget',
      SplitRule: '50/50',
      HouseholdName: 'Alex & Sam',
      PairCode: 'REV-2026',
    },
    members: [
      {
        id: 'mem-1',
        name: 'Alex',
        role: 'Partner 1',
        monthlyIncome: 5400,
        personalAllowance: 750,
        initials: 'AL',
        accentColor: '#38BDF8',
      },
      {
        id: 'mem-2',
        name: 'Sam',
        role: 'Partner 2',
        monthlyIncome: 4200,
        personalAllowance: 750,
        initials: 'SM',
        accentColor: '#C084FC',
      },
    ],
    accounts: [
      {
        id: 'acc-joint',
        name: 'Joint Account',
        categoryGroup: 'Cash',
        owner: 'Shared',
        startingBalance: 3600,
        currency: 'USD',
        accentColor: '#38BDF8',
        last4: '7300',
        goalAmount: 0,
      },
      {
        id: 'acc-alex',
        name: 'Alex Everyday',
        categoryGroup: 'Cash',
        owner: 'Alex',
        startingBalance: 1950,
        currency: 'USD',
        accentColor: '#60A5FA',
        last4: '4821',
        goalAmount: 0,
      },
      {
        id: 'acc-sam',
        name: 'Sam Everyday',
        categoryGroup: 'Cash',
        owner: 'Sam',
        startingBalance: 1720,
        currency: 'USD',
        accentColor: '#C084FC',
        last4: '5519',
        goalAmount: 0,
      },
      {
        id: 'acc-vault',
        name: 'Emergency Pocket',
        categoryGroup: 'Pocket',
        owner: 'Shared',
        startingBalance: 6200,
        currency: 'USD',
        accentColor: '#34D399',
        last4: '9012',
        goalAmount: 12000,
      },
      {
        id: 'acc-travel',
        name: 'Japan Trip Pocket',
        categoryGroup: 'Pocket',
        owner: 'Shared',
        startingBalance: 1800,
        currency: 'USD',
        accentColor: '#FB923C',
        last4: '3319',
        goalAmount: 4000,
      },
      {
        id: 'acc-invest',
        name: 'Joint Index ETFs',
        categoryGroup: 'Invest',
        owner: 'Shared',
        startingBalance: 7400,
        currency: 'USD',
        accentColor: '#818CF8',
        last4: '6104',
        goalAmount: 0,
      },
      {
        id: 'acc-credit',
        name: 'Shared Credit Card',
        categoryGroup: 'Liability',
        owner: 'Shared',
        startingBalance: 420,
        currency: 'USD',
        accentColor: '#F43F5E',
        last4: '9942',
        goalAmount: 0,
      },
    ],
    budgets: [
      { category: 'Housing & Bills', icon: 'home', bucket: 'Needs', monthlyLimit: 1550, color: '#818CF8' },
      { category: 'Groceries', icon: 'shopping-bag', bucket: 'Needs', monthlyLimit: 800, color: '#38BDF8' },
      { category: 'Dining & Coffee', icon: 'coffee', bucket: 'Wants', monthlyLimit: 450, color: '#FB923C' },
      { category: 'Transport', icon: 'car', bucket: 'Needs', monthlyLimit: 260, color: '#34D399' },
      { category: 'Shopping', icon: 'tag', bucket: 'Wants', monthlyLimit: 400, color: '#C084FC' },
      { category: 'Subscriptions', icon: 'sparkles', bucket: 'Wants', monthlyLimit: 200, color: '#F472B6' },
      { category: 'Health & Fitness', icon: 'heart', bucket: 'Needs', monthlyLimit: 240, color: '#2DD4BF' },
      { category: 'Entertainment', icon: 'film', bucket: 'Wants', monthlyLimit: 300, color: '#FBBF24' },
    ],
    transactions: [
      { id: 'tx-001', date: '2026-11-01', title: 'Alex Monthly Salary', category: 'Salary', type: 'Income', account: 'Joint Account', amount: 5400, paidBy: 'Alex', scope: 'Shared', splitMode: '50/50', note: 'Primary payroll deposit', status: 'Completed' },
      { id: 'tx-002', date: '2026-11-01', title: 'Sam Monthly Salary', category: 'Salary', type: 'Income', account: 'Joint Account', amount: 4200, paidBy: 'Sam', scope: 'Shared', splitMode: '50/50', note: 'Primary payroll deposit', status: 'Completed' },
      { id: 'tx-003', date: '2026-11-02', title: 'City Loft Rent', category: 'Housing & Bills', type: 'Expense', account: 'Joint Account', amount: 1380, paidBy: 'Alex', scope: 'Shared', splitMode: '50/50', note: 'Monthly apartment rent', status: 'Completed' },
      { id: 'tx-004', date: '2026-11-03', title: 'Fiber & Electricity', category: 'Housing & Bills', type: 'Expense', account: 'Sam Everyday', amount: 142, paidBy: 'Sam', scope: 'Shared', splitMode: '50/50', note: 'Monthly utilities & gigabit fiber', status: 'Completed' },
      { id: 'tx-005', date: '2026-11-05', title: 'Woolworths Market', category: 'Groceries', type: 'Expense', account: 'Alex Everyday', amount: 184.5, paidBy: 'Alex', scope: 'Shared', splitMode: '50/50', note: 'Weekly household groceries', status: 'Completed' },
      { id: 'tx-006', date: '2026-11-07', title: 'Spotify Duo & iCloud+', category: 'Subscriptions', type: 'Expense', account: 'Sam Everyday', amount: 34.99, paidBy: 'Sam', scope: 'Shared', splitMode: '50/50', note: 'Shared digital subscriptions', status: 'Completed' },
      { id: 'tx-007', date: '2026-11-08', title: 'Blue Bottle Coffee', category: 'Dining & Coffee', type: 'Expense', account: 'Alex Everyday', amount: 16.5, paidBy: 'Alex', scope: 'Personal', splitMode: 'Personal', note: 'Morning flat white & croissant', status: 'Completed' },
      { id: 'tx-008', date: '2026-11-09', title: 'Pilates Studio Pack', category: 'Health & Fitness', type: 'Expense', account: 'Sam Everyday', amount: 95, paidBy: 'Sam', scope: 'Personal', splitMode: 'Personal', note: 'Monthly studio pass', status: 'Completed' },
      { id: 'tx-009', date: '2026-11-10', title: 'Joint Account -> Japan Trip Pocket', category: 'Transfer', type: 'Transfer Out', account: 'Joint Account', amount: 600, paidBy: 'Alex', scope: 'Shared', splitMode: '50/50', note: 'Auto-save holiday pocket', status: 'Completed' },
      { id: 'tx-010', date: '2026-11-10', title: 'Joint Account -> Japan Trip Pocket', category: 'Transfer', type: 'Transfer In', account: 'Japan Trip Pocket', amount: 600, paidBy: 'Alex', scope: 'Shared', splitMode: '50/50', note: 'Auto-save holiday pocket', status: 'Completed' },
      { id: 'tx-011', date: '2026-11-11', title: 'Metro Rail Pass', category: 'Transport', type: 'Expense', account: 'Alex Everyday', amount: 68, paidBy: 'Alex', scope: 'Personal', splitMode: 'Personal', note: 'Commuter transit card', status: 'Completed' },
      { id: 'tx-012', date: '2026-11-12', title: 'Equinox Fitness', category: 'Health & Fitness', type: 'Expense', account: 'Alex Everyday', amount: 125, paidBy: 'Alex', scope: 'Personal', splitMode: 'Personal', note: 'Gym membership', status: 'Completed' },
      { id: 'tx-013', date: '2026-11-13', title: "Trader Joe's", category: 'Groceries', type: 'Expense', account: 'Sam Everyday', amount: 215.4, paidBy: 'Sam', scope: 'Shared', splitMode: '50/50', note: 'Mid-month pantry & fresh produce', status: 'Completed' },
      { id: 'tx-014', date: '2026-11-15', title: 'Design Advisory', category: 'Freelance', type: 'Income', account: 'Alex Everyday', amount: 650, paidBy: 'Alex', scope: 'Personal', splitMode: 'Personal', note: 'Weekend design sprint', status: 'Completed' },
      { id: 'tx-015', date: '2026-11-16', title: 'Nobu Date Night', category: 'Dining & Coffee', type: 'Expense', account: 'Shared Credit Card', amount: 176, paidBy: 'Alex', scope: 'Shared', splitMode: '50/50', note: 'Anniversary dinner', status: 'Completed' },
      { id: 'tx-016', date: '2026-11-17', title: 'Matcha & Bakery', category: 'Dining & Coffee', type: 'Expense', account: 'Sam Everyday', amount: 22.8, paidBy: 'Sam', scope: 'Personal', splitMode: 'Personal', note: 'Afternoon catch-up', status: 'Completed' },
      { id: 'tx-017', date: '2026-11-18', title: 'Uniqlo Essentials', category: 'Shopping', type: 'Expense', account: 'Sam Everyday', amount: 148, paidBy: 'Sam', scope: 'Personal', splitMode: 'Personal', note: 'Winter knitwear', status: 'Completed' },
      { id: 'tx-018', date: '2026-11-19', title: 'Joint Account -> Joint Index ETFs', category: 'Transfer', type: 'Transfer Out', account: 'Joint Account', amount: 800, paidBy: 'Sam', scope: 'Shared', splitMode: '50/50', note: 'Monthly DCA investment', status: 'Completed' },
      { id: 'tx-019', date: '2026-11-19', title: 'Joint Account -> Joint Index ETFs', category: 'Transfer', type: 'Transfer In', account: 'Joint Index ETFs', amount: 800, paidBy: 'Sam', scope: 'Shared', splitMode: '50/50', note: 'Monthly DCA investment', status: 'Completed' },
      { id: 'tx-020', date: '2026-11-20', title: 'AI & Cloud Tools', category: 'Subscriptions', type: 'Expense', account: 'Shared Credit Card', amount: 68, paidBy: 'Alex', scope: 'Personal', splitMode: 'Personal', note: 'Dev & AI subscriptions', status: 'Completed' },
      { id: 'tx-021', date: '2026-11-22', title: 'Uber Airport Ride', category: 'Transport', type: 'Expense', account: 'Sam Everyday', amount: 74.2, paidBy: 'Sam', scope: 'Shared', splitMode: '50/50', note: 'Shared airport transfer', status: 'Completed' },
      { id: 'tx-022', date: '2026-11-24', title: 'IMAX Cinema & Snacks', category: 'Entertainment', type: 'Expense', account: 'Sam Everyday', amount: 88, paidBy: 'Sam', scope: 'Shared', splitMode: '50/50', note: 'Weekend movie date', status: 'Completed' },
      { id: 'tx-023', date: '2026-11-26', title: 'Whole Foods Market', category: 'Groceries', type: 'Expense', account: 'Alex Everyday', amount: 228.8, paidBy: 'Alex', scope: 'Shared', splitMode: '50/50', note: 'Hosting & weekly groceries', status: 'Completed' },
      { id: 'tx-024', date: '2026-11-27', title: 'Ramen & Gyoza', category: 'Dining & Coffee', type: 'Expense', account: 'Sam Everyday', amount: 64.5, paidBy: 'Sam', scope: 'Shared', splitMode: '50/50', note: 'Friday night dinner', status: 'Completed' },
      { id: 'tx-025', date: '2026-11-28', title: 'Apple USB-C Dock', category: 'Shopping', type: 'Expense', account: 'Shared Credit Card', amount: 119, paidBy: 'Alex', scope: 'Personal', splitMode: 'Personal', note: 'Desk upgrade', status: 'Completed' },
      { id: 'tx-026', date: '2026-11-29', title: 'Concert Tickets', category: 'Entertainment', type: 'Expense', account: 'Alex Everyday', amount: 136, paidBy: 'Alex', scope: 'Shared', splitMode: '50/50', note: 'Live show for two', status: 'Completed' },
    ],
  };
}

function getMonthEnd(startDateStr) {
  const [y, m] = String(startDateStr || '2026-11-01').split('-').map(Number);
  const lastDay = new Date(Date.UTC(y || 2026, m || 11, 0));
  return lastDay.toISOString().slice(0, 10);
}

/**
 * Computes exact formula parity with the 7-tab Revolut Budget OS Google Sheet.
 */
export function computeSheetState(rawStore) {
  const settings = { ...rawStore.settings };
  settings.ActiveMonthEnd = getMonthEnd(settings.ActiveMonthStart);
  const start = settings.ActiveMonthStart;
  const end = settings.ActiveMonthEnd;
  const symbol = settings.CurrencySymbol || '$';

  const txs = [...(rawStore.transactions || [])].sort((a, b) =>
    String(b.date).localeCompare(String(a.date))
  );

  const inPeriod = (tx) => tx.date >= start && tx.date <= end;
  const periodTxs = txs.filter(inPeriod);

  // 1. Accounts (live SUMIFS parity)
  const accounts = (rawStore.accounts || []).map((acc) => {
    let netActivity = 0;
    for (const tx of txs) {
      if (tx.account !== acc.name) continue;
      if (acc.categoryGroup === 'Liability') {
        if (tx.type === 'Expense') netActivity += tx.amount;
        if (tx.type === 'Transfer In') netActivity -= tx.amount;
      } else {
        if (tx.type === 'Income' || tx.type === 'Transfer In') netActivity += tx.amount;
        if (tx.type === 'Expense' || tx.type === 'Transfer Out') netActivity -= tx.amount;
      }
    }
    const currentBalance = Number((acc.startingBalance + netActivity).toFixed(2));
    return {
      ...acc,
      netActivity: Number(netActivity.toFixed(2)),
      currentBalance,
    };
  });

  // 2. Members (per-person expenditure + fair-share settlement)
  const rawMembers = rawStore.members || [];
  const totalMemberIncome = rawMembers.reduce((s, m) => s + Number(m.monthlyIncome || 0), 0);
  const totalSharedExpense = periodTxs
    .filter((tx) => tx.type === 'Expense' && tx.scope === 'Shared')
    .reduce((s, tx) => s + Number(tx.amount || 0), 0);

  const members = rawMembers.map((m) => {
    const splitWeight =
      settings.SplitRule === 'Proportional' && totalMemberIncome > 0
        ? Number(m.monthlyIncome || 0) / totalMemberIncome
        : rawMembers.length > 0
        ? 1 / rawMembers.length
        : 0.5;
    const totalPaid = periodTxs
      .filter((tx) => tx.type === 'Expense' && tx.paidBy === m.name)
      .reduce((s, tx) => s + Number(tx.amount || 0), 0);
    const personalSpend = periodTxs
      .filter((tx) => tx.type === 'Expense' && tx.paidBy === m.name && tx.scope === 'Personal')
      .reduce((s, tx) => s + Number(tx.amount || 0), 0);
    const sharedPaid = periodTxs
      .filter((tx) => tx.type === 'Expense' && tx.paidBy === m.name && tx.scope === 'Shared')
      .reduce((s, tx) => s + Number(tx.amount || 0), 0);
    const fairShare = totalSharedExpense * splitWeight;
    const netSettlement = sharedPaid - fairShare;

    return {
      ...m,
      splitWeight: Number(splitWeight.toFixed(4)),
      totalPaid: Number(totalPaid.toFixed(2)),
      personalSpend: Number(personalSpend.toFixed(2)),
      sharedPaid: Number(sharedPaid.toFixed(2)),
      fairShare: Number(fairShare.toFixed(2)),
      netSettlement: Number(netSettlement.toFixed(2)),
    };
  });

  const p1Name = members[0]?.name || 'Alex';
  const p2Name = members[1]?.name || 'Sam';

  // 3. Budgets (category × person breakdown)
  const budgets = (rawStore.budgets || []).map((b) => {
    const catExpenses = periodTxs.filter((tx) => tx.type === 'Expense' && tx.category === b.category);
    const person1Spent = catExpenses
      .filter((tx) => tx.paidBy === p1Name)
      .reduce((s, tx) => s + Number(tx.amount || 0), 0);
    const person2Spent = catExpenses
      .filter((tx) => tx.paidBy === p2Name)
      .reduce((s, tx) => s + Number(tx.amount || 0), 0);
    const sharedSpent = catExpenses
      .filter((tx) => tx.scope === 'Shared')
      .reduce((s, tx) => s + Number(tx.amount || 0), 0);
    const spent = catExpenses.reduce((s, tx) => s + Number(tx.amount || 0), 0);
    const limit = Number(b.monthlyLimit || 0);
    const remaining = limit - spent;
    const pctUsed = limit > 0 ? spent / limit : 0;
    const status =
      limit === 0
        ? 'No Limit'
        : spent > limit
        ? 'Over Budget'
        : spent >= limit * 0.85
        ? 'Near Limit'
        : 'On Track';

    return {
      ...b,
      person1Spent: Number(person1Spent.toFixed(2)),
      person2Spent: Number(person2Spent.toFixed(2)),
      sharedSpent: Number(sharedSpent.toFixed(2)),
      spent: Number(spent.toFixed(2)),
      remaining: Number(remaining.toFixed(2)),
      pctUsed: Number(pctUsed.toFixed(4)),
      status,
    };
  });

  // 4. Dashboard KPIs
  const totalAssets = accounts
    .filter((a) => a.categoryGroup !== 'Liability')
    .reduce((s, a) => s + a.currentBalance, 0);
  const totalLiabilities = accounts
    .filter((a) => a.categoryGroup === 'Liability')
    .reduce((s, a) => s + a.currentBalance, 0);
  const monthlyIncome = periodTxs
    .filter((tx) => tx.type === 'Income')
    .reduce((s, tx) => s + Number(tx.amount || 0), 0);
  const monthlySpending = periodTxs
    .filter((tx) => tx.type === 'Expense')
    .reduce((s, tx) => s + Number(tx.amount || 0), 0);
  const netCashFlow = monthlyIncome - monthlySpending;
  const savingsRate = monthlyIncome > 0 ? netCashFlow / monthlyIncome : 0;

  const summary = {
    totalAssets: Number(totalAssets.toFixed(2)),
    totalLiabilities: Number(totalLiabilities.toFixed(2)),
    netWorth: Number((totalAssets - totalLiabilities).toFixed(2)),
    monthlyIncome: Number(monthlyIncome.toFixed(2)),
    monthlySpending: Number(monthlySpending.toFixed(2)),
    netCashFlow: Number(netCashFlow.toFixed(2)),
    budgetLimit: Number(settings.MonthlyOverallLimit || 0),
    savingsRate: Number(savingsRate.toFixed(4)),
  };

  // 5. 50/30/20 Breakdown + Settlement Text
  const needsActual = budgets
    .filter((b) => b.bucket === 'Needs')
    .reduce((s, b) => s + b.spent, 0);
  const wantsActual = budgets
    .filter((b) => b.bucket === 'Wants')
    .reduce((s, b) => s + b.spent, 0);
  const savingsActual = Math.max(0, netCashFlow);

  const rule503020 = [
    {
      label: 'Needs (Essentials & Bills)',
      bucket: 'Needs',
      targetPct: 0.5,
      targetAmount: Number((monthlyIncome * 0.5).toFixed(2)),
      actualAmount: Number(needsActual.toFixed(2)),
      actualPct: monthlyIncome > 0 ? Number((needsActual / monthlyIncome).toFixed(4)) : 0,
      variance: Number((monthlyIncome * 0.5 - needsActual).toFixed(2)),
      status: needsActual <= monthlyIncome * 0.5 ? 'On Track' : 'Over Target',
    },
    {
      label: 'Wants (Lifestyle & Fun)',
      bucket: 'Wants',
      targetPct: 0.3,
      targetAmount: Number((monthlyIncome * 0.3).toFixed(2)),
      actualAmount: Number(wantsActual.toFixed(2)),
      actualPct: monthlyIncome > 0 ? Number((wantsActual / monthlyIncome).toFixed(4)) : 0,
      variance: Number((monthlyIncome * 0.3 - wantsActual).toFixed(2)),
      status: wantsActual <= monthlyIncome * 0.3 ? 'On Track' : 'Over Target',
    },
    {
      label: 'Savings & Investing',
      bucket: 'Savings',
      targetPct: 0.2,
      targetAmount: Number((monthlyIncome * 0.2).toFixed(2)),
      actualAmount: Number(savingsActual.toFixed(2)),
      actualPct: monthlyIncome > 0 ? Number((savingsActual / monthlyIncome).toFixed(4)) : 0,
      variance: Number((savingsActual - monthlyIncome * 0.2).toFixed(2)),
      status: savingsActual >= monthlyIncome * 0.2 ? 'Ahead of Goal' : 'Below Goal',
    },
  ];

  let settlementText = 'All settled up!';
  if (members.length >= 2) {
    const diff = members[0].netSettlement;
    if (diff > 0.01) {
      settlementText = `${members[1].name} owes ${members[0].name} ${symbol}${diff.toFixed(2)}`;
    } else if (diff < -0.01) {
      settlementText = `${members[0].name} owes ${members[1].name} ${symbol}${Math.abs(diff).toFixed(2)}`;
    }
  }

  return {
    settings,
    members,
    accounts,
    budgets,
    transactions: txs,
    summary,
    breakdown: {
      rule503020,
      settlementText,
      totalSharedExpense: Number(totalSharedExpense.toFixed(2)),
    },
  };
}
