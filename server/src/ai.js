// Integração com Claude (Anthropic), ChatGPT (OpenAI) e Grok (xAI).
// As chaves vêm só do ambiente (.env) e nunca são devolvidas pela API.
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const MAX_PROMPT = 8000;      // caracteres por mensagem
const MAX_HISTORY = 20;       // mensagens enviadas a cada IA
const MAX_CHATS = 200;
const TIMEOUT_MS = 90000;

const env = name => process.env[name] || '';

const PROVIDERS = {
  claude: {
    label: 'Claude', keyVar: 'ANTHROPIC_API_KEY',
    model: () => env('ANTHROPIC_MODEL') || 'claude-sonnet-5-5',
    async call(messages, system) {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST', signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { 'content-type': 'application/json', 'x-api-key': env('ANTHROPIC_API_KEY'), 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: this.model(), max_tokens: 2048, system, messages })
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error?.message || `Claude respondeu ${r.status}`);
      return (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n');
    }
  },
  chatgpt: {
    label: 'ChatGPT', keyVar: 'OPENAI_API_KEY',
    model: () => env('OPENAI_MODEL') || 'gpt-4.1',
    call(messages, system) { return openaiCompatible('https://api.openai.com/v1/chat/completions', env('OPENAI_API_KEY'), this.model(), messages, system); }
  },
  grok: {
    label: 'Grok', keyVar: 'XAI_API_KEY',
    model: () => env('XAI_MODEL') || 'grok-4',
    call(messages, system) { return openaiCompatible('https://api.x.ai/v1/chat/completions', env('XAI_API_KEY'), this.model(), messages, system); }
  }
};
const ollamaUrl = () => env('OLLAMA_URL') || 'http://localhost:11434';
const ollamaProvider = (label, modelVar, fallbackModel) => ({
  label, keyVar: null,
  model: () => env(modelVar) || fallbackModel,
  call(messages, system) { return openaiCompatible(`${ollamaUrl()}/v1/chat/completions`, '', this.model(), messages, system); },
  async available() {
    try { return (await fetch(`${ollamaUrl()}/api/version`, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; }
  }
});
PROVIDERS.local = ollamaProvider('Local (Qwen)', 'OLLAMA_MODEL', 'qwen3:14b');
PROVIDERS.llama = ollamaProvider('Local (Llama)', 'OLLAMA_MODEL_2', 'llama3.1:8b');

async function openaiCompatible(url, key, model, messages, system) {
  const r = await fetch(url, {
    method: 'POST', signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) },
    body: JSON.stringify({ model, messages: [{ role: 'system', content: system }, ...messages] })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error?.message || `Serviço respondeu ${r.status}`);
  return j.choices?.[0]?.message?.content || '';
}

const SYSTEM = 'Você é um assistente dentro do painel BM Automation. Responda em português, de forma objetiva. ' +
  'Nesta conversa podem aparecer respostas de outras IAs marcadas com [Nome]; use-as como contexto.';

// Junta mensagens consecutivas do mesmo papel e marca respostas de outras IAs.
function buildMessages(chat, providerId) {
  const out = [];
  for (const m of chat.messages.slice(-MAX_HISTORY)) {
    const role = m.role === 'user' ? 'user' : 'assistant';
    const text = role === 'assistant' && m.provider !== providerId ? `[${PROVIDERS[m.provider]?.label || m.provider}] ${m.content}` : m.content;
    if (out.length && out[out.length - 1].role === role) out[out.length - 1].content += '\n\n' + text;
    else out.push({ role, content: text });
  }
  while (out.length && out[0].role !== 'user') out.shift();
  return out;
}

export function registerAi(app, { dataDir, log }) {
  const file = path.join(dataDir, 'ai-chats.json');
  let chats = [];
  let queue = Promise.resolve();
  const load = async () => { try { chats = JSON.parse(await fs.readFile(file, 'utf8')); } catch { chats = []; } };
  const save = () => (queue = queue.then(async () => {
    await fs.mkdir(dataDir, { recursive: true });
    await fs.writeFile(file, JSON.stringify(chats.slice(0, MAX_CHATS), null, 2));
  }).catch(() => {}));
  const ready = load();

  app.get('/api/ai/providers', async (_, res) => res.json(await Promise.all(Object.entries(PROVIDERS).map(async ([id, p]) =>
    ({ id, label: p.label, model: p.model(), configured: p.keyVar ? !!env(p.keyVar) : await p.available(), keyVar: p.keyVar, free: !p.keyVar })))));

  app.get('/api/ai/chats', async (_, res) => { await ready; res.json(chats.map(({ id, title, updatedAt, messages }) => ({ id, title, updatedAt, count: messages.length }))); });
  app.get('/api/ai/chats/:id', async (req, res) => {
    await ready;
    const chat = chats.find(c => c.id === req.params.id);
    chat ? res.json(chat) : res.status(404).json({ error: 'Conversa não encontrada' });
  });

  app.post('/api/ai/chat', async (req, res) => {
    await ready;
    const prompt = String(req.body?.prompt || '').trim();
    if (!prompt) return res.status(400).json({ error: 'Escreva uma mensagem' });
    if (prompt.length > MAX_PROMPT) return res.status(400).json({ error: `Mensagem acima de ${MAX_PROMPT} caracteres` });
    const ids = [...new Set((Array.isArray(req.body?.providers) ? req.body.providers : []).map(String))];
    if (!ids.length || ids.some(id => !PROVIDERS[id])) return res.status(400).json({ error: 'Escolha ao menos uma IA válida (claude, chatgpt, grok)' });
    const missing = ids.filter(id => PROVIDERS[id].keyVar && !env(PROVIDERS[id].keyVar));
    if (ids.some(id => !PROVIDERS[id].keyVar) && !(await PROVIDERS.local.available())) return res.status(400).json({ error: 'Ollama não está respondendo. Abra o app Ollama e tente de novo.' });
    if (missing.length) return res.status(400).json({ error: `Sem chave configurada para: ${missing.map(id => `${PROVIDERS[id].label} (${PROVIDERS[id].keyVar})`).join(', ')}. Coloque no arquivo .env e reinicie a API.` });

    let chat = chats.find(c => c.id === req.body?.chatId);
    if (!chat) {
      chat = { id: crypto.randomUUID(), title: prompt.slice(0, 60), createdAt: new Date().toISOString(), messages: [] };
      chats.unshift(chat);
    }
    chat.messages.push({ id: crypto.randomUUID(), role: 'user', content: prompt, at: new Date().toISOString() });
    const snapshot = { ...chat, messages: [...chat.messages] };
    const ask = async id => {
      try {
        const content = (await PROVIDERS[id].call(buildMessages(snapshot, id), SYSTEM)).trim();
        if (!content) throw new Error('resposta vazia');
        return { id: crypto.randomUUID(), role: 'assistant', provider: id, model: PROVIDERS[id].model(), content, at: new Date().toISOString() };
      } catch (e) {
        return { id: crypto.randomUUID(), role: 'assistant', provider: id, error: true, content: `Erro: ${String(e.message).slice(0, 300)}`, at: new Date().toISOString() };
      }
    };
    const mode = req.body?.mode === 'fallback' ? 'fallback' : 'all';
    let results;
    if (mode === 'fallback') {
      // Reserva automática: tenta na ordem do painel; só passa à próxima se a anterior FALHAR
      // tecnicamente (erro, limite de uso, indisponível). Uma resposta recusando o pedido é
      // mostrada como está e NÃO é reenviada a outra IA.
      results = [];
      for (const id of Object.keys(PROVIDERS).filter(k => ids.includes(k))) {
        const r = await ask(id); results.push(r);
        if (!r.error) break;
      }
    } else results = await Promise.all(ids.map(ask));
    chat.messages.push(...results.filter(r => !r.error));
    chat.updatedAt = new Date().toISOString();
    await save();
    log('ai.chat', { chatId: chat.id, mode, providers: ids, failed: results.filter(r => r.error).length });
    res.json({ chatId: chat.id, replies: results });
  });
}
