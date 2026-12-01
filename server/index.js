import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { normalizeExpenditureSplit, resolveCategoryLink } from './seedData.js';

const execFileAsync = promisify(execFile);
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GITHUB_REPO = process.env.GITHUB_REPO || 'AndyChenHub/budget';
const IPA_DOWNLOAD_URL = `https://github.com/${GITHUB_REPO}/releases/download/ipa-latest/RevolutBudget.ipa`;
const ALTSTORE_SOURCE_URL = `https://github.com/${GITHUB_REPO}/releases/download/ipa-latest/altstore-source.json`;
const RELEASES_URL = `https://github.com/${GITHUB_REPO}/releases`;
let updateInProgress = false;

async function runGit(args, timeout = 20000) {
  const { stdout } = await execFileAsync('git', args, { cwd: REPO_ROOT, timeout });
  return stdout.trim();
}

async function runNpm(args, timeout = 120000) {
  const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const { stdout } = await execFileAsync(npmBin, args, {
    cwd: REPO_ROOT,
    timeout,
    shell: process.platform === 'win32',
  });
  return stdout.trim();
}

async function fetchLatestGitHubReleaseMeta() {
  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/tags/ipa-latest`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'RevolutBudgetOS' },
    });
    if (!res.ok) return null;
    const rel = await res.json();
    const ipaAsset = (rel.assets || []).find((a) => a.name === 'RevolutBudget.ipa');
    const buildMatch = String(rel.body || '').match(/Build #(\d+)/i);
    return {
      latestBuild: buildMatch ? buildMatch[1] : null,
      latestDate: ipaAsset?.updated_at || rel.published_at || null,
      ipaSizeBytes: ipaAsset?.size || null,
      ipaDownloadUrl: ipaAsset?.browser_download_url || IPA_DOWNLOAD_URL,
    };
  } catch {
    return null;
  }
}
import {
  getAppsScriptSource,
  getFullState,
  loadRawStore,
  mutateState,
  testAndSaveWebAppUrl,
} from './sheetsClient.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT || 4000);
const WEB_PORT = Number(process.env.WEB_PORT || 5173);

app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Connected phones/devices for real-time SSE sync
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
      // ignore closed stream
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
  ips.sort((a, b) => {
    const score = (x) =>
      (x.address.startsWith('192.168.') ? 3 : x.address.startsWith('10.') ? 2 : 1) +
      (/wi-?fi|wlan|en0/i.test(x.iface) ? 2 : /vethernet|wsl|docker|hyper-v/i.test(x.iface) ? -3 : 0);
    return score(b) - score(a);
  });
  return ips;
}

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

// --- EXPENDITURES CRUD ---
app.post('/api/expenditures', async (req, res) => {
  try {
    const body = req.body || {};
    const amount = Math.abs(Number(body.amount || 0));
    if (!amount || Number.isNaN(amount)) {
      return res.status(400).json({ ok: false, error: 'Amount must be greater than 0' });
    }
    const current = loadRawStore();
    const resolved = body.mainCategory
      ? {
          mainCategory: String(body.mainCategory).trim(),
          subcategory: String(body.subcategory || '').trim(),
          fullPath: body.subcategory
            ? `${String(body.mainCategory).trim()}.${String(body.subcategory).trim()}`
            : String(body.mainCategory).trim(),
        }
      : resolveCategoryLink(current.categories, body.categoryLink || body.fullPath);

    const id = body.id || `exp-${Date.now()}`;
    const date = body.date || new Date().toISOString().slice(0, 10);
    const title = String(body.title || resolved.subcategory || resolved.mainCategory).trim();
    const paidBy = String(body.paidBy || current.members[0]?.name || 'Alex').trim();
    const scope = body.scope === 'Personal' ? 'Personal' : 'Shared';
    const note = String(body.note || '').trim();

    const item = normalizeExpenditureSplit(
      {
        id,
        date,
        title,
        fullPath: resolved.fullPath,
        mainCategory: resolved.mainCategory,
        subcategory: resolved.subcategory,
        amount,
        paidBy,
        scope,
        splitMode: body.splitMode,
        splits: body.splits,
        splitValues: body.splitValues,
        note,
      },
      current.members
    );

    const p1Name = current.members[0]?.name || 'Alex';
    const p2Name = current.members[1]?.name || 'Sam';
    const remotePayload = {
      ...item,
      person1Share: item.splits?.[p1Name] ?? 0,
      person2Share: item.splits?.[p2Name] ?? 0,
    };

    const state = await mutateState('addExpenditure', remotePayload, (store) => {
      store.expenditures.unshift(item);
    });

    broadcastEvent('state', state);
    res.json({ ok: true, ...state, presence: getPresenceList() });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.put('/api/expenditures/:id', async (req, res) => {
  try {
    const targetId = req.params.id;
    const body = req.body || {};
    const current = loadRawStore();
    const existing = current.expenditures.find((e) => e.id === targetId);
    if (!existing) return res.status(404).json({ ok: false, error: 'Expenditure not found' });

    const amount = body.amount !== undefined ? Math.abs(Number(body.amount)) : existing.amount;
    if (!amount || Number.isNaN(amount)) {
      return res.status(400).json({ ok: false, error: 'Amount must be greater than 0' });
    }

    const resolved =
      body.mainCategory !== undefined
        ? {
            mainCategory: String(body.mainCategory).trim(),
            subcategory: String(body.subcategory || '').trim(),
            fullPath: body.subcategory
              ? `${String(body.mainCategory).trim()}.${String(body.subcategory).trim()}`
              : String(body.mainCategory).trim(),
          }
        : body.categoryLink || body.fullPath
        ? resolveCategoryLink(current.categories, body.categoryLink || body.fullPath)
        : {
            fullPath: existing.fullPath,
            mainCategory: existing.mainCategory,
            subcategory: existing.subcategory,
          };

    const updated = normalizeExpenditureSplit(
      {
        id: targetId,
        date: body.date ?? existing.date,
        title: String(body.title ?? existing.title).trim() || resolved.subcategory || resolved.mainCategory,
        fullPath: resolved.fullPath,
        mainCategory: resolved.mainCategory,
        subcategory: resolved.subcategory,
        amount,
        paidBy: String(body.paidBy ?? existing.paidBy).trim(),
        scope: (body.scope ?? existing.scope) === 'Personal' ? 'Personal' : 'Shared',
        splitMode: body.splitMode ?? existing.splitMode,
        splits: body.splits !== undefined ? body.splits : existing.splits,
        splitValues: body.splitValues !== undefined ? body.splitValues : existing.splitValues,
        note: String(body.note ?? existing.note).trim(),
      },
      current.members
    );

    const p1Name = current.members[0]?.name || 'Alex';
    const p2Name = current.members[1]?.name || 'Sam';
    const remotePayload = {
      ...updated,
      person1Share: updated.splits?.[p1Name] ?? 0,
      person2Share: updated.splits?.[p2Name] ?? 0,
    };

    const state = await mutateState('updateExpenditure', remotePayload, (store) => {
      const idx = store.expenditures.findIndex((e) => e.id === targetId);
      if (idx !== -1) store.expenditures[idx] = updated;
    });

    broadcastEvent('state', state);
    res.json({ ok: true, ...state, presence: getPresenceList() });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.delete('/api/expenditures/:id', async (req, res) => {
  try {
    const targetId = req.params.id;
    const state = await mutateState('deleteExpenditure', { id: targetId }, (store) => {
      store.expenditures = store.expenditures.filter((e) => e.id !== targetId);
    });
    broadcastEvent('state', state);
    res.json({ ok: true, ...state, presence: getPresenceList() });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// --- CATEGORIES & SUBCATEGORIES CRUD ---
app.post('/api/categories', async (req, res) => {
  try {
    const body = req.body || {};
    const kind = body.kind === 'Sub' ? 'Sub' : 'Main';
    const mainCategory = String(body.mainCategory || '').trim();
    const subcategory = kind === 'Sub' ? String(body.subcategory || '').trim() : '';
    if (!mainCategory) return res.status(400).json({ ok: false, error: 'Main category name is required' });
    if (kind === 'Sub' && !subcategory) {
      return res.status(400).json({ ok: false, error: 'Subcategory name is required' });
    }
    const fullPath = kind === 'Sub' ? `${mainCategory}.${subcategory}` : mainCategory;
    const id = body.id || `${kind === 'Sub' ? 'sub' : 'cat'}-${Date.now()}`;
    const item = {
      id,
      kind,
      fullPath,
      mainCategory,
      subcategory,
      monthlyLimit: Math.max(0, Number(body.monthlyLimit || 0)),
      color: body.color || '#38BDF8',
      icon: body.icon || 'tag',
    };

    const state = await mutateState('addCategory', item, (store) => {
      if (store.categories.some((c) => c.fullPath.toLowerCase() === fullPath.toLowerCase())) {
        throw new Error(`"${fullPath}" already exists`);
      }
      // If adding a Sub under a Main that doesn't exist yet, create the Main automatically too
      if (
        kind === 'Sub' &&
        !store.categories.some((c) => c.kind === 'Main' && c.mainCategory.toLowerCase() === mainCategory.toLowerCase())
      ) {
        store.categories.push({
          id: `cat-${Date.now() - 1}`,
          kind: 'Main',
          fullPath: mainCategory,
          mainCategory,
          subcategory: '',
          monthlyLimit: item.monthlyLimit,
          color: item.color,
          icon: item.icon,
        });
      }
      store.categories.push(item);
    });

    broadcastEvent('state', state);
    res.json({ ok: true, ...state, presence: getPresenceList() });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.put('/api/categories/:id', async (req, res) => {
  try {
    const targetId = req.params.id;
    const body = req.body || {};

    const state = await mutateState('updateCategory', { id: targetId, ...body }, (store) => {
      const cat = store.categories.find((c) => c.id === targetId);
      if (!cat) throw new Error('Category not found');

      const oldMain = cat.mainCategory;
      const oldFull = cat.fullPath;
      const nextMain = body.mainCategory !== undefined ? String(body.mainCategory).trim() : oldMain;
      const nextSub =
        cat.kind === 'Sub'
          ? body.subcategory !== undefined
            ? String(body.subcategory).trim()
            : cat.subcategory
          : '';
      if (!nextMain) throw new Error('Category name cannot be empty');
      if (cat.kind === 'Sub' && !nextSub) throw new Error('Subcategory name cannot be empty');

      const nextFull = cat.kind === 'Sub' ? `${nextMain}.${nextSub}` : nextMain;
      cat.mainCategory = nextMain;
      cat.subcategory = nextSub;
      cat.fullPath = nextFull;
      if (body.monthlyLimit !== undefined) cat.monthlyLimit = Math.max(0, Number(body.monthlyLimit));
      if (body.color) cat.color = body.color;
      if (body.icon) cat.icon = body.icon;

      // Cascade renames cleanly across child subcategories and linked expenditures!
      if (cat.kind === 'Main' && nextMain !== oldMain) {
        store.categories.forEach((c) => {
          if (c.kind === 'Sub' && c.mainCategory === oldMain) {
            c.mainCategory = nextMain;
            c.fullPath = `${nextMain}.${c.subcategory}`;
          }
        });
        store.expenditures.forEach((e) => {
          if (e.mainCategory === oldMain) {
            e.mainCategory = nextMain;
            e.fullPath = e.subcategory ? `${nextMain}.${e.subcategory}` : nextMain;
          }
        });
      } else if (cat.kind === 'Sub' && nextFull !== oldFull) {
        store.expenditures.forEach((e) => {
          if (e.fullPath === oldFull) {
            e.mainCategory = nextMain;
            e.subcategory = nextSub;
            e.fullPath = nextFull;
          }
        });
      }
    });

    broadcastEvent('state', state);
    res.json({ ok: true, ...state, presence: getPresenceList() });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.delete('/api/categories/:id', async (req, res) => {
  try {
    const targetId = req.params.id;
    const state = await mutateState('deleteCategory', { id: targetId }, (store) => {
      const cat = store.categories.find((c) => c.id === targetId);
      if (!cat) return;
      store.categories = store.categories.filter((c) => {
        if (c.id === targetId) return false;
        if (cat.kind === 'Main' && c.kind === 'Sub' && c.mainCategory === cat.mainCategory) {
          return false;
        }
        return true;
      });
    });

    broadcastEvent('state', state);
    res.json({ ok: true, ...state, presence: getPresenceList() });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// --- LIMITS, MEMBERS, SETTINGS ---
app.put('/api/limits', async (req, res) => {
  try {
    const { targetId, limit } = req.body || {};
    const numLimit = Number(limit);
    if (Number.isNaN(numLimit) || numLimit < 0) {
      return res.status(400).json({ ok: false, error: 'Limit must be a valid non-negative number' });
    }

    const state = await mutateState('updateLimit', { targetId, limit: numLimit }, (store) => {
      if (!targetId || targetId === '__OVERALL__') {
        store.settings.MonthlyBudgetLimit = numLimit;
      } else {
        const cat = store.categories.find((c) => c.id === targetId || c.fullPath === targetId);
        if (!cat) throw new Error('Category not found');
        cat.monthlyLimit = numLimit;
      }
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
          store.expenditures.forEach((e) => {
            if (e.paidBy === oldName) e.paidBy = nextName;
            if (e.splits && oldName in e.splits) {
              e.splits[nextName] = e.splits[oldName];
              delete e.splits[oldName];
            }
            if (e.splitValues && oldName in e.splitValues) {
              e.splitValues[nextName] = e.splitValues[oldName];
              delete e.splitValues[oldName];
            }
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

// --- GITHUB PULL & UPDATE ---
app.get('/api/update/status', async (_req, res) => {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
    const branch = await runGit(['rev-parse', '--abbrev-ref', 'HEAD']).catch(() => 'main');
    const currentSha = await runGit(['rev-parse', '--short', 'HEAD']).catch(() => 'local');
    const currentCommitMessage = await runGit(['log', '-1', '--pretty=%s']).catch(() => '');
    const dirtyOut = await runGit(['status', '--porcelain']).catch(() => '');
    const dirty = dirtyOut.length > 0;

    let fetchError = null;
    try {
      await runGit(['fetch', 'origin', branch], 20000);
    } catch (err) {
      fetchError = err.message || 'Could not reach GitHub';
    }

    const latestSha = await runGit(['rev-parse', '--short', `origin/${branch}`]).catch(() => currentSha);
    const latestCommitMessage = await runGit(['log', '-1', '--pretty=%s', `origin/${branch}`]).catch(
      () => currentCommitMessage
    );
    const latestDate = await runGit(['log', '-1', '--pretty=%cI', `origin/${branch}`]).catch(() => null);
    const commitsBehind = Number(
      (await runGit(['rev-list', '--count', `HEAD..origin/${branch}`]).catch(() => '0')) || '0'
    );
    const pendingRaw =
      commitsBehind > 0
        ? await runGit(['log', '--pretty=%h %s', `HEAD..origin/${branch}`, '-n', '10']).catch(() => '')
        : '';
    const pendingCommits = pendingRaw ? pendingRaw.split(/\r?\n/).filter(Boolean) : [];

    const releaseMeta = await fetchLatestGitHubReleaseMeta();

    res.json({
      ok: true,
      mode: 'git-server',
      repo: GITHUB_REPO,
      branch,
      currentVersion: pkg.version || '1.0.0',
      currentBuild: 'local',
      currentSha,
      currentCommitMessage,
      latestBuild: releaseMeta?.latestBuild || null,
      latestSha,
      latestCommitMessage,
      latestDate: releaseMeta?.latestDate || latestDate,
      ipaSizeBytes: releaseMeta?.ipaSizeBytes || null,
      commitsBehind,
      pendingCommits,
      dirty,
      updateAvailable: commitsBehind > 0,
      fetchError,
      ipaDownloadUrl: releaseMeta?.ipaDownloadUrl || IPA_DOWNLOAD_URL,
      altstoreSourceUrl: ALTSTORE_SOURCE_URL,
      releasesUrl: RELEASES_URL,
      checkedAt: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/update', async (req, res) => {
  if (updateInProgress) {
    return res.status(409).json({ ok: false, error: 'An update from GitHub is already running.' });
  }
  updateInProgress = true;
  try {
    const autoStash = Boolean(req.body?.autoStash);
    const branch = await runGit(['rev-parse', '--abbrev-ref', 'HEAD']);
    const previousSha = await runGit(['rev-parse', '--short', 'HEAD']);
    const dirtyOut = await runGit(['status', '--porcelain']);
    let stashed = false;

    if (dirtyOut.length > 0) {
      if (!autoStash) {
        return res.status(409).json({
          ok: false,
          dirty: true,
          error:
            'Local uncommitted edits detected. Commit them first or choose "Stash & Pull" to safely save them before updating.',
        });
      }
      await runGit(['stash', 'push', '-u', '-m', `revolut-budget-pre-update-${Date.now()}`]);
      stashed = true;
    }

    await runGit(['fetch', 'origin', branch], 25000);
    const commitsBehind = Number(
      (await runGit(['rev-list', '--count', `HEAD..origin/${branch}`])) || '0'
    );

    if (commitsBehind === 0) {
      return res.json({
        ok: true,
        alreadyUpToDate: true,
        previousSha,
        newSha: previousSha,
        commitsPulled: 0,
        commits: [],
        depsInstalled: false,
        rebuilt: false,
        stashed,
        message: `Already up to date with GitHub (${previousSha}).`,
      });
    }

    const pendingRaw = await runGit(['log', '--pretty=%h %s', `HEAD..origin/${branch}`, '-n', '10']).catch(
      () => ''
    );
    const commits = pendingRaw ? pendingRaw.split(/\r?\n/).filter(Boolean) : [];
    const changedFiles = await runGit(['diff', '--name-only', `HEAD..origin/${branch}`]).catch(() => '');
    const depsChanged = /(^|\r?\n)package(-lock)?\.json(\r?\n|$)/.test(changedFiles);

    await runGit(['pull', '--ff-only', 'origin', branch], 30000);
    const newSha = await runGit(['rev-parse', '--short', 'HEAD']);

    let depsInstalled = false;
    if (depsChanged) {
      await runNpm(['install', '--no-audit', '--no-fund'], 180000);
      depsInstalled = true;
    }

    await runNpm(['run', 'build'], 120000);

    broadcastEvent('app_updated', {
      previousSha,
      newSha,
      commitsPulled: commitsBehind,
      updatedAt: new Date().toISOString(),
    });

    res.json({
      ok: true,
      alreadyUpToDate: false,
      previousSha,
      newSha,
      commitsPulled: commitsBehind,
      commits,
      depsInstalled,
      rebuilt: true,
      stashed,
      message: `Updated ${previousSha} → ${newSha} (${commitsBehind} commit${commitsBehind === 1 ? '' : 's'} pulled & rebuilt).`,
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message || 'Failed to pull updates from GitHub' });
  } finally {
    updateInProgress = false;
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
  console.log(`Revolut Budget API listening on http://localhost:${PORT} (LAN: http://${primary}:${PORT})`);
});
