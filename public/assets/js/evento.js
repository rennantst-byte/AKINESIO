(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = (n) => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const cfg = window.KT_CONFIG || {};
  const db = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY, { auth: { persistSession: false } });
  const app = $('#app');
  const reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const IC = {
    cal: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/></svg>',
    clock: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
    pin: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
    lock: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>'
  };
  let tt = 0;
  function toast(m, bad) { const t = $('#toast'); t.textContent = m; t.className = 'toast' + (bad ? ' bad' : ''); t.hidden = true; void t.offsetWidth; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => { t.hidden = true; }, 4000); }
  const TERMO_PADRAO = 'Declaro que estou em boas condições de saúde para participar da atividade e que informei ao profissional qualquer alergia a adesivos, lesão de pele, ferida aberta, trombose, câncer ativo, gestação ou outra condição que possa contraindicar o uso de bandagem elástica.\n\nEntendo que a bandagem é um recurso de suporte e não substitui avaliação médica ou fisioterapêutica.\n\nAutorizo a Kinesio Therapy a realizar a aplicação e a retirar a bandagem em caso de irritação.';

  const q = new URLSearchParams(location.search);
  const slug = q.get('e'), idParam = q.get('id');
  let E = null, G = [], V = {}, sel = null, timer = 0;

  const dataLonga = (d) => new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const dataCurta = (d) => new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
  const mapa = () => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([E.endereco, E.local].filter(Boolean).join(', '));

  async function carregar() {
    if (!slug && !idParam) return erro('Link de evento incompleto.', 'Confira se o endereço foi copiado inteiro.');
    let qy = db.from('eventos').select('*').eq('ativo', true);
    qy = slug ? qy.eq('slug', slug) : qy.eq('id', idParam);
    const { data: ev, error } = await qy.maybeSingle();
    if (error || !ev) return erro('Evento não encontrado', 'Este evento não existe ou não está mais disponível.');
    E = ev; document.title = E.nome + ' | Kinesio Therapy';
    const [{ data: gs }, { data: vs }, { data: c }] = await Promise.all([
      db.from('ingressos').select('*').eq('evento_id', E.id).eq('ativo', true).order('ordem').order('preco'),
      db.rpc('vagas_evento', { p_evento: E.id }),
      db.from('config').select('whatsapp').eq('id', 1).maybeSingle()
    ]);
    G = gs || []; V = {}; (vs || []).forEach((v) => { V[v.ingresso_id] = v.restantes; });
    E._whats = c && c.whatsapp;
    pagina();
  }
  function erro(t, d) {
    app.innerHTML = '<div class="full center"><div class="glass" style="text-align:center;align-items:center"><img src="/assets/img/logo.png" alt="" class="login-logo" style="align-self:center"><h1 class="disp" style="font-size:40px">' + esc(t) + '</h1><p class="muted">' + esc(d) + '</p><a class="btn primary" href="/">Ir para o site</a></div></div>';
  }

  function estado() {
    const hoje = new Date(); const fim = new Date(E.data + 'T23:59:59');
    if (fim < hoje) return { aberto: false, txt: 'Evento encerrado' };
    if (!E.inscricoes_abertas) return { aberto: false, txt: 'Inscrições fechadas' };
    if (E.inscricoes_ate && new Date(E.inscricoes_ate) < hoje) return { aberto: false, txt: 'Prazo de inscrição encerrado' };
    const vendaveis = G.filter(disponivel);
    if (!G.length) return { aberto: false, txt: 'Inscrições em breve' };
    if (!vendaveis.length) return { aberto: false, txt: 'Vagas esgotadas' };
    return { aberto: true };
  }
  function disponivel(g) {
    if (g.vendas_ate && new Date(g.vendas_ate) < new Date()) return false;
    return V[g.id] === null || V[g.id] === undefined ? true : V[g.id] > 0;
  }

  function pagina() {
    const st = estado(), capa = /^https:\/\//.test(E.capa_url || '') ? E.capa_url : '/assets/img/argola.jpg';
    const menor = G.filter(disponivel).reduce((m, g) => Math.min(m, Number(g.preco)), Infinity);
    const totalRest = G.reduce((a, g) => (V[g.id] == null ? a : a + V[g.id]), 0), temLimite = G.some((g) => V[g.id] != null);
    app.innerHTML =
      '<section class="ev-hero"><img src="' + esc(capa) + '" alt=""><div class="ev-hero-in">' +
      '<span class="muted enter">Kinesio Therapy apresenta</span><h1 class="disp enter-2">' + esc(E.nome) + '</h1>' +
      '<div class="chips enter-3"><span class="chip">' + IC.cal + esc(dataLonga(E.data)) + '</span>' + (E.horario ? '<span class="chip">' + IC.clock + esc(E.horario) + '</span>' : '') + (E.local ? '<span class="chip">' + IC.pin + esc(E.local) + '</span>' : '') + '</div>' +
      '<div class="count enter-3" id="count" aria-label="Contagem regressiva"></div>' +
      '<div class="enter-4" style="display:flex;gap:12px;flex-wrap:wrap;align-items:center">' +
      (st.aberto ? '<button class="btn primary big" data-participar>Participar</button>' + (temLimite && totalRest <= 20 ? '<span class="status-pill wait"><span class="pulse"></span>Restam ' + totalRest + (totalRest === 1 ? ' vaga' : ' vagas') + '</span>' : '')
        : '<span class="status-pill bad">' + esc(st.txt) + '</span>') + '</div></div></section>' +
      '<section class="ev-body"><div class="enter-2">' +
      '<h2 class="disp" style="font-size:44px;margin-bottom:14px">Sobre o evento</h2>' +
      '<p class="ev-desc">' + esc(E.descricao || E.tipo || 'Aplicação de bandagem funcional com a equipe Kinesio Therapy.') + '</p>' +
      (G.length ? '<h2 class="disp" style="font-size:36px;margin:40px 0 14px">Valores</h2><div class="tickets">' + G.map((g) => {
        const ok = disponivel(g);
        return '<div class="ticket' + (ok ? '' : ' off') + '" style="cursor:default;grid-template-columns:minmax(0,1fr) auto"><div><strong style="font-size:18px">' + esc(g.nome) + '</strong>' + (g.descricao ? '<div class="muted small">' + esc(g.descricao) + '</div>' : '') +
          '<div class="v">' + (!ok ? (g.vendas_ate && new Date(g.vendas_ate) < new Date() ? 'Vendas encerradas' : 'Esgotado') : V[g.id] != null ? 'Restam ' + V[g.id] + ' vagas' : 'Vagas disponíveis') + (g.vendas_ate && ok ? '. Até ' + new Date(g.vendas_ate).toLocaleDateString('pt-BR') : '') + '</div></div><div class="p">' + (Number(g.preco) ? brl(g.preco) : 'Grátis') + '</div></div>';
      }).join('') + '</div>' : '') +
      '</div><aside class="info-card enter-3">' +
      (isFinite(menor) ? '<div><span class="muted small">A partir de</span><div class="price-from">' + (menor ? brl(menor) : 'Grátis') + '</div></div>' : '') +
      '<div class="info-row"><span class="ic">' + IC.cal + '</span><div><strong>' + esc(dataLonga(E.data)) + '</strong>' + (E.horario ? '<span class="muted small">' + esc(E.horario) + '</span>' : '') + '</div></div>' +
      (E.local || E.endereco ? '<div class="info-row"><span class="ic">' + IC.pin + '</span><div><strong>' + esc(E.local || '') + '</strong>' + (E.endereco ? '<span class="muted small" style="display:block">' + esc(E.endereco) + '</span>' : '') + '<a class="link" href="' + mapa() + '" target="_blank" rel="noopener">Ver no mapa</a></div></div>' : '') +
      (st.aberto ? '<button class="btn primary big" data-participar>Participar</button><div class="secure">' + IC.lock + 'Pagamento seguro por Pix ou cartão</div>' : '<span class="status-pill bad" style="align-self:flex-start">' + esc(st.txt) + '</span>') +
      '<a class="btn ghost" href="' + esc(compartilhar()) + '" target="_blank" rel="noopener">Compartilhar no WhatsApp</a></aside></section>';
    $$('[data-participar]').forEach((b) => b.addEventListener('click', inscrever));
    const tc = $('#top-cta'); tc.hidden = !st.aberto; tc.onclick = inscrever;
    contagem();
  }
  function compartilhar() { return 'https://wa.me/?text=' + encodeURIComponent(E.nome + ' (' + dataCurta(E.data) + '). Inscrições: ' + location.href); }
  function contagem() {
    clearInterval(timer);
    const box = $('#count'); if (!box) return;
    const alvo = new Date(E.data + 'T' + (/^\d{1,2}:\d{2}/.test(E.horario || '') ? E.horario.match(/^\d{1,2}:\d{2}/)[0].padStart(5, '0') : '07:00') + ':00-03:00');
    const tick = () => {
      const ms = alvo - new Date(); if (ms <= 0) { box.innerHTML = ''; clearInterval(timer); return; }
      const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60, s = Math.floor(ms / 1e3) % 60;
      box.innerHTML = [[d, 'dias'], [h, 'horas'], [m, 'min'], [s, 'seg']].map(([n, l]) => '<div><b>' + String(n).padStart(2, '0') + '</b><span>' + l + '</span></div>').join('');
    };
    tick(); timer = setInterval(tick, 1000);
  }

  // ---------- Passo 2: valores e dados ----------
  function inscrever() {
    clearInterval(timer); $('#top-cta').hidden = true;
    const vendaveis = G.filter(disponivel); if (!sel || !vendaveis.find((g) => g.id === sel)) sel = vendaveis.length === 1 ? vendaveis[0].id : null;
    app.innerHTML = '<div class="page" style="max-width:980px;padding-top:100px">' +
      '<button class="link enter" data-voltar>Voltar para o evento</button>' +
      '<div class="hello enter" style="margin-top:6px"><div><span class="muted">' + esc(E.nome) + ', ' + esc(dataCurta(E.data)) + '</span><h1 class="disp">Sua inscrição</h1></div></div>' +
      '<form id="f-ins" novalidate style="display:flex;flex-direction:column;gap:28px">' +
      '<section class="enter-2"><div class="steps"><b>1</b> Escolha a opção</div><div class="tickets" role="radiogroup" aria-label="Opções de inscrição">' + G.map((g) => {
        const ok = disponivel(g);
        return '<button type="button" role="radio" class="ticket' + (ok ? '' : ' off') + '" data-g="' + g.id + '" aria-checked="' + (sel === g.id) + '"' + (ok ? '' : ' disabled aria-disabled="true"') + '><span class="dot" aria-hidden="true"></span><div><strong style="font-size:18px">' + esc(g.nome) + '</strong>' + (g.descricao ? '<div class="muted small">' + esc(g.descricao) + '</div>' : '') +
          '<div class="v">' + (ok ? (V[g.id] != null ? 'Restam ' + V[g.id] + ' vagas' : 'Vagas disponíveis') : 'Indisponível') + '</div></div><span class="p">' + (Number(g.preco) ? brl(g.preco) : 'Grátis') + '</span></button>';
      }).join('') + '</div></section>' +
      '<section class="enter-3"><div class="steps"><b>2</b> Seus dados</div><div class="form-grid">' +
      '<label class="span2">Nome completo<input name="nome" autocomplete="name" required maxlength="120"></label>' +
      '<label>CPF<input name="cpf" inputmode="numeric" autocomplete="off" required maxlength="14" placeholder="000.000.000-00"></label>' +
      '<label>WhatsApp<input name="whatsapp" inputmode="tel" autocomplete="tel" required maxlength="16" placeholder="(85) 99999-9999"></label>' +
      '<label class="span2">E-mail<input name="email" type="email" autocomplete="email" required maxlength="120"><span class="muted small">O comprovante do pagamento chega neste e-mail.</span></label></div></section>' +
      '<section class="enter-4"><div class="steps"><b>3</b> Termo e confirmação</div>' +
      '<div class="termo" tabindex="0" aria-label="Termo de responsabilidade">' + esc(E.termo || TERMO_PADRAO) + '</div>' +
      '<div style="display:flex;flex-direction:column;gap:12px;margin-top:14px">' +
      '<label class="check"><input type="checkbox" name="termo"> Li e aceito o termo de responsabilidade.</label>' +
      '<label class="check"><input type="checkbox" name="lgpd"> Autorizo o uso dos meus dados para a inscrição e contato sobre este evento, conforme a LGPD.</label></div>' +
      '<div class="total" style="margin-top:20px"><span class="muted">Total</span><b id="total">' + brl(0) + '</b></div>' +
      '<p class="err" role="alert"></p>' +
      '<button class="btn primary big" type="submit" id="btn-pagar" style="width:100%">Ir para o pagamento</button>' +
      '<div class="secure" style="margin-top:12px">' + IC.lock + 'Pix ou cartão de crédito em até 12x pelo Mercado Pago. Sua vaga fica reservada por 30 minutos.</div></section>' +
      '</form></div>';
    window.scrollTo({ top: 0, behavior: reduz ? 'auto' : 'smooth' });
    const f = $('#f-ins');
    $('[data-voltar]').onclick = () => { pagina(); window.scrollTo({ top: 0 }); };
    const atualizar = () => {
      $$('.ticket[data-g]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.g === sel)));
      const g = G.find((x) => x.id === sel); $('#total').textContent = g ? (Number(g.preco) ? brl(g.preco) : 'Grátis') : brl(0);
      $('#btn-pagar').textContent = g && !Number(g.preco) ? 'Confirmar inscrição' : 'Ir para o pagamento';
    };
    $$('.ticket[data-g]').forEach((b) => b.addEventListener('click', () => { if (b.disabled) return; sel = b.dataset.g; atualizar(); }));
    f.cpf.addEventListener('input', () => { const d = f.cpf.value.replace(/\D/g, '').slice(0, 11); f.cpf.value = d.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2'); });
    f.whatsapp.addEventListener('input', () => { const d = f.whatsapp.value.replace(/\D/g, '').slice(0, 11); f.whatsapp.value = d.length > 6 ? '(' + d.slice(0, 2) + ') ' + d.slice(2, d.length - 4) + '-' + d.slice(-4) : d.length > 2 ? '(' + d.slice(0, 2) + ') ' + d.slice(2) : d; });
    atualizar();
    f.onsubmit = async (e) => {
      e.preventDefault(); const err = $('.err', f); err.textContent = '';
      if (!sel) return err.textContent = 'Escolha uma opção de inscrição.';
      if (f.nome.value.trim().split(/\s+/).length < 2) return err.textContent = 'Informe o nome completo.';
      if (f.cpf.value.replace(/\D/g, '').length !== 11) return err.textContent = 'Informe o CPF com 11 números.';
      if (f.whatsapp.value.replace(/\D/g, '').length < 10) return err.textContent = 'Informe o WhatsApp com DDD.';
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.value.trim())) return err.textContent = 'Informe um e-mail válido.';
      if (!f.termo.checked || !f.lgpd.checked) return err.textContent = 'Para se inscrever, aceite o termo e o uso dos dados.';
      const b = $('#btn-pagar'); b.disabled = true; b.textContent = 'Reservando sua vaga…';
      try {
        const { data, error } = await db.functions.invoke('inscricao', { body: { acao: 'criar', ingresso_id: sel, nome: f.nome.value, cpf: f.cpf.value, whatsapp: f.whatsapp.value, email: f.email.value, aceite_termo: true, aceite_lgpd: true, origem: location.origin } });
        let r = data;
        if (error) { try { r = await error.context.json(); } catch (x) { r = { erro: 'Não foi possível concluir agora. Tente de novo.' }; } }
        if (!r || r.erro) throw new Error((r && r.erro) || 'Não foi possível concluir agora.');
        const conf = '/evento/confirmacao/?i=' + encodeURIComponent(r.id) + '&t=' + encodeURIComponent(r.token);
        try { localStorage.setItem('kt_ins_' + E.id, conf); } catch (x) {}
        if (r.pagar) { b.textContent = 'Abrindo o pagamento…'; location.href = r.pagar; return; }
        location.href = conf;
      } catch (x) {
        b.disabled = false; atualizar(); err.textContent = x.message;
        if (/esgot|vagas/i.test(x.message)) { const { data: vs } = await db.rpc('vagas_evento', { p_evento: E.id }); (vs || []).forEach((v) => { V[v.ingresso_id] = v.restantes; }); }
      }
    };
  }

  carregar();
})();
