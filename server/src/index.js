import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { registerAi } from './ai.js';

const app = express();
const port = +(process.env.PORT || 4000);
const key = process.env.ADMIN_API_KEY || '';
const browser = process.env.BROWSER_CONTROL_URL || 'http://localhost:4100';
const vnc = process.env.VNC_URL || 'http://localhost:6080/vnc.html';
const DATA_DIR = process.env.DATA_DIR || '/data';
const DRAFTS_FILE = path.join(DATA_DIR, 'portfolio-drafts.json');
const audit = [], tasks = [];
let drafts = [];

app.use(cors({ origin: (process.env.ALLOWED_ORIGINS || 'http://localhost:5173').split(',') }));
app.use(express.json({ limit: '100kb' }));
app.use('/api', (req, res, next) => {
  if (req.path === '/health') return next();
  const supplied = req.headers['x-admin-key'];
  if (!key || typeof supplied !== 'string' || supplied.length !== key.length || !crypto.timingSafeEqual(Buffer.from(supplied), Buffer.from(key))) {
    return res.status(401).json({ error: 'Não autorizado' });
  }
  next();
});

async function callBrowser(route, body) {
  const response = await fetch(browser + route, {
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Erro no serviço de navegador');
  return data;
}
const log = (action, details) => audit.unshift({ id: crypto.randomUUID(), action, details, at: new Date().toISOString() });
const validProfileId = id => /^[a-zA-Z0-9_-]{3,64}$/.test(id);
async function loadDrafts() {
  try { drafts = JSON.parse(await fs.readFile(DRAFTS_FILE, 'utf8')); }
  catch { drafts = []; }
}
async function saveDrafts() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DRAFTS_FILE, JSON.stringify(drafts, null, 2));
}
function validatePortfolio(body) {
  const portfolioName = String(body.portfolioName || '').trim();
  const firstName = String(body.firstName || '').trim();
  const lastName = String(body.lastName || '').trim();
  const email = String(body.email || '').trim();
  if (!portfolioName || !firstName || !lastName || !/^\S+@\S+\.\S+$/.test(email)) {
    return { error: 'Informe nome do portfólio, nome, sobrenome e email comercial válido.' };
  }
  return { portfolioName, firstName, lastName, email };
}

app.get('/api/health', (_, res) => res.json({ status: 'ok', version: '0.4.0' }));
app.get('/api/config', (_, res) => res.json({ vncUrl: vnc, version: '0.4.0' }));
app.get('/api/profiles', async (_, res) => {
  try { res.json(await callBrowser('/profiles')); }
  catch (error) { res.status(502).json({ error: error.message }); }
});
app.post('/api/profiles', async (req, res) => {
  try {
    const label = String(req.body?.label || '').trim();
    if (!label) return res.status(400).json({ error: 'Informe o nome do perfil' });
    const profile = await callBrowser('/profiles', { id: crypto.randomUUID(), label });
    log('profile.created', { id: profile.id });
    res.status(201).json(profile);
  } catch (error) { res.status(502).json({ error: error.message }); }
});
app.post('/api/profiles/:id/:action', async (req, res) => {
  try {
    if (!['start', 'stop'].includes(req.params.action)) return res.status(400).json({ error: 'Ação inválida' });
    const result = await callBrowser(`/profiles/${req.params.id}/${req.params.action}`, {});
    log(`profile.${req.params.action}`, { id: req.params.id });
    res.json({ ...result, vncUrl: vnc });
  } catch (error) { res.status(502).json({ error: error.message }); }
});
app.post('/api/tasks', async (req, res) => {
  const { profileId, type } = req.body || {};
  if (!profileId || !['OPEN_BUSINESS_HOME', 'OPEN_BUSINESS_SETTINGS'].includes(type)) return res.status(400).json({ error: 'Tarefa inválida' });
  const url = type === 'OPEN_BUSINESS_HOME' ? 'https://business.facebook.com/' : 'https://business.facebook.com/settings/';
  const task = { id: crypto.randomUUID(), profileId, type, status: 'queued', createdAt: new Date().toISOString() };
  tasks.unshift(task);
  try {
    await callBrowser(`/profiles/${profileId}/navigate`, { url });
    task.status = 'completed'; task.finishedAt = new Date().toISOString(); log('task.completed', { id: task.id });
  } catch (error) { task.status = 'failed'; task.error = error.message; log('task.failed', { id: task.id, error: error.message }); }
  res.status(202).json(task);
});

app.get('/api/portfolio-drafts', (_, res) => res.json(drafts));
app.get('/api/portfolio-batches', (_, res) => {
  const batches = new Map();
  for (const draft of drafts) {
    if (!draft.batchId) continue;
    if (!batches.has(draft.batchId)) batches.set(draft.batchId, { id: draft.batchId, createdAt: draft.createdAt, items: [] });
    batches.get(draft.batchId).items.push(draft);
  }
  res.json([...batches.values()]);
});

// Creates one independently tracked draft for each selected, pre-existing browser profile.
app.post('/api/portfolio-batches', async (req, res) => {
  const profileIds = [...new Set((Array.isArray(req.body?.profileIds) ? req.body.profileIds : []).map(String))];
  const values = validatePortfolio(req.body || {});
  if (values.error) return res.status(400).json({ error: values.error });
  if (!profileIds.length || profileIds.length > 20 || profileIds.some(id => !validProfileId(id))) {
    return res.status(400).json({ error: 'Selecione de 1 a 20 perfis válidos.' });
  }
  const batchId = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const batch = profileIds.map(profileId => ({
    id: crypto.randomUUID(), batchId, profileId, ...values,
    status: 'draft', createdAt,
    note: 'Rascunho preparado. A submissão e a confirmação final são realizadas pelo operador na interface oficial da Meta.'
  }));
  drafts.unshift(...batch);
  await saveDrafts();
  log('portfolio.batch.created', { batchId, profileCount: batch.length, profileIds });
  res.status(201).json({ batchId, items: batch });
});

app.post('/api/portfolio-batches/:batchId/prepare', async (req, res) => {
  const items = drafts.filter(d => d.batchId === req.params.batchId);
  if (!items.length) return res.status(404).json({ error: 'Lote não encontrado' });
  const results = [];
  for (const draft of items) {
    try {
      await callBrowser(`/profiles/${draft.profileId}/start`, {});
      await callBrowser(`/profiles/${draft.profileId}/navigate`, { url: 'https://business.facebook.com/' });

      // Tenta preencher automaticamente o formulário de criação do portfólio
      try {
        const fillResult = await callBrowser(`/profiles/${draft.profileId}/fill-portfolio-form`, {
          portfolioName: draft.portfolioName,
          firstName: draft.firstName,
          lastName: draft.lastName,
          email: draft.email
        });
        draft.fillResult = fillResult;
        if (fillResult.status === 'filled') draft.status = 'form_filled';
        else { draft.status = 'opened'; draft.fillError = fillResult.message || 'Nenhum campo encontrado'; }
      } catch (fillErr) {
        draft.fillError = fillErr.message;
        draft.status = 'opened';
      }

      draft.openedAt = new Date().toISOString();
      results.push({
        profileId: draft.profileId,
        status: draft.status,
        fill: draft.fillResult || null,
        error: draft.fillError || null
      });
    } catch (error) {
      draft.status = 'needs_attention';
      draft.error = error.message;
      results.push({ profileId: draft.profileId, status: 'failed', error: error.message });
    }
  }
  await saveDrafts();
  log('portfolio.batch.prepared', { batchId: req.params.batchId, results });
  res.json({
    batchId: req.params.batchId,
    results,
    vncUrl: vnc,
    message: 'Sessões preparadas. O sistema tentou preencher os campos do formulário automaticamente. Verifique na tela remota e clique em Criar se necessário.'
  });
});

app.post('/api/portfolio-drafts', async (req, res) => {
  const profileId = String(req.body?.profileId || '').trim();
  const values = validatePortfolio(req.body || {});
  if (!validProfileId(profileId) || values.error) return res.status(400).json({ error: values.error || 'Perfil inválido' });
  const draft = { id: crypto.randomUUID(), profileId, ...values, status: 'draft', createdAt: new Date().toISOString(), note: 'A criação final deve ser revisada e confirmada manualmente na Meta.' };
  drafts.unshift(draft); await saveDrafts(); log('portfolio.draft.created', { id: draft.id, profileId });
  res.status(201).json(draft);
});
app.post('/api/portfolio-drafts/:id/open', async (req, res) => {
  const draft = drafts.find(item => item.id === req.params.id);
  if (!draft) return res.status(404).json({ error: 'Rascunho não encontrado' });
  try {
    await callBrowser(`/profiles/${draft.profileId}/start`, {});
    await callBrowser(`/profiles/${draft.profileId}/navigate`, { url: 'https://business.facebook.com/' });
    draft.status = 'opened'; draft.openedAt = new Date().toISOString(); await saveDrafts();
    log('portfolio.creation.opened', { id: draft.id, profileId: draft.profileId });
    res.json({ draft, vncUrl: vnc, message: 'Página aberta. Faça login, revise os dados e confirme diretamente na Meta.' });
  } catch (error) { res.status(502).json({ error: error.message }); }
});

app.post('/api/portfolio-drafts/:id/record-result', async (req, res) => {
  const draft = drafts.find(item => item.id === req.params.id);
  if (!draft) return res.status(404).json({ error: 'Rascunho não encontrado' });
  if (req.body?.confirmed !== true) return res.status(400).json({ error: 'É necessária confirmação explícita.' });
  draft.status = 'operator_confirmed_created'; draft.confirmedAt = new Date().toISOString();
  draft.facebookPortfolioId = String(req.body?.portfolioId || '').trim() || null;
  draft.note = 'Resultado informado pelo operador; não verificado automaticamente pela Meta.';
  await saveDrafts(); log('portfolio.result.operator_confirmed', { id: draft.id, profileId: draft.profileId, portfolioId: draft.facebookPortfolioId });
  res.json(draft);
});

app.get('/api/tasks', (_, res) => res.json(tasks));
app.get('/api/audit', (_, res) => res.json(audit));

registerAi(app, { dataDir: DATA_DIR, log });
await loadDrafts();
app.listen(port, () => console.log(`BM Automation API v0.4 on ${port}`));
