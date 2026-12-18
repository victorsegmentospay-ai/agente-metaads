import { useEffect, useMemo, useState } from 'react';
import AiPanel from './AiPanel';
import { Monitor, Plus, Play, Square, ShieldCheck, Users, Settings, Workflow, LayoutDashboard, ExternalLink, Layers, RefreshCw } from 'lucide-react';
const API = import.meta.env.VITE_API_URL || 'http://localhost:4000';
type Profile = { id: string; label: string; status: string; login?: string | null };
const loginLabel = (l?: string | null) => ({ logged_in: '✅ logado', logged_out: '🔒 não logado', needs_verification: '⚠️ verificação pendente' } as Record<string, string>)[l || ''] || 'login não detectado';
type Draft = { id: string; batchId?: string; profileId: string; portfolioName: string; firstName: string; lastName: string; email: string; status: string; facebookPortfolioId?: string | null; error?: string; createdAt: string };
type Task = { id: string; profileId: string; type: string; status: string; error?: string };
export default function App() {
  const [key, setKey] = useState(localStorage.getItem('bm_key') || '');
  const [ok, setOk] = useState(false);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [audit, setAudit] = useState<any[]>([]);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [vnc, setVnc] = useState('');
  const [name, setName] = useState('');
  const [selected, setSelected] = useState('');
  const [selectedProfiles, setSelectedProfiles] = useState<string[]>([]);
  const [page, setPage] = useState('Visão geral');
  const [error, setError] = useState('');
  const [portfolioName, setPortfolioName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [businessEmail, setBusinessEmail] = useState('');
  const [busyBatch, setBusyBatch] = useState('');
  async function api(path: string, opts: RequestInit = {}) {
    const response = await fetch(API + path, { ...opts, headers: { 'content-type': 'application/json', 'x-admin-key': key, ...opts.headers } });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Falha na solicitação');
    return data;
  }
  async function refresh() {
    try {
      const [p, t, a, c, d] = await Promise.all([api('/api/profiles'), api('/api/tasks'), api('/api/audit'), api('/api/config'), api('/api/portfolio-drafts')]);
      setProfiles(p); setTasks(t); setAudit(a); setDrafts(d); setVnc(c.vncUrl); setOk(true); setError('');
      setSelectedProfiles(current => current.filter(id => p.some((profile: Profile) => profile.id === id)));
    } catch (e: any) { setOk(false); setError(e.message); }
  }
  useEffect(() => { if (key) { localStorage.setItem('bm_key', key); refresh(); } }, [key]);
  useEffect(() => { if (!key) return; const t = setInterval(refresh, 5000); return () => clearInterval(t); }, [key]);
  async function act(path: string, body?: any) {
    try { await api(path, { method: 'POST', body: JSON.stringify(body || {}) }); await refresh(); }
    catch (e: any) { setError(e.message); }
  }
  const batches = useMemo(() => {
    const grouped = new Map<string, Draft[]>();
    drafts.filter(d => d.batchId).forEach(d => { const id = d.batchId as string; grouped.set(id, [...(grouped.get(id) || []), d]); });
    return [...grouped.entries()].map(([id, items]) => ({ id, items, createdAt: items[0]?.createdAt }));
  }, [drafts]);
  const nav = [['Visão geral', LayoutDashboard], ['Perfis de navegador', Monitor], ['Portfólios empresariais', Workflow], ['Automações', Workflow], ['IAs (Claude · ChatGPT · Grok)', Workflow], ['Equipe', Users], ['Auditoria', ShieldCheck], ['Configurações', Settings]] as const;
  function toggleProfile(id: string) { setSelectedProfiles(current => current.includes(id) ? current.filter(x => x !== id) : [...current, id]); }
  async function createBatch() {
    try {
      const result = await api('/api/portfolio-batches', { method: 'POST', body: JSON.stringify({ profileIds: selectedProfiles, portfolioName, firstName, lastName, email: businessEmail }) });
      setDrafts(current => [...result.items, ...current]); setPortfolioName(''); setFirstName(''); setLastName(''); setBusinessEmail(''); setError('');
      setBusyBatch(result.batchId);
    } catch (e: any) { setError(e.message); }
  }
  async function prepareBatch(batchId: string) {
    setBusyBatch(batchId);
    try {
      const result = await api(`/api/portfolio-batches/${batchId}/prepare`, { method: 'POST', body: '{}' });
      await refresh();
      const failed = result.results.filter((x: any) => x.status === 'failed').length;
      setError(failed ? `${failed} perfil(is) precisam de atenção. Consulte o status do lote.` : 'Lote preparado. Faça login manualmente em cada perfil na área de trabalho remota.');
    } catch (e: any) { setError(e.message); }
    finally { setBusyBatch(''); }
  }
  return <div className="app"><aside><div className="brand"><b>BM</b><span>BM Automation<small>MULTI-PROFILE · v0.4</small></span></div><div className="workspace">Workspace da equipe</div><small className="muted">MENU PRINCIPAL</small>{nav.map(([label, Icon]) => <button className={page === label ? 'active' : ''} onClick={() => setPage(label)} key={label}><Icon size={17}/>{label}</button>)}<div className="bottom"><ShieldCheck/> Sessões persistentes</div></aside>
    <main><header>Workspace / {page}<span>{ok ? '● API conectada' : '● Desconectado'}</span></header><article>
      {!ok ? <section className="panel auth"><h1>Conectar painel</h1><p>Informe a chave ADMIN_API_KEY configurada no servidor.</p><input type="password" value={key} onChange={e => setKey(e.target.value)} placeholder="Chave administrativa"/><button onClick={refresh}>Conectar</button>{error && <p className="err">{error}</p>}</section> : <>
        <div className="intro"><div><small>REMOTE BROWSER AUTOMATION</small><h1>{page}</h1><p>Gerencie sessões autorizadas e prepare operações em lote.</p></div><a href={vnc} target="_blank" rel="noreferrer"><ExternalLink size={16}/> Abrir desktop remoto</a></div>
        {error && <p className="err">{error}</p>}
        {page === 'Visão geral' && <><div className="notice"><ShieldCheck/><div><b>Perfis separados e controle do operador</b><p>O painel organiza lotes por perfil. O login e a confirmação final são feitos pelo responsável na interface oficial da Meta.</p></div></div><div className="stats"><div>Perfis<strong>{profiles.length}</strong></div><div>Sessões ativas<strong>{profiles.filter(p => p.status === 'running').length}</strong></div><div>Rascunhos<strong>{drafts.length}</strong></div><div>Falhas<strong>{drafts.filter(d => d.status === 'needs_attention').length}</strong></div></div><section className="panel"><h3>Perfis recentes</h3><Profiles data={profiles.slice(0, 6)} selected={selected} choose={setSelected} act={act}/></section></>}
        {page === 'Perfis de navegador' && <><section className="panel"><h3>Criar perfil remoto</h3><div className="form"><input value={name} onChange={e => setName(e.target.value)} placeholder="Nome do perfil"/><button onClick={async () => { if (name.trim()) { await act('/api/profiles', { label: name }); setName(''); } }}><Plus size={16}/> Criar perfil</button></div></section><section className="panel"><h3>Perfis disponíveis</h3><Profiles data={profiles} selected={selected} choose={setSelected} act={act}/></section><section className="panel"><h3>Ações do perfil selecionado</h3><p>Selecione um perfil para iniciar ou abrir páginas comerciais.</p><button disabled={!selected} onClick={() => act(`/api/profiles/${selected}/start`)}>Iniciar sessão</button> <button disabled={!selected} onClick={() => act('/api/tasks', { profileId: selected, type: 'OPEN_BUSINESS_HOME' })}>Abrir Meta Business Suite</button></section></>}
        {page === 'Portfólios empresariais' && <><div className="notice"><Layers/><div><b>Operações em lote para múltiplos perfis</b><p>Um rascunho independente será criado para cada perfil selecionado. O sistema pode iniciar as sessões e abrir o Meta Business Suite, mas não envia formulários nem confirma criações em seu nome.</p></div></div>
          <section className="panel"><h3>1. Selecione os perfis</h3><p>Escolha somente perfis legítimos que você controla ou tem autorização para administrar.</p><div className="profile-checks">{profiles.map(profile => <label className="profile-check" key={profile.id}><input type="checkbox" checked={selectedProfiles.includes(profile.id)} onChange={() => toggleProfile(profile.id)}/><span><b>{profile.label}</b><small>{profile.status} · {profile.id}</small></span></label>)}</div><div className="selection-foot"><span>{selectedProfiles.length} perfil(is) selecionado(s)</span><button className="secondary" onClick={() => setSelectedProfiles(profiles.map(p => p.id))}>Selecionar todos</button><button className="secondary" onClick={() => setSelectedProfiles([])}>Limpar</button></div></section>
          <section className="panel"><h3>2. Dados do portfólio</h3><p>Os mesmos dados serão copiados para um rascunho separado em cada perfil do lote.</p><div className="portfolio-form"><label>Nome do portfólio empresarial<input value={portfolioName} onChange={e => setPortfolioName(e.target.value)} placeholder="Ex.: Minha Empresa"/></label><div className="two"><label>Nome<input value={firstName} onChange={e => setFirstName(e.target.value)} placeholder="Nome"/></label><label>Sobrenome<input value={lastName} onChange={e => setLastName(e.target.value)} placeholder="Sobrenome"/></label></div><label>Email comercial<input type="email" value={businessEmail} onChange={e => setBusinessEmail(e.target.value)} placeholder="voce@empresa.com"/></label><button disabled={!selectedProfiles.length || !portfolioName.trim() || !firstName.trim() || !lastName.trim() || !businessEmail.trim()} onClick={createBatch}><Layers size={16}/> Criar lote com {selectedProfiles.length} perfil(is)</button></div></section>
          <section className="panel"><h3>3. Lotes e acompanhamento</h3>{batches.length ? batches.map(batch => <div className="batch" key={batch.id}><div className="batch-head"><div><b>Lote {batch.id.slice(0, 8)}</b><small>{batch.items[0]?.portfolioName} · {batch.items.length} perfil(is) · {new Date(batch.createdAt).toLocaleString('pt-BR')}</small></div><button disabled={busyBatch === batch.id} onClick={() => prepareBatch(batch.id)}><RefreshCw size={14}/>{busyBatch === batch.id ? ' Preparando...' : ' Preparar sessões'}</button></div>{batch.items.map(item => <div className="batch-item" key={item.id}><div><b>{profiles.find(p => p.id === item.profileId)?.label || item.profileId}</b><small>{item.email}</small></div><span className={`status ${item.status}`}>{statusLabel(item.status)}</span><button className="secondary" onClick={async () => { if (!window.confirm('Você confirmou a criação deste portfólio na interface oficial da Meta?')) return; const id = window.prompt('ID do portfólio (opcional):') || ''; await act(`/api/portfolio-drafts/${item.id}/record-result`, { confirmed: true, portfolioId: id }); }}>Registrar conclusão</button>{item.facebookPortfolioId && <small>ID: {item.facebookPortfolioId}</small>}{item.error && <small className="err-inline">{item.error}</small>}</div>)}</div>) : <p className="muted">Nenhum lote criado.</p>}</section>
          <section className="panel"><h3>Como concluir cada criação</h3><ol><li>Crie o lote com os perfis selecionados.</li><li>Clique em “Preparar sessões”. O sistema inicia os navegadores e abre o Meta Business Suite quando possível.</li><li>Faça login manualmente em cada perfil na área de trabalho remota.</li><li>Revise os dados e conclua a criação na interface oficial, respeitando os limites e verificações da Meta.</li><li>Registre cada resultado individualmente no painel.</li></ol></section>
        </>}
        {page === 'IAs (Claude · ChatGPT · Grok)' && <AiPanel api={api}/>}
        {page === 'Automações' && <section className="panel"><h3>Histórico de tarefas</h3>{tasks.map(t => <div className="line" key={t.id}>{t.type} · {t.profileId} — {t.status} {t.error || ''}</div>)}</section>}
        {page === 'Auditoria' && <section className="panel"><h3>Auditoria</h3>{audit.map(a => <div className="line" key={a.id}>{a.action} · {JSON.stringify(a.details)} · {new Date(a.at).toLocaleString('pt-BR')}</div>)}</section>}
        {page === 'Equipe' && <section className="panel"><h3>Equipe</h3><p>Esta versão usa uma chave administrativa compartilhada. Login individual e permissões por operador ainda não estão implementados.</p></section>}
        {page === 'Configurações' && <section className="panel"><h3>Ambiente</h3><p>API: {API}</p><p>Desktop remoto: {vnc}</p><button onClick={() => { localStorage.removeItem('bm_key'); setKey(''); setOk(false); }}>Desconectar</button></section>}
        <footer>BM Automation Agent v0.4 · Use apenas perfis e ativos que você tem autorização para administrar.</footer>
      </>}
    </article></main></div>;
}
function statusLabel(status: string) { return ({ draft: 'Rascunho', opened: 'Sessão aberta', form_filled: 'Formulário preenchido', needs_attention: 'Precisa de atenção', operator_confirmed_created: 'Confirmado pelo operador' } as Record<string, string>)[status] || status; }
function Profiles({ data, selected, choose, act }: { data: Profile[]; selected: string; choose: (s: string) => void; act: (p: string, b?: any) => void }) { return data.length ? <>{data.map(profile => <div className={'profile ' + (selected === profile.id ? 'sel' : '')} key={profile.id} onClick={() => choose(profile.id)}><Monitor size={18}/><span><b>{profile.label}</b><small>{profile.id}</small></span><em>{profile.status}{profile.status === 'running' && <> · {loginLabel(profile.login)}</>}</em><button onClick={e => { e.stopPropagation(); act(`/api/profiles/${profile.id}/start`); }}><Play size={14}/></button><button onClick={e => { e.stopPropagation(); act(`/api/profiles/${profile.id}/stop`); }}><Square size={14}/></button></div>)}</> : <p className="muted">Nenhum perfil cadastrado.</p>; }
