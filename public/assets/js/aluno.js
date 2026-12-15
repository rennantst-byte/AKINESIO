(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtNota = (n) => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 });

  const cfg = window.KT_CONFIG || {};
  const db = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY);
  const VIEWS = ['loading', 'login', 'setpass', 'app'];
  const show = (v) => VIEWS.forEach((n) => { $('#v-' + n).hidden = n !== v; });
  const main = $('#conteudo');
  let user = null, tt = 0;
  function toast(msg, bad) { const t = $('#toast'); t.textContent = msg; t.className = 'toast' + (bad ? ' bad' : ''); t.hidden = false; clearTimeout(tt); tt = setTimeout(() => { t.hidden = true; }, 3400); }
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

  // ---------- Login ----------
  $('#f-login').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target, b = $('button[type=submit]', f);
    if (!f.email.value.trim() || !f.senha.value) return setErr(f, 'Preencha e-mail e senha.');
    setErr(f); b.disabled = true; b.textContent = 'Entrando…';
    const { error } = await db.auth.signInWithPassword({ email: f.email.value.trim(), password: f.senha.value });
    b.disabled = false; b.textContent = 'Entrar';
    if (error) return setErr(f, traduz(error.message));
    f.senha.value = ''; iniciar();
  });
  $$('[data-logout]').forEach((b) => b.addEventListener('click', async () => { await db.auth.signOut(); show('login'); }));
  $('#btn-senha').addEventListener('click', () => { $('#skip-pass').hidden = false; show('setpass'); });
  $('#skip-pass').addEventListener('click', () => { show('app'); });
  $('#f-setpass').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target, b = $('button[type=submit]', f);
    if (f.senha.value.length < 8) return setErr(f, 'A senha precisa ter pelo menos 8 caracteres.');
    if (f.senha.value !== f.senha2.value) return setErr(f, 'As duas senhas não são iguais.');
    setErr(f); b.disabled = true;
    const { error } = await db.auth.updateUser({ password: f.senha.value, data: { senha_trocada: true } });
    b.disabled = false;
    if (error) return setErr(f, traduz(error.message));
    f.reset(); toast('Senha salva.'); show('app'); if (!main.innerHTML) listaCursos();
  });

  async function iniciar() {
    show('loading');
    const { data: { session } } = await db.auth.getSession();
    if (!session) return show('login');
    user = session.user;
    $('#who').textContent = (user.user_metadata && user.user_metadata.nome) || user.email;
    if (!(user.user_metadata && user.user_metadata.senha_trocada)) { $('#skip-pass').hidden = false; show('setpass'); listaCursos(); return; }
    show('app'); listaCursos();
  }

  // ---------- Meus cursos ----------
  $('#nav-cursos').addEventListener('click', () => listaCursos());
  async function listaCursos() {
    main.innerHTML = '<div class="center" style="min-height:40vh"><div class="spinner"></div></div>';
    const { data: mats, error } = await db.from('matriculas').select('curso_id, cursos(id,titulo,descricao,carga_horaria)').eq('aluno_id', user.id).eq('ativo', true);
    if (error) { main.innerHTML = '<div class="empty">Não foi possível carregar seus cursos. Recarregue a página.</div>'; return; }
    const ids = (mats || []).map((m) => m.curso_id);
    let aulas = [], prog = [], certs = [];
    if (ids.length) {
      [{ data: aulas }, { data: prog }, { data: certs }] = await Promise.all([
        db.from('aulas').select('id,curso_id').in('curso_id', ids),
        db.from('progresso').select('aula_id,curso_id').eq('aluno_id', user.id),
        db.from('certificados').select('curso_id,codigo').eq('aluno_id', user.id)
      ]);
    }
    main.innerHTML = '<div class="head"><div><h1>Meus cursos</h1><p class="muted">Continue de onde parou. Ao terminar as aulas, a atividade final é liberada.</p></div></div>' +
      (!mats || !mats.length ? '<div class="empty">Você ainda não tem cursos liberados. Se já fez a inscrição, fale com a Kinesio Therapy pelo WhatsApp.</div>' :
        '<div class="cards">' + mats.map((m) => {
          const c = m.cursos; if (!c) return '';
          const tot = (aulas || []).filter((a) => a.curso_id === c.id).length, feitas = (prog || []).filter((p) => p.curso_id === c.id).length;
          const pct = tot ? Math.round(100 * feitas / tot) : 0, cert = (certs || []).find((x) => x.curso_id === c.id);
          return '<button class="ccard" data-curso="' + c.id + '"><h3>' + esc(c.titulo) + '</h3>' +
            (c.descricao ? '<p class="muted" style="margin:0;font-size:15px">' + esc(c.descricao).slice(0, 160) + '</p>' : '') +
            '<div class="bar-prog"><span style="width:' + pct + '%"></span></div>' +
            '<div class="prog-txt">' + feitas + ' de ' + tot + ' aulas, ' + pct + '%' + (c.carga_horaria ? '. ' + c.carga_horaria + ' h' : '') + (cert ? '. Certificado disponível' : '') + '</div></button>';
        }).join('') + '</div>');
    $$('[data-curso]', main).forEach((b) => b.addEventListener('click', () => abrirCurso(b.dataset.curso)));
  }

  // ---------- Curso ----------
  let C = null;
  async function abrirCurso(id, aulaId) {
    main.innerHTML = '<div class="center" style="min-height:40vh"><div class="spinner"></div></div>';
    const [{ data: curso }, { data: mods }, { data: aulas }, { data: prog }, { data: qs }, { data: ent }, { data: cert }] = await Promise.all([
      db.from('cursos').select('*').eq('id', id).maybeSingle(),
      db.from('modulos').select('*').eq('curso_id', id).order('ordem').order('criado_em'),
      db.from('aulas').select('*').eq('curso_id', id).order('ordem').order('criado_em'),
      db.from('progresso').select('aula_id').eq('curso_id', id).eq('aluno_id', user.id),
      db.from('questoes').select('id').eq('curso_id', id),
      db.from('entregas').select('*').eq('curso_id', id).eq('aluno_id', user.id).maybeSingle(),
      db.from('certificados').select('codigo').eq('curso_id', id).eq('aluno_id', user.id).maybeSingle()
    ]);
    if (!curso) { main.innerHTML = '<div class="empty">Curso não encontrado ou sem acesso.</div>'; return; }
    const ordem = [];
    (mods || []).forEach((m) => (aulas || []).filter((a) => a.modulo_id === m.id).forEach((a) => ordem.push(a)));
    C = { curso, mods: mods || [], aulas: ordem, feitas: new Set((prog || []).map((p) => p.aula_id)), temAtividade: (qs || []).length > 0, ent, cert };
    const primeiraPendente = ordem.find((a) => !C.feitas.has(a.id)) || ordem[0];
    renderCurso(aulaId || (primeiraPendente && primeiraPendente.id));
  }

  function renderCurso(aulaId) {
    const { curso, mods, aulas, feitas } = C;
    if (!aulaId) { const p = aulas.find((a) => !feitas.has(a.id)) || aulas[0]; aulaId = p && p.id; }
    const aula = aulas.find((a) => a.id === aulaId);
    const pct = aulas.length ? Math.round(100 * feitas.size / aulas.length) : 0;
    const tudo = aulas.length > 0 && feitas.size >= aulas.length;
    const lista = mods.map((m) => {
      const as = aulas.filter((a) => a.modulo_id === m.id); if (!as.length) return '';
      return '<div class="mod"><p class="mod-t">' + esc(m.titulo) + '</p>' + as.map((a) =>
        '<button class="lesson' + (feitas.has(a.id) ? ' done' : '') + '" data-aula="' + a.id + '" aria-current="' + (a.id === aulaId) + '">' +
        '<span class="ck" aria-hidden="true">' + (feitas.has(a.id) ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : '') + '</span>' +
        '<span>' + esc(a.titulo) + '</span><small>' + (a.duracao_min ? a.duracao_min + ' min' : '') + '</small></button>').join('') + '</div>';
    }).join('');
    let finalBtn = '';
    if (C.temAtividade) {
      finalBtn = '<button class="btn ' + (tudo ? 'primary' : '') + ' final" id="btn-final"' + (tudo ? '' : ' disabled') + '>' +
        (C.cert ? 'Ver resultado e certificado' : C.ent ? 'Ver resultado da atividade' : tudo ? 'Fazer a atividade final' : 'Atividade final: conclua as aulas') + '</button>';
    }
    main.innerHTML =
      '<button class="link" id="voltar">Voltar para meus cursos</button>' +
      '<div class="head" style="margin-top:6px"><div><h1>' + esc(curso.titulo) + '</h1></div></div>' +
      '<div class="curso"><div>' +
      (aula ? '<div class="player" id="player"></div>' +
        '<div class="aula-info"><div style="max-width:640px"><h2>' + esc(aula.titulo) + '</h2>' + (aula.descricao ? '<p class="muted" style="white-space:pre-line">' + esc(aula.descricao) + '</p>' : '') + '</div>' +
        '<button class="btn ' + (feitas.has(aula.id) ? '' : 'primary') + '" id="btn-concluir"' + (feitas.has(aula.id) ? ' disabled' : '') + '>' + (feitas.has(aula.id) ? 'Aula concluída' : 'Marcar como concluída') + '</button></div>'
        : '<div class="empty">Este curso ainda não tem aulas publicadas.</div>') +
      '</div><aside class="side"><div class="prog-txt" style="margin-bottom:8px">Seu progresso: ' + feitas.size + ' de ' + aulas.length + ' aulas</div>' +
      '<div class="bar-prog"><span style="width:' + pct + '%"></span></div>' + lista + finalBtn + '</aside></div>';
    $('#voltar').addEventListener('click', listaCursos);
    $$('[data-aula]', main).forEach((b) => b.addEventListener('click', () => { renderCurso(b.dataset.aula); window.scrollTo({ top: 0, behavior: 'smooth' }); }));
    const bf = $('#btn-final'); if (bf) bf.addEventListener('click', () => atividade());
    if (aula) { montarPlayer(aula); $('#btn-concluir').addEventListener('click', () => concluir(aula)); }
  }

  function youtubeId(u) {
    const m = String(u || '').match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/))([A-Za-z0-9_-]{6,})/);
    return m ? m[1] : null;
  }
  async function montarPlayer(aula) {
    const box = $('#player');
    if (aula.video_path) {
      const { data, error } = await db.storage.from('aulas').createSignedUrl(aula.video_path, 60 * 60 * 3);
      if (error || !data) { box.innerHTML = '<div class="vazio">Não foi possível carregar o vídeo. Recarregue a página.</div>'; return; }
      box.innerHTML = '<video controls playsinline preload="metadata" controlsList="nodownload" disablePictureInPicture></video>';
      const v = $('video', box); v.src = data.signedUrl;
      v.addEventListener('contextmenu', (e) => e.preventDefault());
      v.addEventListener('ended', () => concluir(aula, true));
    } else if (youtubeId(aula.youtube_url)) {
      box.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + youtubeId(aula.youtube_url) + '?rel=0&modestbranding=1" title="' + esc(aula.titulo) + '" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>';
    } else {
      box.innerHTML = '<div class="vazio">Esta aula ainda não tem vídeo.</div>';
    }
  }
  async function concluir(aula, auto) {
    if (C.feitas.has(aula.id)) return;
    const { error } = await db.from('progresso').insert({ aluno_id: user.id, aula_id: aula.id, curso_id: aula.curso_id });
    if (error && !/duplicate/i.test(error.message)) return toast('Não foi possível salvar o progresso. Tente de novo.', true);
    C.feitas.add(aula.id);
    const prox = C.aulas[C.aulas.findIndex((a) => a.id === aula.id) + 1];
    if (C.feitas.size >= C.aulas.length) { toast('Parabéns! Você concluiu todas as aulas.' + (C.temAtividade ? ' A atividade final está liberada.' : '')); renderCurso(aula.id); }
    else if (auto && prox) { toast('Aula concluída. Próxima: ' + prox.titulo); renderCurso(prox.id); }
    else { toast('Aula concluída.'); renderCurso(aula.id); }
  }

  // ---------- Atividade final ----------
  async function atividade() {
    const { curso } = C;
    if (C.ent) return resultado();
    main.innerHTML = '<div class="center" style="min-height:40vh"><div class="spinner"></div></div>';
    const { data: qs } = await db.from('questoes').select('*').eq('curso_id', curso.id).order('ordem').order('criado_em');
    const total = (qs || []).reduce((a, q) => a + Number(q.pontos), 0);
    main.innerHTML = '<button class="link" id="voltar">Voltar para as aulas</button>' +
      '<div class="head" style="margin-top:6px"><div><h1>Atividade final</h1><p class="muted">' + esc(curso.titulo) + '. Nota mínima para o certificado: ' + fmtNota(curso.nota_minima) + '. Você pode enviar uma vez só, então revise antes.</p></div></div>' +
      '<form id="f-ativ" style="display:flex;flex-direction:column;gap:14px" novalidate>' + (qs || []).map((q, i) =>
        '<fieldset class="quest" style="border:0;margin:0"><legend style="padding:0"><h3>' + (i + 1) + '. ' + esc(q.enunciado) + '</h3></legend><span class="pts">' + fmtNota(q.pontos) + (Number(q.pontos) === 1 ? ' ponto' : ' pontos') + (q.tipo === 'aberta' ? '. Resposta escrita, corrigida pelo professor' : '') + '</span>' +
        (q.tipo === 'multipla' ? (q.opcoes || []).map((o, j) => '<label class="opt"><input type="radio" name="q_' + q.id + '" value="' + j + '"> ' + esc(o) + '</label>').join('')
          : '<textarea name="q_' + q.id + '" maxlength="4000" placeholder="Escreva sua resposta"></textarea>') + '</fieldset>').join('') +
      '<p class="err" role="alert"></p><div class="actions"><button class="btn primary" type="submit">Enviar atividade</button></div></form>';
    $('#voltar').addEventListener('click', () => renderCurso(null));
    $('#f-ativ').addEventListener('submit', async (e) => {
      e.preventDefault(); const f = e.target, resp = {};
      for (const q of qs) {
        if (q.tipo === 'multipla') { const r = f.querySelector('input[name="q_' + q.id + '"]:checked'); if (!r) return setErr(f, 'Responda todas as perguntas antes de enviar.'); resp[q.id] = Number(r.value); }
        else { const t = f['q_' + q.id].value.trim(); if (!t) return setErr(f, 'Responda todas as perguntas antes de enviar.'); resp[q.id] = t; }
      }
      if (!confirm('Enviar a atividade? Depois de enviada não é possível alterar as respostas.')) return;
      const b = $('button[type=submit]', f); b.disabled = true; b.textContent = 'Enviando…'; setErr(f);
      const { error } = await db.rpc('enviar_atividade', { p_curso: curso.id, p_respostas: resp });
      if (error) { b.disabled = false; b.textContent = 'Enviar atividade'; return setErr(f, traduz(error.message)); }
      await abrirCurso(curso.id); resultado();
    });
    void total;
  }

  function resultado() {
    const { curso, ent, cert } = C;
    let corpo;
    if (!ent) corpo = '<p class="muted">Você ainda não enviou a atividade.</p>';
    else if (ent.status === 'enviada') corpo = '<h2>Atividade enviada</h2><p class="muted">O professor vai corrigir suas respostas escritas. Volte aqui depois para ver a nota e, se aprovado, baixar o certificado.</p>';
    else {
      corpo = '<span class="muted">Sua nota</span><div class="nota" style="color:' + (ent.aprovado ? '#5FE0B0' : '#FF8A96') + '">' + fmtNota(ent.nota) + '</div>' +
        '<p style="margin:0;font-weight:600">' + (ent.aprovado ? 'Aprovado. Parabéns!' : 'Não foi desta vez. A nota mínima é ' + fmtNota(curso.nota_minima) + '.') + '</p>' +
        (ent.comentario ? '<p class="muted" style="margin:0;white-space:pre-line"><strong style="color:#F2F2F2">Comentário do professor:</strong> ' + esc(ent.comentario) + '</p>' : '') +
        (cert ? '<a class="btn primary" href="/certificado/?c=' + encodeURIComponent(cert.codigo) + '" target="_blank" rel="noopener">Abrir certificado</a><span class="pts">Código de verificação: ' + esc(cert.codigo) + '</span>'
          : ent.aprovado ? '<p class="muted">Seu certificado está sendo gerado. Recarregue a página em instantes.</p>' : '<p class="muted">Fale com a Kinesio Therapy para combinar uma nova tentativa.</p>');
    }
    main.innerHTML = '<button class="link" id="voltar">Voltar para as aulas</button><div class="head" style="margin-top:6px"><div><h1>' + esc(curso.titulo) + '</h1></div></div><div class="result">' + corpo + '</div>';
    $('#voltar').addEventListener('click', () => renderCurso(null));
  }

  iniciar();
})();
