import { useEffect, useState } from 'react';
type Prov = { id: string; label: string; model: string; configured: boolean; keyVar: string | null; free?: boolean };
type Msg = { id: string; role: string; provider?: string; content: string; error?: boolean };
type ChatItem = { id: string; title: string; count: number };
export default function AiPanel({ api }: { api: (path: string, opts?: RequestInit) => Promise<any> }) {
  const [providers, setProviders] = useState<Prov[]>([]);
  const [chosen, setChosen] = useState<string[]>([]);
  const [chats, setChats] = useState<ChatItem[]>([]);
  const [chatId, setChatId] = useState('');
  const [messages, setMessages] = useState<Msg[]>([]);
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<'all' | 'fallback'>('fallback');
  const [err, setErr] = useState('');
  const label = (id?: string) => providers.find(p => p.id === id)?.label || id || '';
  async function loadChats() { try { setChats(await api('/api/ai/chats')); } catch (e: any) { setErr(e.message); } }
  useEffect(() => {
    api('/api/ai/providers').then((p: Prov[]) => { setProviders(p); setChosen(p.filter(x => x.configured).map(x => x.id)); }).catch((e: any) => setErr(e.message));
    loadChats();
  }, []);
  async function openChat(id: string) { try { const c = await api('/api/ai/chats/' + id); setChatId(id); setMessages(c.messages); setErr(''); } catch (e: any) { setErr(e.message); } }
  async function send() {
    if (!prompt.trim() || busy) return;
    setBusy(true); setErr('');
    const text = prompt;
    try {
      const r = await api('/api/ai/chat', { method: 'POST', body: JSON.stringify({ prompt: text, providers: chosen, mode, chatId: chatId || undefined }) });
      setChatId(r.chatId); setPrompt('');
      setMessages(m => [...m, { id: 'u' + Date.now(), role: 'user', content: text }, ...r.replies]);
      loadChats();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }
  const none = providers.length > 0 && !providers.some(p => p.configured);
  return <section className="panel">
    <h3>Conversar com Claude, ChatGPT e Grok</h3>
    <p>Uma única conversa, com histórico compartilhado: cada IA vê as respostas das outras. Marque quais devem responder.</p>
    {none && <p className="err">Nenhuma chave configurada. Coloque as chaves no arquivo .env (ANTHROPIC_API_KEY, OPENAI_API_KEY, XAI_API_KEY) e reinicie a API.</p>}
    <div className="form">{providers.map(p => <label key={p.id} className="profile-check">
      <input type="checkbox" disabled={!p.configured} checked={chosen.includes(p.id)} onChange={() => setChosen(c => c.includes(p.id) ? c.filter(x => x !== p.id) : [...c, p.id])}/>
      <span>{p.label} <small>{p.configured ? p.model + (p.free ? ' · grátis' : '') : p.keyVar ? 'sem chave (' + p.keyVar + ')' : 'Ollama fechado'}</small></span></label>)}</div>
    <div className="form"><select value={mode} onChange={e => setMode(e.target.value as 'all' | 'fallback')}><option value="fallback">Reserva automática (próxima IA se uma falhar)</option><option value="all">Todas as marcadas respondem</option></select></div>
    <div className="form"><button onClick={() => { setChatId(''); setMessages([]); setErr(''); }}>Nova conversa</button>
      <select value={chatId} onChange={e => e.target.value ? openChat(e.target.value) : undefined}><option value="">Histórico…</option>{chats.map(c => <option key={c.id} value={c.id}>{c.title} ({c.count})</option>)}</select></div>
    <div>{messages.map(m => <div className="line" key={m.id}><b>{m.role === 'user' ? 'Você' : label(m.provider)}:</b> <span style={{ whiteSpace: 'pre-wrap' }}>{m.content}</span></div>)}</div>
    {err && <p className="err">{err}</p>}
    <div className="form"><input value={prompt} onChange={e => setPrompt(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} placeholder="Escreva e envie às IAs marcadas" maxLength={8000}/>
      <button disabled={busy || !chosen.length || !prompt.trim()} onClick={send}>{busy ? 'Aguardando…' : 'Enviar'}</button></div>
  </section>;
}
