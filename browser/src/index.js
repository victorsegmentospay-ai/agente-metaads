import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
const app=express(); app.use(express.json({limit:'100kb'}));
const root=process.env.PROFILE_ROOT||'/data/profiles', sessions=new Map(), port=+(process.env.PORT||4100);
const valid=id=>/^[a-zA-Z0-9_-]{3,64}$/.test(id);
const allowed=url=>{try{return ['facebook.com','www.facebook.com','business.facebook.com'].includes(new URL(url).hostname)}catch{return false}};
app.get('/health',(_,r)=>r.json({status:'ok'}));
const loginOf=id=>{const s=sessions.get(id);if(!s)return null;let u;try{u=new URL(s.page.url())}catch{return 'unknown'}if(!/(^|\.)facebook\.com$/.test(u.hostname))return 'unknown';const p=u.pathname.toLowerCase();if(/checkpoint|two_step|authentication|recover/.test(p))return 'needs_verification';if(/login|identify/.test(p))return 'logged_out';if(u.hostname==='business.facebook.com')return 'logged_in';return 'unknown'};

const DOLPHIN=process.env.DOLPHIN_API||'http://localhost:3001';
const metaOf=async id=>{try{return JSON.parse(await fs.readFile(path.join(root,id,'profile.json')))}catch{return {}}};
app.post('/profiles/:id/start',async(q,r,next)=>{const id=q.params.id;if(!valid(id))return next();const m=await metaOf(id);if(!m.dolphinId)return next();if(sessions.has(id))return r.json({id,status:'running'});try{const res=await fetch(`${DOLPHIN}/v1.0/browser_profiles/${encodeURIComponent(m.dolphinId)}/start?automation=1`);const j=await res.json().catch(()=>({}));if(!j.automation)return r.status(502).json({error:(j.error||'Dolphin não iniciou o perfil')+(j.code==='PROFILE_ALREADY_RUNNING'?'. Pare o perfil no Dolphin (botão STOP) e tente de novo.':'')});const browser=await chromium.connectOverCDP(`ws://127.0.0.1:${j.automation.port}${j.automation.wsEndpoint}`);const ctx=browser.contexts()[0]||await browser.newContext();const page=ctx.pages()[0]||await ctx.newPage();sessions.set(id,{ctx:{close:async()=>{try{await browser.close()}catch{}try{await fetch(`${DOLPHIN}/v1.0/browser_profiles/${encodeURIComponent(m.dolphinId)}/stop`)}catch{}}},page});browser.on('disconnected',()=>sessions.delete(id));r.json({id,status:'running',message:'Perfil do Dolphin conectado. Faça o login manualmente.'})}catch(e){r.status(500).json({error:e.message})}});

app.get('/profiles',async(_,r)=>{await fs.mkdir(root,{recursive:true});const ds=await fs.readdir(root,{withFileTypes:true});const out=[];for(const d of ds)if(d.isDirectory()&&valid(d.name)){let m={id:d.name,label:d.name};try{m=JSON.parse(await fs.readFile(path.join(root,d.name,'profile.json')))}catch{}out.push({...m,status:sessions.has(d.name)?'running':'stopped',login:loginOf(d.name)})}r.json(out)});
app.post('/profiles',async(q,r)=>{const {id,label}=q.body||{};if(!valid(id))return r.status(400).json({error:'ID inválido'});const dir=path.join(root,id);await fs.mkdir(dir,{recursive:true});try{await fs.writeFile(path.join(dir,'profile.json'),JSON.stringify({id,label:String(label||id),createdAt:new Date().toISOString()}),{flag:'wx'})}catch(e){if(e.code!=='EEXIST')throw e}r.status(201).json({id,label:label||id,status:'stopped'})});
app.post('/profiles/:id/start',async(q,r)=>{const id=q.params.id;if(!valid(id))return r.status(400).json({error:'ID inválido'});if(sessions.has(id))return r.json({id,status:'running'});try{const ctx=await chromium.launchPersistentContext(path.join(root,id),{headless:false,viewport:null,...(process.env.BROWSER_CHANNEL?{channel:process.env.BROWSER_CHANNEL}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});const page=ctx.pages()[0]||await ctx.newPage();sessions.set(id,{ctx,page});ctx.on('close',()=>sessions.delete(id));r.json({id,status:'running',message:'Faça login manualmente na área de trabalho remota.'})}catch(e){r.status(500).json({error:e.message})}});
app.post('/profiles/:id/navigate',async(q,r)=>{const s=sessions.get(q.params.id),url=q.body?.url;if(!s)return r.status(404).json({error:'Perfil não está em execução'});if(!allowed(url))return r.status(400).json({error:'Navegação limitada aos domínios oficiais do Facebook'});try{await s.page.goto(url,{waitUntil:'domcontentloaded',timeout:45000});r.json({status:'navigated',url:s.page.url()})}catch(e){r.status(500).json({error:e.message})}});
app.post('/profiles/:id/stop',async(q,r)=>{const s=sessions.get(q.params.id);if(s){try{await s.ctx.close()}catch{}sessions.delete(q.params.id)}r.json({id:q.params.id,status:'stopped'})});
// ========== Preencher formulário de criação de Portfólio Empresarial ==========
app.post('/profiles/:id/fill-portfolio-form', async (q, r) => {
  const s = sessions.get(q.params.id);
  if (!s) return r.status(404).json({ error: 'Perfil não está em execução' });

  const { portfolioName, firstName, lastName, email } = q.body || {};
  if (!portfolioName || !firstName || !lastName || !email) {
    return r.status(400).json({ error: 'Informe portfolioName, firstName, lastName e email' });
  }

  try {
    const page = s.page;
    await page.waitForTimeout(2000);

    // Tenta encontrar e clicar em "Create a business portfolio" se ainda não estiver no formulário
    const createButtons = [
      'text=Create a business portfolio',
      'text=Criar um portfólio empresarial',
      'text=Create portfolio',
      'text=Criar portfólio',
      '[aria-label*="Create a business portfolio"]',
      'div[role="button"]:has-text("Create a business portfolio")',
      'div[role="button"]:has-text("Criar um portfólio")'
    ];

    for (const sel of createButtons) {
      try {
        const btn = page.locator(sel).first();
        if (await btn.isVisible({ timeout: 1500 })) {
          await btn.click();
          await page.waitForTimeout(1500);
          break;
        }
      } catch {}
    }

    // Preenche os campos (tenta vários seletores comuns da Meta)
    const fillField = async (selectors, value) => {
      for (const sel of selectors) {
        try {
          const el = page.locator(sel).first();
          if (await el.isVisible({ timeout: 1200 })) {
            await el.click({ clickCount: 3 });
            await el.fill('');
            await el.type(value, { delay: 40 });
            return true;
          }
        } catch {}
      }
      return false;
    };

    const byLabel = (...names) => names.map(n =>
      `xpath=//label[normalize-space(.)="${n}"]//input | //input[@id=//label[normalize-space(.)="${n}"]/@for]`);

    // O Meta abre o formulário sozinho (modal) alguns segundos depois do Business Home carregar: espera até 25 s.
    await Promise.any([
      ...byLabel('Tên hồ sơ doanh nghiệp', 'Business portfolio name', 'Business name', 'Nome do portfólio empresarial', 'Nome da empresa')
        .map(sel => page.locator(sel).first().waitFor({ state: 'visible', timeout: 25000 })),
      page.locator('input[type="text"]:visible').nth(3).waitFor({ state: 'visible', timeout: 25000 })
    ]).catch(() => {});

    const nameFilled = await fillField([
      ...byLabel('Tên hồ sơ doanh nghiệp', 'Business portfolio name', 'Business name', 'Nome do portfólio empresarial', 'Nome da empresa'),
      'input[name="business_name"]',
      'input[aria-label*="business name" i]',
      'input[aria-label*="nome do portfólio" i]',
      'input[aria-label*="Business name" i]',
      'input[placeholder*="business" i]',
      'input[placeholder*="Business name" i]',
      'label:has-text("Business name") + input',
      'label:has-text("Nome") + input',
      'input[type="text"]'
    ], portfolioName);

    const firstFilled = await fillField([
      ...byLabel('Tên', 'First name', 'Nome', 'Primeiro nome'),
      'input[name="first_name"]',
      'input[aria-label*="first name" i]',
      'input[aria-label*="nome" i]',
      'input[placeholder*="First" i]',
      'input[name="firstname"]'
    ], firstName);

    const lastFilled = await fillField([
      ...byLabel('Họ', 'Last name', 'Sobrenome'),
      'input[name="last_name"]',
      'input[aria-label*="last name" i]',
      'input[aria-label*="sobrenome" i]',
      'input[placeholder*="Last" i]',
      'input[name="lastname"]'
    ], lastName);

    const emailFilled = await fillField([
      ...byLabel('Email doanh nghiệp', 'Business email', 'E-mail comercial', 'Email comercial'),
      'input[name="email"]',
      'input[type="email"]',
      'input[aria-label*="email" i]',
      'input[aria-label*="e-mail" i]',
      'input[placeholder*="email" i]'
    ], email);

    let [n1, n2, n3, n4] = [nameFilled, firstFilled, lastFilled, emailFilled];
    if (!(n1 || n2 || n3 || n4)) {
      const boxes = page.locator('input[type="text"]:visible');
      if (await boxes.count() === 4) {
        const vals = [portfolioName, firstName, lastName, email];
        for (let i = 0; i < 4; i++) { await boxes.nth(i).click({ clickCount: 3 }); await boxes.nth(i).fill(''); await boxes.nth(i).type(vals[i], { delay: 40 }); }
        [n1, n2, n3, n4] = [true, true, true, true];
      }
    }
    const anyFilled = n1 || n2 || n3 || n4;
    r.json({
      status: anyFilled ? 'filled' : 'not_found',
      fields: {
        portfolioName: n1,
        firstName: n2,
        lastName: n3,
        email: n4
      },
      message: anyFilled ? 'Campos preenchidos quando encontrados. Verifique na tela e clique em Criar se necessário.' : 'Nenhum campo do formulário foi encontrado. Abra o formulário de criação do portfólio no perfil e preencha manualmente.'
    });
  } catch (e) {
    r.status(500).json({ error: e.message });
  }
});

// ========== Diagnóstico (somente leitura): lista os campos visíveis da página aberta ==========
// Não devolve valores digitados, nem cookies, nem o conteúdo da página: só atributos de campos e botões.
app.get('/profiles/:id/inspect-form', async (q, r) => {
  const s = sessions.get(q.params.id);
  if (!s) return r.status(404).json({ error: 'Perfil não está em execução' });
  try {
    const page = s.page;
    const u = new URL(page.url());
    const fields = await page.evaluate(() => {
      const vis = el => { const b = el.getBoundingClientRect(); const st = getComputedStyle(el); return b.width > 0 && b.height > 0 && st.visibility !== 'hidden' && st.display !== 'none'; };
      const lab = el => (el.labels && el.labels[0]?.innerText) || el.closest('label')?.innerText || '';
      return [...document.querySelectorAll('input,textarea,select,[role="textbox"],[contenteditable="true"],button,[role="button"]')]
        .filter(vis).slice(0, 60).map(el => ({
          tag: el.tagName.toLowerCase(), type: el.getAttribute('type') || '', name: el.getAttribute('name') || '', id: el.id || '',
          ariaLabel: el.getAttribute('aria-label') || '', placeholder: el.getAttribute('placeholder') || '', role: el.getAttribute('role') || '',
          label: lab(el).slice(0, 60), text: (el.tagName === 'BUTTON' || el.getAttribute('role') === 'button') ? (el.innerText || '').slice(0, 50) : ''
        }));
    });
    r.json({ host: u.hostname, path: u.pathname, title: (await page.title()).slice(0, 80), count: fields.length, fields });
  } catch (e) { r.status(500).json({ error: e.message }); }
});

app.listen(port,()=>console.log('Browser service on',port));

process.on('unhandledRejection',e=>console.error('unhandledRejection',e?.message||e));process.on('uncaughtException',e=>console.error('uncaughtException',e?.message||e));
