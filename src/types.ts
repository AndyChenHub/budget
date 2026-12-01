export type SplitMode = 'equal' | 'amount' | 'percent' | 'shares' | 'full';

export interface AppSettings {
  Currency: string;
  CurrencySymbol: string;
  MonthlyBudgetLimit: number;
  ActiveMonthStart: string;
  ActiveMonthEnd: string;
  SplitRule: '50/50' | 'Proportional' | 'Custom' | string;
  DefaultSplitP1Pct?: number;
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
  trueShare: number;
  netSettlement: number;
  initials: string;
  accentColor: string;
}

export interface CategoryItem {
  id: string;
  kind: 'Main' | 'Sub';
  fullPath: string; // e.g., "Expenditure" or "Expenditure.Travel"
  mainCategory: string;
  subcategory: string; // "" for Main, "Travel" for Sub
  monthlyLimit: number;
  color: string;
  icon: string;
  person1Spent: number;
  person2Spent: number;
  sharedSpent: number;
  totalSpent: number;
  remaining: number;
  pctUsed: number;
  status: 'On Track' | 'Near Limit' | 'Over Budget' | 'No Limit' | string;
  txCount: number;
}

export interface Expenditure {
  id: string;
  date: string;
  title: string;
  fullPath: string; // e.g., "Expenditure.Travel"
  mainCategory: string;
  subcategory: string;
  amount: number;
  paidBy: string;
  scope: 'Shared' | 'Personal' | string;
  splitMode?: SplitMode;
  splits?: Record<string, number>; // Exact $ share per member name
  splitValues?: Record<string, number>; // Optional % or share counts for editing
  note: string;
}

export interface Summary {
  totalSpent: number;
  budgetLimit: number;
  budgetRemaining: number;
  pctUsed: number;
  sharedSpend: number;
  personalSpend: number;
  expenditureCount: number;
  settlementText: string;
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
  categories: CategoryItem[];
  expenditures: Expenditure[];
  summary: Summary;
  connection: ConnectionInfo;
  presence?: PresenceClient[];
}

export type ActiveTab = 'home' | 'breakdown' | 'categories' | 'sheets';
export type Perspective = 'all' | string;

export interface UpdateStatus {
  mode: 'git-server' | 'ios-ipa';
  repo: string;
  branch?: string;
  currentVersion: string;
  currentBuild: string;
  currentSha: string;
  currentCommitMessage?: string;
  latestBuild?: string | null;
  latestSha?: string | null;
  latestCommitMessage?: string | null;
  latestDate?: string | null;
  ipaSizeBytes?: number | null;
  commitsBehind: number;
  pendingCommits: string[];
  dirty?: boolean;
  updateAvailable: boolean;
  fetchError?: string | null;
  ipaDownloadUrl: string;
  altstoreSourceUrl: string;
  releasesUrl: string;
  checkedAt: string;
}

export interface UpdateApplyResult {
  ok: boolean;
  alreadyUpToDate: boolean;
  previousSha: string;
  newSha: string;
  commitsPulled: number;
  commits: string[];
  depsInstalled: boolean;
  rebuilt: boolean;
  stashed?: boolean;
  message: string;
}
