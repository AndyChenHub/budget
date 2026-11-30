import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  getAppsScriptSource,
  getFullState,
  mutateState,
  testAndSaveWebAppUrl,
} from './sheetsClient.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT || 4000);
const WEB_PORT = Number(process.env.WEB_PORT || 5173);

app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Connected phones/clients for real-time SSE sync
const sseClients = new Map();
let clientCounter = 1;

function getPresenceList() {
  const list = [];
  for (const [, info] of sseClients.entries()) {
    list.push({
      id: info.id,
      member: info.member,
      device: info.device,
      connectedAt: info.connectedAt,
    });
  }
  return list;
}

function broadcastEvent(eventName, data) {
  const payload = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const [, client] of sseClients.entries()) {
    try {
      client.res.write(payload);
    } catch {
      // Ignore closed streams
    }
  }
}

function getLanAddresses() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push({ iface: name, address: net.address });
      }
    }
  }
  // Prefer home Wi-Fi / LAN subnets (192.168.x.x, 10.x.x.x) over virtual adapters (172.16-31.x.x)
  ips.sort((a, b) => {
    const score = (x) =>
      (x.address.startsWith('192.168.') ? 3 : x.address.startsWith('10.') ? 2 : 1) +
      (/wi-?fi|wlan|en0/i.test(x.iface) ? 2 : /vethernet|wsl|docker|hyper-v/i.test(x.iface) ? -3 : 0);
    return score(b) - score(a);
  });
  return ips;
}

// SSE live sync channel for multi-phone instant updates
app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const id = `client-${clientCounter++}`;
  const member = String(req.query.member || 'Alex');
  const device = String(req.query.device || 'Device');
  sseClients.set(id, { id, member, device, connectedAt: new Date().toISOString(), res });

  res.write(`event: connected\ndata: ${JSON.stringify({ id, presence: getPresenceList() })}\n\n`);
  broadcastEvent('presence', { presence: getPresenceList() });

  const heartbeat = setInterval(() => {
    try {
      res.write(`event: ping\ndata: ${Date.now()}\n\n`);
    } catch {
      clearInterval(heartbeat);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    sseClients.delete(id);
    broadcastEvent('presence', { presence: getPresenceList() });
  });
});

app.get('/api/network', (_req, res) => {
  const ips = getLanAddresses();
  const primaryIp = ips[0]?.address || 'localhost';
  res.json({
    ok: true,
    primaryIp,
    webPort: WEB_PORT,
    apiPort: PORT,
    lanUrl: `http://${primaryIp}:${WEB_PORT}`,
    interfaces: ips,
    presence: getPresenceList(),
  });
});

app.get('/api/apps-script', (_req, res) => {
  res.json({ ok: true, code: getAppsScriptSource() });
});

app.get('/api/state', async (req, res) => {
  try {
    const forceRemote = req.query.sync === '1' || req.query.sync === 'true';
    const state = await getFullState({ forceRemote });
    res.json({ ok: true, ...state, presence: getPresenceList() });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/sync', async (_req, res) => {
  try {
    const state = await getFullState({ forceRemote: true });
    broadcastEvent('state', state);
    res.json({ ok: true, ...state, presence: getPresenceList() });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/connect', async (req, res) => {
  try {
    const { webAppUrl } = req.body || {};
    const state = await testAndSaveWebAppUrl(webAppUrl);
    broadcastEvent('state', state);
    res.json({ ok: true, ...state, presence: getPresenceList() });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/transactions', async (req, res) => {
  try {
    const body = req.body || {};
    const amount = Math.abs(Number(body.amount || 0));
    if (!amount || Number.isNaN(amount)) {
      return res.status(400).json({ ok: false, error: 'Amount must be greater than 0' });
    }
    const date = body.date || new Date().toISOString().slice(0, 10);
    const id = body.id || `tx-${Date.now()}`;
    const paidBy = body.paidBy || 'Alex';
    const scope = body.scope || 'Shared';
    const splitMode = body.splitMode || (scope === 'Personal' ? 'Personal' : '50/50');
    const note = body.note || '';
    const status = body.status || 'Completed';

    const payload = { ...body, id, date, amount, paidBy, scope, splitMode, note, status };

    const state = await mutateState('addTransaction', payload, (store) => {
      if (body.type === 'Transfer') {
        const fromAccount = body.fromAccount || body.account;
        const toAccount = body.toAccount;
        if (!fromAccount || !toAccount || fromAccount === toAccount) {
          throw new Error('Transfer requires two different accounts');
        }
        const title = body.title || `${fromAccount} -> ${toAccount}`;
        store.transactions.unshift(
          {
            id: `${id}-in`,
            date,
            title,
            category: 'Transfer',
            type: 'Transfer In',
            account: toAccount,
            amount,
            paidBy,
            scope,
            splitMode,
            note,
            status,
          },
          {
            id: `${id}-out`,
            date,
            title,
            category: 'Transfer',
            type: 'Transfer Out',
            account: fromAccount,
            amount,
            paidBy,
            scope,
            splitMode,
            note,
            status,
          }
        );
      } else {
        const type = body.type === 'Income' ? 'Income' : 'Expense';
        const category = body.category || (type === 'Income' ? 'Salary' : 'Groceries');
        const account = body.account || 'Joint Account';
        const title = body.title || category;
        store.transactions.unshift({
          id,
          date,
          title,
          category,
          type,
          account,
          amount,
          paidBy,
          scope,
          splitMode,
          note,
          status,
        });
      }
    });

    broadcastEvent('state', state);
    res.json({ ok: true, ...state, presence: getPresenceList() });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.delete('/api/transactions/:id', async (req, res) => {
  try {
    const targetId = req.params.id;
    const baseId = targetId.replace(/-(in|out)$/, '');

    const state = await mutateState('deleteTransaction', { id: targetId }, (store) => {
      store.transactions = store.transactions.filter(
        (tx) => tx.id !== targetId && tx.id !== `${baseId}-in` && tx.id !== `${baseId}-out`
      );
    });

    broadcastEvent('state', state);
    res.json({ ok: true, ...state, presence: getPresenceList() });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.put('/api/budgets/limit', async (req, res) => {
  try {
    const { category, limit } = req.body || {};
    const numLimit = Number(limit);
    if (Number.isNaN(numLimit) || numLimit < 0) {
      return res.status(400).json({ ok: false, error: 'Limit must be a valid non-negative number' });
    }

    const state = await mutateState('updateBudgetLimit', { category, limit: numLimit }, (store) => {
      if (!category || category === '__OVERALL__') {
        store.settings.MonthlyOverallLimit = numLimit;
      } else {
        const target = store.budgets.find((b) => b.category.toLowerCase() === String(category).toLowerCase());
        if (!target) throw new Error(`Category not found: ${category}`);
        target.monthlyLimit = numLimit;
      }
    });

    broadcastEvent('state', state);
    res.json({ ok: true, ...state, presence: getPresenceList() });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/budgets', async (req, res) => {
  try {
    const { category, icon = 'tag', bucket = 'Wants', limit = 200, color = '#38BDF8' } = req.body || {};
    const cleanName = String(category || '').trim();
    if (!cleanName) return res.status(400).json({ ok: false, error: 'Category name is required' });

    const state = await mutateState(
      'addCategoryBudget',
      { category: cleanName, icon, bucket, limit: Number(limit), color },
      (store) => {
        if (store.budgets.some((b) => b.category.toLowerCase() === cleanName.toLowerCase())) {
          throw new Error('Category already exists');
        }
        store.budgets.push({
          category: cleanName,
          icon,
          bucket: bucket === 'Needs' ? 'Needs' : 'Wants',
          monthlyLimit: Number(limit),
          color,
        });
      }
    );

    broadcastEvent('state', state);
    res.json({ ok: true, ...state, presence: getPresenceList() });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/accounts', async (req, res) => {
  try {
    const body = req.body || {};
    const name = String(body.name || '').trim();
    if (!name) return res.status(400).json({ ok: false, error: 'Account name is required' });
    const id = body.id || `acc-${Date.now()}`;
    const account = {
      id,
      name,
      categoryGroup: body.categoryGroup || 'Pocket',
      owner: body.owner || 'Shared',
      startingBalance: Number(body.startingBalance || 0),
      currency: body.currency || 'USD',
      accentColor: body.accentColor || '#38BDF8',
      last4: body.last4 || String(Math.floor(1000 + Math.random() * 9000)),
      goalAmount: Number(body.goalAmount || 0),
    };

    const state = await mutateState('addAccount', account, (store) => {
      store.accounts.push(account);
    });

    broadcastEvent('state', state);
    res.json({ ok: true, ...state, presence: getPresenceList() });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.put('/api/members/:id', async (req, res) => {
  try {
    const memberId = req.params.id;
    const { name, monthlyIncome, personalAllowance } = req.body || {};

    const state = await mutateState(
      'updateMember',
      { id: memberId, name, monthlyIncome, personalAllowance },
      (store) => {
        const m = store.members.find((item) => item.id === memberId);
        if (!m) throw new Error('Member not found');
        const oldName = m.name;
        if (name && String(name).trim() && String(name).trim() !== oldName) {
          const nextName = String(name).trim();
          m.name = nextName;
          m.initials = nextName.slice(0, 2).toUpperCase();
          store.transactions.forEach((tx) => {
            if (tx.paidBy === oldName) tx.paidBy = nextName;
          });
          store.accounts.forEach((acc) => {
            if (acc.owner === oldName) acc.owner = nextName;
          });
          store.settings.HouseholdName = store.members.map((x) => x.name).join(' & ');
        }
        if (monthlyIncome !== undefined) m.monthlyIncome = Number(monthlyIncome);
        if (personalAllowance !== undefined) m.personalAllowance = Number(personalAllowance);
      }
    );

    broadcastEvent('state', state);
    res.json({ ok: true, ...state, presence: getPresenceList() });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.put('/api/settings', async (req, res) => {
  try {
    const updates = req.body?.settings || req.body || {};
    const state = await mutateState('updateSettings', { settings: updates }, (store) => {
      Object.assign(store.settings, updates);
    });

    broadcastEvent('state', state);
    res.json({ ok: true, ...state, presence: getPresenceList() });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// Serve built frontend in production if dist/ exists
const distDir = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, '0.0.0.0', () => {
  const ips = getLanAddresses();
  const primary = ips[0]?.address || 'localhost';
  console.log(`Revolut Budget OS API listening on http://localhost:${PORT} (LAN: http://${primary}:${PORT})`);
});
