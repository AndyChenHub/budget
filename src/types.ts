export interface AppSettings {
  Currency: string;
  CurrencySymbol: string;
  MonthlyOverallLimit: number;
  ActiveMonthStart: string;
  ActiveMonthEnd: string;
  CardTheme: 'space-grey' | 'rose' | 'lavender' | 'midnight' | string;
  AppName: string;
  SplitRule: '50/50' | 'Proportional' | string;
  HouseholdName: string;
  PairCode: string;
}

export interface Member {
  id: string;
  name: string;
  role: string;
  monthlyIncome: number;
  splitWeight: number;
  personalAllowance: number;
  totalPaid: number;
  personalSpend: number;
  sharedPaid: number;
  fairShare: number;
  netSettlement: number;
  initials: string;
  accentColor: string;
}

export interface Account {
  id: string;
  name: string;
  categoryGroup: 'Cash' | 'Pocket' | 'Invest' | 'Crypto' | 'Liability' | string;
  owner: string;
  startingBalance: number;
  netActivity: number;
  currentBalance: number;
  currency: string;
  accentColor: string;
  last4: string;
  goalAmount: number;
}

export interface Budget {
  category: string;
  icon: string;
  bucket: 'Needs' | 'Wants' | string;
  monthlyLimit: number;
  person1Spent: number;
  person2Spent: number;
  sharedSpent?: number;
  spent: number;
  remaining: number;
  pctUsed: number;
  status: 'On Track' | 'Near Limit' | 'Over Budget' | 'No Limit' | string;
  color: string;
}

export interface Transaction {
  id: string;
  date: string;
  title: string;
  category: string;
  type: 'Expense' | 'Income' | 'Transfer Out' | 'Transfer In' | string;
  account: string;
  amount: number;
  paidBy: string;
  scope: 'Shared' | 'Personal' | string;
  splitMode: string;
  note: string;
  status: string;
}

export interface Summary {
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  monthlyIncome: number;
  monthlySpending: number;
  netCashFlow: number;
  budgetLimit: number;
  savingsRate: number;
}

export interface Rule503020Item {
  label: string;
  bucket?: string;
  targetPct: number;
  targetAmount: number;
  actualAmount: number;
  actualPct: number;
  variance: number;
  status: string;
}

export interface Breakdown {
  rule503020: Rule503020Item[];
  settlementText: string;
  totalSharedExpense?: number;
}

export interface ConnectionInfo {
  mode: 'google-sheets-live' | 'local-mirror';
  connected: boolean;
  syncedRemote?: boolean;
  syncError?: string | null;
  spreadsheetId: string;
  spreadsheetUrl: string;
  webAppUrl: string;
  lastSyncedAt: string;
}

export interface PresenceClient {
  id: string;
  member: string;
  device: string;
  connectedAt: string;
}

export interface NetworkInfo {
  primaryIp: string;
  webPort: number;
  apiPort: number;
  lanUrl: string;
  interfaces: { iface: string; address: string }[];
  presence: PresenceClient[];
}

export interface AppState {
  settings: AppSettings;
  members: Member[];
  accounts: Account[];
  budgets: Budget[];
  transactions: Transaction[];
  summary: Summary;
  breakdown: Breakdown;
  connection: ConnectionInfo;
  presence?: PresenceClient[];
}

export type ActiveTab = 'home' | 'analytics' | 'cards' | 'sheets';
export type Perspective = 'all' | string; // 'all' or member name
