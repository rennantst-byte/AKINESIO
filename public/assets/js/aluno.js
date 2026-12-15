(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtNota = (n) => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
  const fmtData = (d) => new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
  const reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FOTOS = ['/assets/img/corda.jpg', '/assets/img/muro.jpg', '/assets/img/pneus.jpg', '/assets/img/argola.jpg', '/assets/img/futebol.jpg'];
  const fotoCurso = (id) => FOTOS[[...String(id)].reduce((a, c) => a + c.charCodeAt(0), 0) % FOTOS.length];
  const ICO = {
    check: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    play: '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>',
    chev: '<svg class="chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
    pdf: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
    lock: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#777" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>'
  };
  const medalIco = (tipo) => {
    const p = {
      inicio: '<path d="M5 19l5-6 3 3 6-8"/><path d="M15 8h4v4"/>',
      modulo: '<path d="M4 7l8-4 8 4-8 4z"/><path d="M4 12l8 4 8-4M4 17l8 4 8-4"/>',
      curso: '<path d="M4 20h16M6 20V9l6-5 6 5v11"/><path d="M10 20v-5h4v5"/>',
      aprovado: '<circle cx="12" cy="9" r="5"/><path d="M8.5 13l-1.5 8 5-3 5 3-1.5-8"/>',
      dez: '<path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
      duvida: '<path d="M4 5h16v11H9l-5 4z"/><path d="M10 9.5a2 2 0 1 1 2.5 2c-.4.1-.5.4-.5.8M12 14.2v.1"/>'
    }[tipo] || '';
    return '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#F2F2F2" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
  };

  const cfg = window.KT_CONFIG || {};
  const db = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY);
  const VIEWS = ['loading', 'login', 'setpass', 'app'];
  const show = (v) => VIEWS.forEach((n) => { $('#v-' + n).hidden = n !== v; });
  const main = $('#conteudo');
  let user = null, tt = 0, D = null, C = null, yt = null;

  // abertura só uma vez por sessão
  try { if (sessionStorage.getItem('kt_intro')) $('#intro').classList.add('skip'); sessionStorage.setItem('kt_intro', '1'); } catch (e) {}

  function toast(msg, bad) { const t = $('#toast'); t.textContent = msg; t.className = 'toast' + (bad ? ' bad' : ''); t.hidden = true; void t.offsetWidth; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => { t.hidden = true; }, 3600); }
  const setErr = (f, m) => { $('.err', f).textContent = m || ''; };
  const traduz = (m) => {
    m = String(m || '');
    if (/Invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.';
    if (/rate limit|too many/i.test(m)) return 'Muitas tentativas seguidas. Aguarde alguns minutos.';
    if (/Password should contain|weak_password|at least one character/i.test(m)) return 'A senha precisa ter letras maiúsculas, minúsculas e números.';
    if (/Password should be at least/i.test(m)) return 'A senha está curta demais. Use pelo menos 8 caracteres.';
    if (/should be different/i.test(m)) return 'A nova senha precisa ser diferente da atual.';
    if (/Failed to fetch|NetworkError/i.test(m)) return 'Sem conexão. Verifique sua internet e tente de novo.';
    return m || 'Algo deu errado. Tente de novo.';
  };
  const spin = () => '<div class="center" style="min-height:40vh"><div class="spinner"></div></div>';

  // ---------- Login e senha ----------
  $('#f-login').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target, b = $('button[type=submit]', f);
    if (!f.email.value.trim() || !f.senha.value) return setErr(f, 'Preencha e-mail e senha.');
    setErr(f); b.disabled = true; b.textContent = 'Entrando…';
    const { error } = await db.auth.signInWithPassword({ email: f.email.value.trim(), password: f.senha.value });
    b.disabled = false; b.textContent = 'Entrar';
    if (error) return setErr(f, traduz(error.message));
    f.senha.value = ''; iniciar();
  });
  $$('[data-logout]').forEach((b) => b.addEventListener('click', async () => { pararYt(); await db.auth.signOut(); show('login'); }));
  $('#btn-senha').addEventListener('click', () => show('setpass'));
  $('#skip-pass').addEventListener('click', () => show('app'));
  $('#f-setpass').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target, b = $('button[type=submit]', f);
    if (f.senha.value.length < 8) return setErr(f, 'A senha precisa ter pelo menos 8 caracteres.');
    if (f.senha.value !== f.senha2.value) return setErr(f, 'As duas senhas não são iguais.');
    setErr(f); b.disabled = true;
    const { error } = await db.auth.updateUser({ password: f.senha.value, data: { senha_trocada: true } });
    b.disabled = false;
    if (error) return setErr(f, traduz(error.message));
    f.reset(); toast('Senha salva.'); show('app');
  });

  async function iniciar() {
    show('loading');
    const { data: { session } } = await db.auth.getSession();
    if (!session) return show('login');
    user = session.user;
    const nome = (user.user_metadata && user.user_metadata.nome) || user.email;
    $('#avatar').textContent = nome.trim().split(/\s+/).slice(0, 2).map((p) => p[0] || '').join('').toUpperCase();
    show(user.user_metadata && user.user_metadata.senha_trocada ? 'app' : 'setpass');
    await carregarTudo(); inicio();
  }

  // ---------- Navegação ----------
  $$('[data-nav]').forEach((b) => b.addEventListener('click', () => { pararYt(); b.dataset.nav === 'conquistas' ? conquistas() : inicio(); }));
  function marcarNav(n) { $$('.nav [data-nav]').forEach((b) => { if (b.dataset.nav === n) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }); }

  // ---------- Dados ----------
  async function carregarTudo() {
    const { data: mats } = await db.from('matriculas').select('curso_id, cursos(id,titulo,descricao,carga_horaria,nota_minima)').eq('aluno_id', user.id).eq('ativo', true);
    const cursos = (mats || []).map((m) => m.cursos).filter(Boolean), ids = cursos.map((c) => c.id);
    let mods = [], aulas = [], prog = [], ents = [], certs = [], avisos = [], duvs = [];
    if (ids.length) {
      [{ data: mods }, { data: aulas }, { data: prog }, { data: ents }, { data: certs }, { data: avisos }, { data: duvs }] = await Promise.all([
        db.from('modulos').select('*').in('curso_id', ids).order('ordem').order('criado_em'),
        db.from('aulas').select('*').in('curso_id', ids).order('ordem').order('criado_em'),
        db.from('progresso').select('aula_id,curso_id,concluida_em').eq('aluno_id', user.id),
        db.from('entregas').select('*').eq('aluno_id', user.id),
        db.from('certificados').select('curso_id,codigo').eq('aluno_id', user.id),
        db.from('avisos').select('*').in('curso_id', ids).order('criado_em', { ascending: false }).limit(30),
        db.from('duvidas').select('id,aula_id,curso_id,resposta,respondida_em').eq('aluno_id', user.id)
      ]);
    }
    D = { cursos, mods: mods || [], aulas: aulas || [], prog: prog || [], ents: ents || [], certs: certs || [], avisos: avisos || [], duvs: duvs || [] };
  }
  function cursoInfo(c) {
    const mods = D.mods.filter((m) => m.curso_id === c.id), ordem = [];
    mods.forEach((m) => D.aulas.filter((a) => a.modulo_id === m.id).forEach((a) => ordem.push(a)));
    const feitas = new Set(D.prog.filter((p) => p.curso_id === c.id).map((p) => p.aula_id));
    const pct = ordem.length ? Math.round(100 * ordem.filter((a) => feitas.has(a.id)).length / ordem.length) : 0;
    return { mods, aulas: ordem, feitas, pct, ent: D.ents.find((e) => e.curso_id === c.id), cert: D.certs.find((x) => x.curso_id === c.id) };
  }

  // ---------- Conquistas ----------
  function listarConquistas() {
    const out = [];
    D.cursos.forEach((c) => {
      const i = cursoInfo(c), nF = i.aulas.filter((a) => i.feitas.has(a.id)).length;
      out.push({ id: c.id + ':inicio', tipo: 'inicio', t: 'Primeiro passo', d: 'Concluiu a primeira aula de ' + c.titulo, on: nF > 0 });
      i.mods.forEach((m) => {
        const as = i.aulas.filter((a) => a.modulo_id === m.id);
        if (as.length) out.push({ id: c.id + ':mod:' + m.id, tipo: 'modulo', t: m.titulo, d: 'Módulo concluído em ' + c.titulo, on: as.every((a) => i.feitas.has(a.id)) });
      });
      out.push({ id: c.id + ':curso', tipo: 'curso', t: 'Curso concluído', d: 'Assistiu todas as aulas de ' + c.titulo, on: i.aulas.length > 0 && nF === i.aulas.length });
      out.push({ id: c.id + ':aprovado', tipo: 'aprovado', t: 'Certificado', d: 'Aprovado na atividade de ' + c.titulo, on: !!(i.ent && i.ent.aprovado), cert: i.cert });
      out.push({ id: c.id + ':dez', tipo: 'dez', t: 'Nota máxima', d: 'Tirou 10 em ' + c.titulo, on: !!(i.ent && Number(i.ent.nota) === 10) });
    });
    out.push({ id: 'duvida', tipo: 'duvida', t: 'Curioso', d: 'Mandou a primeira dúvida ao professor', on: D.duvs.length > 0 });
    return out;
  }
  const chaveVistas = () => 'kt_ach_' + user.id;
  function vistas() { try { return JSON.parse(localStorage.getItem(chaveVistas()) || 'null'); } catch (e) { return null; } }
  function checarConquistas() {
    const lista = listarConquistas().filter((x) => x.on), seen = vistas();
    const novas = seen ? lista.filter((x) => !seen.includes(x.id)) : lista.filter((x) => x.tipo === 'aprovado');
    try { localStorage.setItem(chaveVistas(), JSON.stringify(lista.map((x) => x.id))); } catch (e) {}
    if (!novas.length) return;
    const peso = { aprovado: 5, dez: 4, curso: 3, modulo: 2, inicio: 1, duvida: 0 };
    novas.sort((a, b) => peso[b.tipo] - peso[a.tipo]);
    comemorar(novas[0], novas.slice(1));
  }
  function comemorar(c, extras) {
    $('#cel-medal').innerHTML = '<span>' + medalIco(c.tipo) + '</span>';
    $('#cel-t').textContent = c.t; $('#cel-d').textContent = c.d;
    $('#cel-extra').innerHTML = (c.cert ? '<a class="btn ghost" href="/certificado/?c=' + encodeURIComponent(c.cert.codigo) + '" target="_blank" rel="noopener">Abrir certificado</a>' : '') +
      (extras && extras.length ? '<span>E mais: ' + extras.map((x) => esc(x.t)).join(', ') + '</span>' : '');
    $('#celebra').hidden = false; $('#cel-ok').focus();
    if (!reduz) confete();
  }
  $('#cel-ok').addEventListener('click', () => { $('#celebra').hidden = true; });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#celebra').hidden) $('#celebra').hidden = true; });
  function confete() {
    const cv = $('#confete'), ctx = cv.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cores = ['#FFC21A', '#F7801E', '#E8263A', '#8A2BE2', '#1F6FE5', '#1FC8E6', '#F2F2F2'];
    const ps = Array.from({ length: 160 }, () => ({ x: innerWidth / 2 + (Math.random() - .5) * 120, y: innerHeight * .45, vx: (Math.random() - .5) * 16, vy: -Math.random() * 16 - 4, r: Math.random() * 6 + 3, c: cores[Math.random() * cores.length | 0], rot: Math.random() * 6, vr: (Math.random() - .5) * .3 }));
    const t0 = performance.now();
    (function frame(t) {
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      ps.forEach((p) => { p.vy += .35; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.rot += p.vr; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c; ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); ctx.restore(); });
      if (t - t0 < 3200 && !$('#celebra').hidden) requestAnimationFrame(frame); else ctx.clearRect(0, 0, innerWidth, innerHeight);
    })(t0);
  }

  // ---------- Início ----------
  function inicio() {
    marcarNav('inicio'); C = null;
    const nome = ((user.user_metadata && user.user_metadata.nome) || '').split(' ')[0];
    if (!D.cursos.length) {
      main.innerHTML = '<div class="hello enter"><div><span class="muted">Bem-vindo' + (nome ? ', ' + esc(nome) : '') + '</span><h1 class="disp">Seus treinamentos</h1></div></div>' +
        '<div class="empty enter-2">Você ainda não tem cursos liberados. Se já fez a inscrição, fale com a Kinesio Therapy pelo WhatsApp: o acesso é liberado depois da confirmação do pagamento.</div>';
      return;
    }
    const ultimo = D.prog.slice().sort((a, b) => String(b.concluida_em).localeCompare(String(a.concluida_em)))[0];
    let cont = null;
    for (const c of D.cursos) {
      const i = cursoInfo(c), prox = i.aulas.find((a) => !i.feitas.has(a.id));
      if (prox && (!cont || (ultimo && ultimo.curso_id === c.id))) cont = { c, a: prox, i };
    }
    const lst = listarConquistas(), on = lst.filter((x) => x.on).length;
    main.innerHTML =
      '<div class="hello enter"><div><span class="muted">Bem-vindo de volta' + (nome ? ', ' + esc(nome) : '') + '</span><h1 class="disp">' + (cont ? 'Bora continuar?' : 'Seus treinamentos') + '</h1></div>' +
      '<button class="btn ghost" data-go-conq>' + on + ' de ' + lst.length + ' conquistas</button></div>' +
      (cont ? '<button class="hero enter-2" data-cont><img src="' + fotoCurso(cont.c.id) + '" alt=""><div class="hero-in"><div><span class="muted">Continuar assistindo, ' + esc(cont.c.titulo) + '</span><h2 class="disp">' + esc(cont.a.titulo) + '</h2>' +
        '<div style="display:flex;gap:14px;align-items:center;margin-top:12px;max-width:420px"><div style="flex:1;height:6px;border-radius:3px;background:rgba(255,255,255,.15);overflow:hidden"><span style="display:block;height:100%;width:' + cont.i.pct + '%;background:var(--spec)"></span></div><span class="small" style="font-variant-numeric:tabular-nums">' + cont.i.pct + '%</span></div></div>' +
        '<span class="play">' + ICO.play + '</span></div></button>' : '') +
      '<div class="sec-t enter-3"><h2 class="disp">Meus cursos</h2></div><div class="grid enter-3">' + D.cursos.map((c) => {
        const i = cursoInfo(c);
        const st = i.cert ? 'Certificado disponível' : i.ent ? (i.ent.status === 'enviada' ? 'Atividade em correção' : 'Atividade corrigida') : i.pct === 100 ? 'Atividade final liberada' : i.aulas.length + (i.aulas.length === 1 ? ' aula' : ' aulas');
        return '<button class="ccard" data-curso="' + c.id + '"><div class="ring" style="--p:0" data-p="' + i.pct + '"><b>' + i.pct + '%</b></div><div><h3>' + esc(c.titulo) + '</h3><span class="muted small">' + st + (c.carga_horaria ? '. ' + c.carga_horaria + ' h' : '') + '</span></div></button>';
      }).join('') + '</div>' +
      (D.avisos.length ? '<div class="sec-t enter-4"><h2 class="disp">Avisos do professor</h2></div><div class="avisos enter-4">' + D.avisos.slice(0, 4).map(avisoHtml).join('') + '</div>' : '');
    animarAneis();
    $$('[data-curso]', main).forEach((b) => b.addEventListener('click', () => abrirCurso(b.dataset.curso)));
    $$('.ccard', main).forEach(brilho);
    const bc = $('[data-cont]', main); if (bc) bc.addEventListener('click', () => abrirCurso(cont.c.id, cont.a.id));
    $('[data-go-conq]', main).addEventListener('click', () => conquistas());
    checarConquistas();
  }
  function avisoHtml(a) {
    const c = D.cursos.find((x) => x.id === a.curso_id);
    return '<div class="aviso"><h4>' + esc(a.titulo) + '</h4>' + (a.texto ? '<p>' + esc(a.texto) + '</p>' : '') + '<small>' + fmtData(a.criado_em) + (c && D.cursos.length > 1 ? '. ' + esc(c.titulo) : '') + '</small></div>';
  }
  function animarAneis() { requestAnimationFrame(() => requestAnimationFrame(() => $$('.ring[data-p]', main).forEach((r) => r.style.setProperty('--p', r.dataset.p)))); }
  function brilho(el) { el.addEventListener('mousemove', (e) => { const r = el.getBoundingClientRect(); el.style.setProperty('--gx', (e.clientX - r.left) + 'px'); el.style.setProperty('--gy', (e.clientY - r.top) + 'px'); }); }

  // ---------- Página de conquistas ----------
  function conquistas() {
    marcarNav('conquistas'); C = null;
    const l = listarConquistas(), on = l.filter((x) => x.on).length;
    main.innerHTML = '<div class="hello enter"><div><span class="muted">' + on + ' de ' + l.length + ' desbloqueadas</span><h1 class="disp">Conquistas</h1></div></div>' +
      (l.length ? '<div class="medals enter-2">' + l.map((x) => '<div class="medal' + (x.on ? '' : ' off') + '"><div class="m"><span>' + (x.on ? medalIco(x.tipo) : ICO.lock) + '</span></div><strong>' + esc(x.t) + '</strong><small>' + esc(x.d) + '</small>' +
        (x.on && x.cert ? '<a class="btn sm ghost" href="/certificado/?c=' + encodeURIComponent(x.cert.codigo) + '" target="_blank" rel="noopener">Certificado</a>' : '') + '</div>').join('') + '</div>'
        : '<div class="empty enter-2">As conquistas aparecem quando você tiver um curso liberado.</div>');
  }

  // ---------- Curso ----------
  function abrirCurso(id, aulaId) {
    marcarNav('inicio');
    const c = D.cursos.find((x) => x.id === id); if (!c) return inicio();
    const i = cursoInfo(c);
    C = { curso: c, ...i, abertos: new Set() };
    const alvo = aulaId || (i.aulas.find((a) => !i.feitas.has(a.id)) || i.aulas[0] || {}).id;
    renderCurso(alvo, true);
  }

  function renderCurso(aulaId, entrada) {
    pararYt();
    const { curso, mods, aulas, feitas } = C;
    if (!aulaId) { const p = aulas.find((a) => !feitas.has(a.id)) || aulas[0]; aulaId = p && p.id; }
    const aula = aulas.find((a) => a.id === aulaId); if (aula) C.abertos.add(aula.modulo_id);
    C.atual = aula ? aula.id : null;
    const n = aulas.filter((a) => feitas.has(a.id)).length, pct = aulas.length ? Math.round(100 * n / aulas.length) : 0, tudo = aulas.length > 0 && n === aulas.length;
    const ultimoAviso = D.avisos.find((x) => x.curso_id === curso.id);
    let lido = ''; try { lido = localStorage.getItem('kt_aviso_' + curso.id) || ''; } catch (e) {}
    const avisoNovo = ultimoAviso && ultimoAviso.id !== lido;
    const lista = mods.map((m) => {
      const as = aulas.filter((a) => a.modulo_id === m.id); if (!as.length) return '';
      const fm = as.filter((a) => feitas.has(a.id)).length, completo = fm === as.length, aberto = C.abertos.has(m.id);
      return '<div class="mod' + (aberto ? ' open' : '') + '" data-mod="' + m.id + '"><button class="mod-h" aria-expanded="' + aberto + '"><span class="medal-sm' + (completo ? ' on' : '') + '"' + (completo ? ' title="Módulo concluído"' : '') + '>' + (completo ? '<span style="color:#000;display:flex">' + ICO.check + '</span>' : '') + '</span><strong>' + esc(m.titulo) + '</strong><span class="muted small" style="font-variant-numeric:tabular-nums">' + fm + '/' + as.length + '</span>' + ICO.chev + '</button>' +
        '<div class="mod-bar"><span style="width:' + Math.round(100 * fm / as.length) + '%"></span></div>' +
        '<div class="mod-list"><div>' + as.map((a) => '<button class="lesson' + (feitas.has(a.id) ? ' done' : '') + '" data-aula="' + a.id + '" aria-current="' + (a.id === aulaId) + '"><span class="ck" aria-hidden="true">' + (feitas.has(a.id) ? ICO.check : '') + '</span><span>' + esc(a.titulo) + '</span><small>' + (a.duracao_min ? a.duracao_min + ' min' : '') + '</small></button>').join('') + '</div></div></div>';
    }).join('');
    const finalTxt = C.cert ? 'Ver nota e certificado' : C.ent ? 'Ver resultado da atividade' : tudo ? 'Fazer a atividade final' : 'Atividade final: conclua as aulas';
    const duvAula = aula ? D.duvs.filter((d) => d.aula_id === aula.id) : [];
    const resp = duvAula.filter((d) => d.resposta).length;
    const idx = aula ? aulas.findIndex((a) => a.id === aula.id) : -1, prox = aulas[idx + 1];
    main.innerHTML =
      '<div class="crumb' + (entrada ? ' enter' : '') + '"><button class="link" data-back>Início</button><span class="muted">/</span><span class="muted small">' + esc(curso.titulo) + '</span></div>' +
      '<div class="course-head' + (entrada ? ' enter' : '') + '"><h1 class="disp">' + esc(curso.titulo) + '</h1><div style="display:flex;gap:14px;align-items:center"><div class="ring" style="--p:' + (entrada ? 0 : pct) + '" data-p="' + pct + '"><b>' + pct + '%</b></div><div class="small muted">' + n + ' de ' + aulas.length + ' aulas' + (curso.carga_horaria ? '<br>' + curso.carga_horaria + ' horas' : '') + '</div></div></div>' +
      (avisoNovo ? '<div class="aviso-bar enter-2"><div><strong>' + esc(ultimoAviso.titulo) + '</strong>' + (ultimoAviso.texto ? '<div class="muted small" style="white-space:pre-line">' + esc(ultimoAviso.texto) + '</div>' : '') + '</div><button class="btn sm ghost" data-aviso-ok="' + ultimoAviso.id + '">Entendi</button></div>' : '') +
      '<div class="layout' + (entrada ? ' enter-2' : '') + '"><div>' +
      (aula ? '<div class="player" id="player"></div>' +
        '<div class="lesson-bar"><div><span class="muted small">Aula ' + (idx + 1) + ' de ' + aulas.length + '</span><h2>' + esc(aula.titulo) + '</h2></div><div style="display:flex;gap:8px;flex-wrap:wrap">' +
        (feitas.has(aula.id) ? '<button class="btn ghost" disabled>' + ICO.check + ' Concluída</button>' : '<button class="btn primary" id="btn-concluir">Marcar como concluída</button>') +
        (prox ? '<button class="btn ghost" data-aula-ir="' + prox.id + '">Próxima aula</button>' : '') + '</div></div>' +
        '<div class="tabs" role="tablist" aria-label="Sobre a aula"><span class="pill" aria-hidden="true"></span>' +
        '<button role="tab" data-tab="sobre" aria-selected="true">Sobre a aula</button>' +
        '<button role="tab" data-tab="mat" aria-selected="false">Materiais' + (aula.material_path ? ' <span class="cnt" style="background:#333">1</span>' : '') + '</button>' +
        '<button role="tab" data-tab="duv" aria-selected="false">Dúvidas' + (resp ? ' <span class="cnt" title="Respostas do professor">' + resp + '</span>' : '') + '</button></div>' +
        '<div id="tab-box"></div>'
        : '<div class="empty">Este curso ainda não tem aulas publicadas. Volte em breve.</div>') +
      '</div><aside class="side"><div class="side-h"><strong style="flex:1">Conteúdo do curso</strong><span class="muted small">' + pct + '%</span></div>' + lista +
      '<button class="btn ' + (tudo || C.ent ? 'primary' : 'ghost') + ' final" id="btn-final"' + (tudo || C.ent ? '' : ' disabled') + '>' + finalTxt + '</button></aside></div>';
    if (entrada) animarAneis();
    $('[data-back]', main).onclick = () => { pararYt(); inicio(); };
    $$('.mod-h', main).forEach((b) => { b.onclick = () => { const m = b.closest('.mod'), id = m.dataset.mod; m.classList.toggle('open'); const o = m.classList.contains('open'); b.setAttribute('aria-expanded', o); if (o) C.abertos.add(id); else C.abertos.delete(id); }; });
    $$('[data-aula]', main).forEach((b) => { b.onclick = () => { renderCurso(b.dataset.aula); window.scrollTo({ top: 0, behavior: reduz ? 'auto' : 'smooth' }); }; });
    const bi = $('[data-aula-ir]', main); if (bi) bi.onclick = () => { renderCurso(bi.dataset.aulaIr); window.scrollTo({ top: 0, behavior: reduz ? 'auto' : 'smooth' }); };
    const ba = $('[data-aviso-ok]', main); if (ba) ba.onclick = () => { try { localStorage.setItem('kt_aviso_' + curso.id, ba.dataset.avisoOk); } catch (e) {} ba.closest('.aviso-bar').remove(); };
    const bf = $('#btn-final'); if (bf) bf.onclick = () => { pararYt(); if (C.ent) resultado(); else atividade(); };
    if (aula) {
      montarPlayer(aula, prox);
      const bcon = $('#btn-concluir'); if (bcon) bcon.onclick = () => concluir(aula, false);
      configurarAbas(aula);
    }
  }

  // ---------- Abas da aula ----------
  function configurarAbas(aula) {
    const tabs = $('.tabs', main), pill = $('.pill', tabs);
    const mover = (b) => { pill.style.left = b.offsetLeft + 'px'; pill.style.width = b.offsetWidth + 'px'; };
    const abrir = (nome) => {
      $$('[role=tab]', tabs).forEach((b) => { const s = b.dataset.tab === nome; b.setAttribute('aria-selected', s); if (s) mover(b); });
      const box = $('#tab-box');
      if (nome === 'sobre') box.innerHTML = '<div class="panel enter">' + (aula.descricao ? '<p style="margin:0;white-space:pre-line">' + esc(aula.descricao) + '</p>' : '<p class="muted" style="margin:0">Sem descrição para esta aula.</p>') + '</div>';
      if (nome === 'mat') {
        box.innerHTML = '<div class="panel enter">' + (aula.material_path ? '<div class="file"><span class="ic">' + ICO.pdf + '</span><div style="flex:1;min-width:0"><strong style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(aula.material_nome || 'Material da aula.pdf') + '</strong><span class="muted small">PDF de apoio</span></div><button class="btn sm primary" id="baixar">Baixar</button></div>'
          : '<p class="muted" style="margin:0">Esta aula não tem material para baixar.</p>') + '</div>';
        const b = $('#baixar'); if (b) b.onclick = async () => {
          b.disabled = true;
          const { data, error } = await db.storage.from('materiais').createSignedUrl(aula.material_path, 600, { download: aula.material_nome || true });
          b.disabled = false;
          if (error || !data) return toast('Não foi possível baixar agora. Tente de novo.', true);
          window.open(data.signedUrl, '_blank', 'noopener');
        };
      }
      if (nome === 'duv') duvidas(aula, box);
    };
    $$('[role=tab]', tabs).forEach((b) => { b.onclick = () => abrir(b.dataset.tab); });
    requestAnimationFrame(() => abrir('sobre'));
  }

  async function duvidas(aula, box) {
    box.innerHTML = '<div class="panel">' + spin() + '</div>';
    const { data } = await db.from('duvidas').select('*').eq('aula_id', aula.id).eq('aluno_id', user.id).order('criado_em');
    box.innerHTML = '<div class="panel enter"><div class="qa">' + ((data || []).length ? data.map((d) =>
      '<div class="q"><small>Você, ' + fmtData(d.criado_em) + '</small><p>' + esc(d.pergunta) + '</p>' +
      (d.resposta ? '<div class="a"><small>Professor, ' + fmtData(d.respondida_em) + '</small><p>' + esc(d.resposta) + '</p></div>' : '<div class="muted small" style="margin-top:8px">Aguardando resposta do professor.</div>') + '</div>').join('')
      : '<p class="muted" style="margin:0">Ficou com dúvida nesta aula? Pergunte aqui. Só você e o professor veem.</p>') + '</div>' +
      '<form id="f-duv" style="display:flex;flex-direction:column;gap:10px;margin-top:16px" novalidate><label>Sua pergunta<textarea name="p" maxlength="2000" placeholder="Escreva sua dúvida sobre esta aula"></textarea></label><p class="err" role="alert"></p><div><button class="btn primary" type="submit">Enviar dúvida</button></div></form></div>';
    $('#f-duv').onsubmit = async (e) => {
      e.preventDefault(); const f = e.target, t = f.p.value.trim(), b = $('button', f);
      if (t.length < 3) return setErr(f, 'Escreva a sua dúvida.');
      b.disabled = true; setErr(f);
      const { error } = await db.from('duvidas').insert({ aula_id: aula.id, curso_id: aula.curso_id, pergunta: t });
      b.disabled = false;
      if (error) return setErr(f, traduz(error.message));
      D.duvs.push({ id: 'novo', aula_id: aula.id, curso_id: aula.curso_id, resposta: null });
      toast('Dúvida enviada. O professor responde por aqui.'); duvidas(aula, box); checarConquistas();
    };
  }

  // ---------- Player ----------
  function youtubeId(u) { const m = String(u || '').match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/))([A-Za-z0-9_-]{6,})/); return m ? m[1] : null; }
  function pararYt() { if (yt) { window.removeEventListener('message', yt); yt = null; } }
  async function montarPlayer(aula, prox) {
    const box = $('#player');
    const chave = 'kt_t_' + aula.id;
    if (aula.video_path) {
      const { data, error } = await db.storage.from('aulas').createSignedUrl(aula.video_path, 60 * 60 * 3);
      if (!C || C.atual !== aula.id) return;
      if (error || !data) { box.innerHTML = '<div class="vazio">Não foi possível carregar o vídeo. Recarregue a página.</div>'; return; }
      box.innerHTML = '<video controls playsinline preload="metadata" controlsList="nodownload" disablePictureInPicture></video>';
      const v = $('video', box); v.src = data.signedUrl;
      v.addEventListener('contextmenu', (e) => e.preventDefault());
      v.addEventListener('loadedmetadata', () => { let t = 0; try { t = +localStorage.getItem(chave) || 0; } catch (e) {} if (t > 5 && t < v.duration - 10) { v.currentTime = t; toast('Continuando de onde você parou.'); } });
      let ult = 0; v.addEventListener('timeupdate', () => { if (Math.abs(v.currentTime - ult) > 5) { ult = v.currentTime; try { localStorage.setItem(chave, String(Math.floor(v.currentTime))); } catch (e) {} } });
      v.addEventListener('ended', () => { try { localStorage.removeItem(chave); } catch (e) {} fimDoVideo(aula, prox); });
    } else if (youtubeId(aula.youtube_url)) {
      box.innerHTML = '<iframe id="yt" src="https://www.youtube-nocookie.com/embed/' + youtubeId(aula.youtube_url) + '?rel=0&modestbranding=1&enablejsapi=1&origin=' + encodeURIComponent(location.origin) + '" title="' + esc(aula.titulo) + '" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>';
      const fr = $('#yt', box);
      fr.addEventListener('load', () => { try { fr.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*'); } catch (e) {} });
      yt = (ev) => {
        let host = ''; try { host = new URL(ev.origin).hostname; } catch (e) { return; }
        if (!/(^|\.)youtube(-nocookie)?\.com$/.test(host)) return;
        let d; try { d = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data; } catch (e) { return; }
        if (d && d.info && d.info.playerState === 0) { pararYt(); fimDoVideo(aula, prox); }
      };
      window.addEventListener('message', yt);
    } else {
      box.innerHTML = '<div class="vazio">Esta aula ainda não tem vídeo.</div>';
    }
  }

  async function fimDoVideo(aula, prox) {
    await concluir(aula, true);
    if (!prox || !C || C.atual !== aula.id) return;
    const box = $('#player'); if (!box) return;
    const ov = document.createElement('div'); ov.className = 'next';
    const R = 38, L = 2 * Math.PI * R;
    ov.innerHTML = '<div class="cd"><svg width="84" height="84" viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="' + R + '" stroke="#2A2A2A" stroke-width="5" fill="none"/><circle class="arc" cx="42" cy="42" r="' + R + '" stroke="#1FC8E6" stroke-width="5" fill="none" stroke-linecap="round" stroke-dasharray="' + L + '" stroke-dashoffset="0"/></svg><b class="num">6</b></div>' +
      '<span class="muted small">A seguir</span><h3 class="disp">' + esc(prox.titulo) + '</h3><div style="display:flex;gap:8px"><button class="btn primary" data-go>Assistir agora</button><button class="btn ghost" data-no>Cancelar</button></div>';
    box.appendChild(ov);
    let s = 6; const arc = $('.arc', ov);
    const ir = () => { clearInterval(tick); if (C && C.atual === aula.id) renderCurso(prox.id); };
    const tick = setInterval(() => { s--; $('.num', ov).textContent = s; arc.style.transition = 'stroke-dashoffset 1s linear'; arc.style.strokeDashoffset = String(L * (1 - s / 6)); if (s <= 0) ir(); }, 1000);
    $('[data-go]', ov).onclick = ir; $('[data-no]', ov).onclick = () => { clearInterval(tick); ov.remove(); };
  }

  async function concluir(aula, auto) {
    if (C.feitas.has(aula.id)) return;
    const { error } = await db.from('progresso').insert({ aluno_id: user.id, aula_id: aula.id, curso_id: aula.curso_id });
    if (error && !/duplicate/i.test(error.message)) return toast('Não foi possível salvar o progresso. Tente de novo.', true);
    C.feitas.add(aula.id); D.prog.push({ aula_id: aula.id, curso_id: aula.curso_id, concluida_em: new Date().toISOString() });
    if (!auto) { renderCurso(aula.id); const ck = $('.lesson[aria-current=true] .ck', main); if (ck) ck.classList.add('pop'); toast('Aula concluída.'); }
    else {
      $$('.lesson', main).forEach((b) => { if (b.dataset.aula === aula.id) { b.classList.add('done'); const ck = $('.ck', b); ck.innerHTML = ICO.check; ck.classList.add('pop'); } });
      const bc = $('#btn-concluir'); if (bc) { bc.className = 'btn ghost'; bc.disabled = true; bc.innerHTML = ICO.check + ' Concluída'; }
    }
    checarConquistas();
  }

  // ---------- Atividade final ----------
  async function atividade() {
    const { curso } = C;
    main.innerHTML = spin();
    const { data: qs } = await db.from('questoes').select('*').eq('curso_id', curso.id).order('ordem').order('criado_em');
    if (!(qs || []).length) { main.innerHTML = '<div class="crumb"><button class="link" data-voltar>Voltar para as aulas</button></div><div class="empty">O professor ainda não publicou a atividade final deste curso.</div>'; $('[data-voltar]', main).onclick = () => renderCurso(C.atual); return; }
    main.innerHTML = '<div class="crumb enter"><button class="link" data-voltar>Voltar para as aulas</button></div>' +
      '<div class="hello enter"><div><span class="muted">' + esc(curso.titulo) + '</span><h1 class="disp">Atividade final</h1><p class="muted" style="max-width:640px;margin:8px 0 0">Nota mínima para o certificado: ' + fmtNota(curso.nota_minima) + '. Você envia uma vez só, então revise antes.</p></div><div class="ring lg" style="--p:0" id="ativ-ring"><b id="ativ-n">0/' + qs.length + '</b></div></div>' +
      '<form id="f-ativ" style="display:flex;flex-direction:column;gap:14px" novalidate>' + qs.map((q, i) =>
        '<fieldset class="quest enter-' + Math.min(4, 2 + i) + '"><legend style="padding:0"><h3>' + (i + 1) + '. ' + esc(q.enunciado) + '</h3></legend><span class="pts">' + fmtNota(q.pontos) + (Number(q.pontos) === 1 ? ' ponto' : ' pontos') + (q.tipo === 'aberta' ? '. Resposta escrita, corrigida pelo professor' : '') + '</span>' +
        (q.tipo === 'multipla' ? (q.opcoes || []).map((o, j) => '<label class="opt"><input type="radio" name="q_' + q.id + '" value="' + j + '"> ' + esc(o) + '</label>').join('')
          : '<textarea name="q_' + q.id + '" maxlength="4000" placeholder="Escreva sua resposta"></textarea>') + '</fieldset>').join('') +
      '<p class="err" role="alert"></p><div><button class="btn primary big" type="submit">Enviar atividade</button></div></form>';
    $('[data-voltar]', main).onclick = () => renderCurso(C.atual);
    const f = $('#f-ativ');
    const contar = () => { const n = qs.filter((q) => q.tipo === 'multipla' ? f.querySelector('input[name="q_' + q.id + '"]:checked') : f['q_' + q.id].value.trim()).length; $('#ativ-n').textContent = n + '/' + qs.length; $('#ativ-ring').style.setProperty('--p', Math.round(100 * n / qs.length)); };
    f.addEventListener('input', contar); f.addEventListener('change', contar);
    f.onsubmit = async (e) => {
      e.preventDefault(); const resp = {};
      for (const q of qs) {
        if (q.tipo === 'multipla') { const r = f.querySelector('input[name="q_' + q.id + '"]:checked'); if (!r) return setErr(f, 'Responda todas as perguntas antes de enviar.'); resp[q.id] = Number(r.value); }
        else { const t = f['q_' + q.id].value.trim(); if (!t) return setErr(f, 'Responda todas as perguntas antes de enviar.'); resp[q.id] = t; }
      }
      if (!confirm('Enviar a atividade? Depois de enviada não é possível alterar as respostas.')) return;
      const b = $('button[type=submit]', f); b.disabled = true; b.textContent = 'Enviando…'; setErr(f);
      const { error } = await db.rpc('enviar_atividade', { p_curso: curso.id, p_respostas: resp });
      if (error) { b.disabled = false; b.textContent = 'Enviar atividade'; return setErr(f, traduz(error.message)); }
      const atual = C.atual, abertos = C.abertos; await carregarTudo(); C = { curso, ...cursoInfo(curso), abertos, atual }; resultado();
    };
  }

  function resultado() {
    const { curso, ent, cert } = C;
    let corpo;
    if (!ent) corpo = '<p class="muted">Você ainda não enviou a atividade.</p>';
    else if (ent.status === 'enviada') corpo = '<span class="muted">Atividade enviada</span><h2 class="disp" style="font-size:56px">Em correção</h2><p class="muted" style="margin:0;max-width:520px">O professor vai corrigir suas respostas escritas. Volte aqui depois para ver a nota e, se aprovado, abrir o certificado.</p>';
    else {
      corpo = '<span class="muted">Sua nota</span><div class="nota' + (ent.aprovado ? ' grad' : '') + '"' + (ent.aprovado ? '' : ' style="color:#FF8A96"') + '>' + fmtNota(ent.nota) + '</div>' +
        '<h2 class="disp" style="font-size:40px">' + (ent.aprovado ? 'Aprovado. Parabéns!' : 'Não foi desta vez') + '</h2>' + (ent.aprovado ? '' : '<p class="muted" style="margin:0">A nota mínima é ' + fmtNota(curso.nota_minima) + '. Fale com a Kinesio Therapy para combinar uma nova tentativa.</p>') +
        (ent.comentario ? '<div class="aviso" style="width:100%"><h4>Comentário do professor</h4><p>' + esc(ent.comentario) + '</p></div>' : '') +
        (cert ? '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><a class="btn primary big" href="/certificado/?c=' + encodeURIComponent(cert.codigo) + '" target="_blank" rel="noopener">Abrir certificado</a><span class="pts">Código: ' + esc(cert.codigo) + '</span></div>'
          : ent.aprovado ? '<p class="muted">Seu certificado está sendo gerado. Recarregue a página em instantes.</p>' : '');
    }
    main.innerHTML = '<div class="crumb enter"><button class="link" data-voltar>Voltar para as aulas</button></div><div class="result enter-2">' + corpo + '</div>';
    $('[data-voltar]', main).onclick = () => renderCurso(C.atual);
    checarConquistas();
  }

  iniciar();
})();
