(() => {
  'use strict';
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''));
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = (n) => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const parsePreco = (s) => { const t = String(s ?? '').trim().replace(/[R$\s]/g, ''); if (!t) return null; const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t); return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : NaN; };
  const precoTxt = (n) => n == null ? '' : Number(n).toFixed(2).replace('.', ',');

  // Antes de iniciar o cliente: o link do e-mail diz se é convite ou redefinição de senha
  const hash = new URLSearchParams(location.hash.replace(/^#/, ''));
  const query = new URLSearchParams(location.search);
  let linkType = hash.get('type') || query.get('type') || '';
  const linkErr = hash.get('error_description') || query.get('error_description');

  const cfg = window.KT_CONFIG || {};
  const db = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY);
  const VIEWS = ['loading', 'login', 'forgot', 'setpass', 'denied', 'app'];
  const show = (v) => VIEWS.forEach((n) => { $('#v-' + n).hidden = n !== v; });

  let toastT = 0;
  function toast(msg, bad) { const t = $('#toast'); t.textContent = msg; t.className = 'toast' + (bad ? ' bad' : ''); t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3200); }
  const setErr = (form, msg) => { const e = $('.err', form); if (e) e.textContent = msg || ''; };
  const busy = (btn, on, txt) => { if (!btn) return; if (on) { btn.dataset.txt = btn.textContent; btn.textContent = txt || 'Salvando…'; btn.disabled = true; } else { btn.textContent = btn.dataset.txt || btn.textContent; btn.disabled = false; } };
  const traduz = (m) => {
    m = String(m || '');
    if (/Invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.';
    if (/Email not confirmed/i.test(m)) return 'Confirme seu e-mail pelo link que enviamos antes de entrar.';
    if (/rate limit|too many/i.test(m)) return 'Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.';
    if (/expired|invalid.*(token|link)/i.test(m)) return 'Este link expirou ou já foi usado. Peça um novo em "Esqueci minha senha".';
    if (/Password should contain|weak_password|at least one character/i.test(m)) return 'A senha precisa ter letras maiúsculas, minúsculas e números.';
    if (/Password should be at least/i.test(m)) return 'A senha está curta demais. Use pelo menos 8 caracteres.';
    if (/should be different/i.test(m)) return 'A nova senha precisa ser diferente da anterior.';
    if (/row-level security|permission denied/i.test(m)) return 'Sua conta não tem permissão para esta alteração.';
    if (/Failed to fetch|NetworkError/i.test(m)) return 'Sem conexão com o servidor. Verifique sua internet e tente de novo.';
    return m || 'Algo deu errado. Tente de novo.';
  };

  // ---------- Autenticação ----------
  $$('[data-view]').forEach((b) => b.addEventListener('click', () => show(b.dataset.view)));
  $$('[data-logout]').forEach((b) => b.addEventListener('click', async () => { await db.auth.signOut(); show('login'); }));

  $('#f-login').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target, btn = $('button[type=submit]', f);
    const email = f.email.value.trim(), senha = f.senha.value;
    if (!email || !senha) return setErr(f, 'Preencha e-mail e senha.');
    setErr(f); busy(btn, true, 'Entrando…');
    const { error } = await db.auth.signInWithPassword({ email, password: senha });
    busy(btn, false);
    if (error) return setErr(f, traduz(error.message));
    f.senha.value = ''; entrar();
  });

  $('#f-forgot').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target, btn = $('button[type=submit]', f);
    const email = f.email.value.trim(); if (!email) return setErr(f, 'Digite o seu e-mail.');
    setErr(f); $('.ok', f).textContent = ''; busy(btn, true, 'Enviando…');
    const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/admin/' });
    busy(btn, false);
    if (error) return setErr(f, traduz(error.message));
    $('.ok', f).textContent = 'Se este e-mail tiver acesso ao painel, o link chega em alguns minutos. Confira também o lixo eletrônico.';
  });

  $('#f-setpass').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target, btn = $('button[type=submit]', f);
    if (f.senha.value.length < 8) return setErr(f, 'A senha precisa ter pelo menos 8 caracteres.');
    if (f.senha.value !== f.senha2.value) return setErr(f, 'As duas senhas não são iguais.');
    setErr(f); busy(btn, true);
    const { error } = await db.auth.updateUser({ password: f.senha.value });
    busy(btn, false);
    if (error) return setErr(f, traduz(error.message));
    linkType = ''; history.replaceState(null, '', location.pathname);
    toast('Senha salva.'); entrar();
  });

  db.auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY') { linkType = 'recovery'; show('setpass'); } });

  async function entrar() {
    show('loading');
    const { data: { session } } = await db.auth.getSession();
    if (!session) { show('login'); return; }
    if (linkType === 'invite' || linkType === 'recovery') { show('setpass'); return; }
    const { data, error } = await db.from('admins').select('user_id').eq('user_id', session.user.id).maybeSingle();
    if (error || !data) { $('#denied-email').textContent = session.user.email; show('denied'); return; }
    $('#who-email').textContent = session.user.email;
    show('app'); carregarTudo();
  }

  // ---------- Abas ----------
  $$('[data-tab]').forEach((b) => b.addEventListener('click', () => {
    $$('[data-tab]').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    $$('[role=tabpanel]').forEach((p) => { p.hidden = p.id !== 't-' + b.dataset.tab; });
    if (window.KTA_aba) window.KTA_aba(b.dataset.tab);
  }));

  // ---------- Dados ----------
  let produtos = [], eventos = [], config = {};
  async function carregarTudo() { await Promise.all([carregarProdutos(), carregarEventos(), carregarConfig()]); if (window.KTA_iniciar) window.KTA_iniciar(); }
  async function carregarProdutos() {
    const { data, error } = await db.from('produtos').select('*').order('ordem').order('criado_em');
    if (error) return toast(traduz(error.message), true);
    produtos = data; renderProdutos();
  }
  async function carregarEventos() {
    if (window.KTE) return window.KTE.carregar();
    const { data, error } = await db.from('eventos').select('*').order('data', { ascending: false });
    if (error) return toast(traduz(error.message), true);
    eventos = data; renderEventos();
  }
  async function carregarConfig() {
    const { data, error } = await db.from('config').select('*').eq('id', 1).maybeSingle();
    if (error) return toast(traduz(error.message), true);
    config = data || {}; const f = $('#f-info');
    ['whatsapp', 'instagram', 'cidade', 'cnpj', 'curso_parcelas', 'curso_online_link'].forEach((k) => { f[k].value = config[k] || ''; });
    f.curso_online_preco.value = precoTxt(config.curso_online_preco);
    f.curso_presencial_preco.value = precoTxt(config.curso_presencial_preco);
  }

  // ---------- Cores (visual) ----------
  const fillOf = (c) => c === 'stripe' ? 'repeating-linear-gradient(45deg,#F2F2F2 0 6px,#1A1A1A 6px 12px)' : c === 'spectrum' ? 'conic-gradient(#FFC21A,#E8263A,#8A2BE2,#1FC8E6,#FFC21A)' : c === 'blue' ? 'conic-gradient(#1F6FE5,#1FC8E6,#8A2BE2,#1F6FE5)' : (/^#[0-9a-f]{3,8}$/i.test(c || '') ? c : '#888');
  const thumb = (p) => /^https:\/\//.test(p.foto_url || '') ? '<img src="' + esc(p.foto_url) + '" alt="">' :
    '<span style="width:40px;height:40px;border-radius:50%;background:radial-gradient(circle,#000 0 27%,transparent 28%),' + fillOf(((p.cores || [])[0] || {}).cor || 'spectrum') + '"></span>';

  // ---------- Produtos ----------
  function renderProdutos() {
    const box = $('#list-produtos');
    if (!produtos.length) { box.innerHTML = '<div class="empty">Nenhum produto cadastrado. Clique em <strong>Novo produto</strong> para começar.</div>'; return; }
    box.innerHTML = produtos.map((p) => '<div class="item' + (p.ativo ? '' : ' off') + '">' +
      '<div class="thumb">' + thumb(p) + '</div>' +
      '<div><h3>' + esc(p.nome) + '<span class="badge ' + (p.ativo ? 'on">No site' : 'off">Pausado') + '</span></h3>' +
      '<div class="meta">' + esc(p.categoria) + '. ' + brl(p.preco) + (Array.isArray(p.cores) && p.cores.length > 1 ? '. ' + p.cores.length + ' cores' : '') + '</div></div>' +
      '<div class="acts"><button class="btn sm" data-edit-p="' + p.id + '">Editar</button>' +
      '<button class="btn sm" data-toggle-p="' + p.id + '">' + (p.ativo ? 'Pausar' : 'Mostrar no site') + '</button>' +
      '<button class="btn sm danger" data-del-p="' + p.id + '">Excluir</button></div></div>').join('');
  }
  $('#list-produtos').addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.editP) return abrirProduto(produtos.find((p) => p.id === b.dataset.editP));
    if (b.dataset.toggleP) {
      const p = produtos.find((x) => x.id === b.dataset.toggleP);
      busy(b, true, '…');
      const { error } = await db.from('produtos').update({ ativo: !p.ativo }).eq('id', p.id);
      if (error) { busy(b, false); return toast(traduz(error.message), true); }
      toast(p.ativo ? 'Produto pausado. Ele não aparece mais na loja.' : 'Produto de volta na loja.'); return carregarProdutos();
    }
    if (b.dataset.delP) {
      const p = produtos.find((x) => x.id === b.dataset.delP);
      if (!confirm('Excluir "' + p.nome + '"? Esta ação não pode ser desfeita. Se quiser só esconder da loja, use Pausar.')) return;
      busy(b, true, '…');
      const { error } = await db.from('produtos').delete().eq('id', p.id);
      if (error) { busy(b, false); return toast(traduz(error.message), true); }
      if (p.foto_url) removerFoto(p.foto_url);
      toast('Produto excluído.'); return carregarProdutos();
    }
  });

  let editando = null, novaFoto = null, fotoAtual = null;
  function linhaCor(c) {
    const tipo = c.cor === 'stripe' ? 'stripe' : c.cor === 'spectrum' ? 'spectrum' : c.cor === 'blue' ? 'blue' : 'solid';
    const hex = /^#[0-9a-f]{6}$/i.test(c.cor || '') ? c.cor : '#D9B99B';
    return '<div class="cor"><input aria-label="Nome da cor" name="cor_nome" value="' + esc(c.nome) + '" placeholder="Ex.: Preto">' +
      '<select aria-label="Tipo" name="cor_tipo"><option value="solid"' + (tipo === 'solid' ? ' selected' : '') + '>Cor sólida</option><option value="stripe"' + (tipo === 'stripe' ? ' selected' : '') + '>Estampada</option><option value="spectrum"' + (tipo === 'spectrum' ? ' selected' : '') + '>Colorida</option><option value="blue"' + (tipo === 'blue' ? ' selected' : '') + '>Azul degradê</option></select>' +
      '<input type="color" aria-label="Cor" name="cor_hex" value="' + hex + '"' + (tipo === 'solid' ? '' : ' style="visibility:hidden"') + '>' +
      '<button type="button" class="btn icon" data-rm-cor aria-label="Remover cor"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>';
  }
  function abrirProduto(p) {
    editando = { tipo: 'produto', id: p ? p.id : null }; novaFoto = null; fotoAtual = p ? p.foto_url : null;
    $('#sheet-title').textContent = p ? 'Editar produto' : 'Novo produto';
    const cores = p && Array.isArray(p.cores) && p.cores.length ? p.cores : [{ nome: 'Padrão', cor: 'spectrum' }];
    $('#sheet-body').innerHTML =
      '<label>Nome<input name="nome" required maxlength="120" value="' + esc(p ? p.nome : '') + '" placeholder="Ex.: Rolo de bandagem 5 cm × 5 m"></label>' +
      '<div class="two"><label>Categoria<select name="categoria">' + ['Bandagens', 'Kits', 'Acessórios'].map((c) => '<option' + (p && p.categoria === c ? ' selected' : '') + '>' + c + '</option>').join('') + '</select></label>' +
      '<label>Preço (R$)<input name="preco" inputmode="decimal" required value="' + esc(p ? precoTxt(p.preco) : '') + '" placeholder="Ex.: 49,90"></label></div>' +
      '<label>Descrição<textarea name="descricao" maxlength="800" placeholder="O que é, para que serve, tamanho…">' + esc(p ? p.descricao : '') + '</textarea></label>' +
      '<div><div class="legend">Foto (opcional)</div><div class="photo" style="margin-top:6px"><div class="prev" id="foto-prev">' + (fotoAtual ? '<img src="' + esc(fotoAtual) + '" alt="">' : 'Sem foto: o site mostra o rolo colorido') + '</div>' +
      '<div style="display:flex;flex-direction:column;gap:8px"><label class="btn sm" style="position:relative;flex-direction:row;color:#F2F2F2">Escolher foto<input type="file" name="foto" accept="image/*,.heic,.heif" style="position:absolute;opacity:0;width:1px;height:1px"></label>' +
      '<button type="button" class="btn sm" id="foto-rm"' + (fotoAtual ? '' : ' hidden') + '>Remover foto</button><small class="muted" id="foto-info">Qualquer foto do celular ou computador. O sistema ajusta o tamanho e o enquadramento para você.</small></div></div></div>' +
      '<div><div class="legend">Cores</div><div class="cores" id="cores" style="margin-top:6px">' + cores.map(linhaCor).join('') + '</div>' +
      '<button type="button" class="btn sm" id="add-cor" style="margin-top:8px">Adicionar cor</button></div>' +
      '<div class="two"><label>Ordem na loja<input name="ordem" type="number" step="1" value="' + (p ? p.ordem : produtos.length + 1) + '"><small>Menor número aparece primeiro.</small></label>' +
      '<label class="check" style="align-self:center"><input type="checkbox" name="ativo"' + (!p || p.ativo ? ' checked' : '') + '> Mostrar na loja</label></div>';
    const f = $('#f-sheet');
    f.foto.addEventListener('change', async () => {
      const file = f.foto.files[0]; f.foto.value = ''; if (!file) return;
      setErr(f);
      try {
        const pronta = await window.KTImg.editar(file, 'Ajustar foto do produto');
        if (!pronta) return;
        novaFoto = pronta;
        $('#foto-prev').innerHTML = '<img src="' + URL.createObjectURL(pronta) + '" alt="">';
        $('#foto-rm').hidden = false;
        $('#foto-info').textContent = 'Foto ajustada: 1200 x 900, ' + (pronta.size / 1024).toFixed(0) + ' KB.';
      } catch (err) { setErr(f, err.message); }
    });
    $('#foto-rm').addEventListener('click', () => { novaFoto = null; fotoAtual = null; f.foto.value = ''; $('#foto-prev').textContent = 'Sem foto: o site mostra o rolo colorido'; $('#foto-rm').hidden = true; });
    $('#add-cor').addEventListener('click', () => { $('#cores').insertAdjacentHTML('beforeend', linhaCor({ nome: '', cor: '#1A1A1A' })); });
    $('#cores').addEventListener('click', (e) => { const b = e.target.closest('[data-rm-cor]'); if (b) { if ($$('.cor').length > 1) b.closest('.cor').remove(); else setErr(f, 'O produto precisa de pelo menos uma cor.'); } });
    $('#cores').addEventListener('change', (e) => { if (e.target.name === 'cor_tipo') { const hx = e.target.closest('.cor').querySelector('[name=cor_hex]'); hx.style.visibility = e.target.value === 'solid' ? '' : 'hidden'; } });
    abrirSheet();
  }

  async function subirFoto(file) {
    const ext = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' })[file.type] || 'jpg';
    const path = uid() + '.' + ext;
    const { error } = await db.storage.from('produtos').upload(path, file, { contentType: file.type, cacheControl: '31536000' });
    if (error) throw error;
    return db.storage.from('produtos').getPublicUrl(path).data.publicUrl;
  }
  function removerFoto(url) {
    const m = String(url || '').match(/\/object\/public\/produtos\/(.+)$/);
    if (m) db.storage.from('produtos').remove([decodeURIComponent(m[1])]);
  }

  async function salvarProduto(f) {
    const nome = f.nome.value.trim(), preco = parsePreco(f.preco.value);
    if (!nome) throw new Error('Dê um nome ao produto.');
    if (preco == null || Number.isNaN(preco)) throw new Error('Preço inválido. Use o formato 49,90.');
    const cores = $$('.cor', f).map((row) => {
      const n = row.querySelector('[name=cor_nome]').value.trim(), t = row.querySelector('[name=cor_tipo]').value;
      return { nome: n || 'Padrão', cor: t === 'solid' ? row.querySelector('[name=cor_hex]').value : t };
    });
    const antigo = editando.id ? produtos.find((p) => p.id === editando.id) : null;
    let foto_url = fotoAtual || null;
    if (novaFoto) foto_url = await subirFoto(novaFoto);
    const row = { nome, categoria: f.categoria.value, preco, descricao: f.descricao.value.trim() || null, cores, foto_url, ordem: parseInt(f.ordem.value, 10) || 0, ativo: f.ativo.checked };
    const q = editando.id ? db.from('produtos').update(row).eq('id', editando.id) : db.from('produtos').insert(row);
    const { error } = await q; if (error) throw error;
    if (antigo && antigo.foto_url && antigo.foto_url !== foto_url) removerFoto(antigo.foto_url);
    toast(editando.id ? 'Produto atualizado. A loja já mostra a mudança.' : 'Produto criado e publicado na loja.');
    await carregarProdutos();
  }

  // ---------- Eventos ----------
  const hojeIso = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  function renderEventos() {
    const box = $('#list-eventos');
    if (!eventos.length) { box.innerHTML = '<div class="empty">Nenhum evento cadastrado. Clique em <strong>Novo evento</strong> para adicionar a próxima prova.</div>'; return; }
    const hoje = hojeIso();
    const futuros = eventos.filter((e) => e.data >= hoje).sort((a, b) => a.data.localeCompare(b.data));
    const passados = eventos.filter((e) => e.data < hoje);
    const row = (e, passado) => {
      const [y, m, d] = e.data.split('-');
      const status = passado ? '<span class="badge off">Já passou</span>' : (e.ativo ? '<span class="badge on">No site</span>' : '<span class="badge off">Oculto</span>');
      return '<div class="item' + (passado || !e.ativo ? ' off' : '') + '"><div class="date">' + d + '/' + m + '<small>' + y + '</small></div>' +
        '<div><h3>' + esc(e.nome) + status + '</h3><div class="meta">' + esc([e.local, e.tipo].filter(Boolean).join('. ')) + '</div></div>' +
        '<div class="acts"><button class="btn sm" data-edit-e="' + e.id + '">Editar</button>' +
        (passado ? '' : '<button class="btn sm" data-toggle-e="' + e.id + '">' + (e.ativo ? 'Ocultar' : 'Mostrar no site') + '</button>') +
        '<button class="btn sm danger" data-del-e="' + e.id + '">Excluir</button></div></div>';
    };
    box.innerHTML = (futuros.length ? futuros.map((e) => row(e, false)).join('') : '<div class="empty">Nenhum evento futuro. O site mostra "Novas datas em breve".</div>') +
      (passados.length ? '<h2 style="font-size:24px;margin:24px 0 4px;color:#A8A8A8">Já passaram</h2>' + passados.map((e) => row(e, true)).join('') : '');
  }
  if ($('#list-eventos')) $('#list-eventos').addEventListener('click', async (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.editE) return abrirEvento(eventos.find((e) => e.id === b.dataset.editE));
    if (b.dataset.toggleE) {
      const e = eventos.find((x) => x.id === b.dataset.toggleE); busy(b, true, '…');
      const { error } = await db.from('eventos').update({ ativo: !e.ativo }).eq('id', e.id);
      if (error) { busy(b, false); return toast(traduz(error.message), true); }
      toast(e.ativo ? 'Evento oculto do site.' : 'Evento de volta no site.'); return carregarEventos();
    }
    if (b.dataset.delE) {
      const e = eventos.find((x) => x.id === b.dataset.delE);
      if (!confirm('Excluir o evento "' + e.nome + '"? Esta ação não pode ser desfeita.')) return;
      busy(b, true, '…');
      const { error } = await db.from('eventos').delete().eq('id', e.id);
      if (error) { busy(b, false); return toast(traduz(error.message), true); }
      toast('Evento excluído.'); return carregarEventos();
    }
  });
  function abrirEvento(e) {
    editando = { tipo: 'evento', id: e ? e.id : null };
    $('#sheet-title').textContent = e ? 'Editar evento' : 'Novo evento';
    $('#sheet-body').innerHTML =
      '<label>Nome do evento<input name="nome" required maxlength="120" value="' + esc(e ? e.nome : '') + '" placeholder="Ex.: Brutus Race, etapa Fortaleza"></label>' +
      '<label>Data<input name="data" type="date" required value="' + esc(e ? e.data : '') + '"></label>' +
      '<div class="two"><label>Local<input name="local" maxlength="120" value="' + esc(e ? e.local : '') + '" placeholder="Ex.: Fortaleza, CE"></label>' +
      '<label>Tipo de atendimento<input name="tipo" maxlength="120" value="' + esc(e ? e.tipo : '') + '" placeholder="Ex.: Tenda de aplicação"></label></div>' +
      '<label>Link da prova (opcional)<input name="link" type="url" value="' + esc(e ? e.link : '') + '" placeholder="https://…"><small>Com link, o botão do site vira "Ver prova". Sem link, leva para o WhatsApp.</small></label>' +
      '<label class="check"><input type="checkbox" name="ativo"' + (!e || e.ativo ? ' checked' : '') + '> Mostrar no site</label>';
    abrirSheet();
  }
  async function salvarEvento(f) {
    const nome = f.nome.value.trim(), data = f.data.value, link = f.link.value.trim();
    if (!nome) throw new Error('Dê um nome ao evento.');
    if (!data) throw new Error('Escolha a data do evento.');
    if (link && !/^https:\/\//.test(link)) throw new Error('O link precisa começar com https://');
    const row = { nome, data, local: f.local.value.trim() || null, tipo: f.tipo.value.trim() || null, link: link || null, ativo: f.ativo.checked };
    const q = editando.id ? db.from('eventos').update(row).eq('id', editando.id) : db.from('eventos').insert(row);
    const { error } = await q; if (error) throw error;
    toast(editando.id ? 'Evento atualizado.' : 'Evento adicionado à agenda.');
    await carregarEventos();
  }

  // ---------- Painel lateral ----------
  function abrirSheet() { setErr($('#f-sheet')); $('#sheet-bg').hidden = false; $('#sheet').classList.add('open'); $('#sheet').setAttribute('aria-hidden', 'false'); setTimeout(() => { const i = $('#sheet-body input'); i && i.focus(); }, 80); }
  function fecharSheet() { $('#sheet').classList.remove('open'); $('#sheet').setAttribute('aria-hidden', 'true'); $('#sheet-bg').hidden = true; editando = null; }
  $$('[data-close-sheet]').forEach((b) => b.addEventListener('click', fecharSheet));
  $('#sheet-bg').addEventListener('click', fecharSheet);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && editando) fecharSheet(); });
  $$('[data-new]').forEach((b) => b.addEventListener('click', () => b.dataset.new === 'produto' ? abrirProduto(null) : abrirEvento(null)));
  $('#f-sheet').addEventListener('submit', async (e) => {
    e.preventDefault(); if (!editando) return;
    const f = e.target, btn = $('#sheet-save'); setErr(f); busy(btn, true);
    try { if (editando.tipo === 'produto') await salvarProduto(f); else if (editando.tipo === 'evento') await salvarEvento(f); else await editando.onSave(f); busy(btn, false); fecharSheet(); }
    catch (err) { busy(btn, false); setErr(f, traduz(err.message)); }
  });

  // ---------- Informações ----------
  $('#f-info').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target, btn = $('button[type=submit]', f); setErr(f);
    const on = parsePreco(f.curso_online_preco.value), pr = parsePreco(f.curso_presencial_preco.value);
    if (Number.isNaN(on) || Number.isNaN(pr)) return setErr(f, 'Preço do curso inválido. Use o formato 297,00 ou deixe vazio.');
    const wa = f.whatsapp.value.replace(/\D/g, '');
    if (wa && (wa.length < 10 || wa.length > 13)) return setErr(f, 'WhatsApp inválido. Coloque o número com DDD, por exemplo (85) 99999-9999.');
    const link = f.curso_online_link.value.trim();
    if (link && !/^https:\/\//.test(link)) return setErr(f, 'O link do curso precisa começar com https://');
    const row = {
      whatsapp: wa ? (wa.length <= 11 ? '55' + wa : wa) : null,
      instagram: f.instagram.value.trim() || null, cidade: f.cidade.value.trim() || null, cnpj: f.cnpj.value.trim() || null,
      curso_online_preco: on, curso_presencial_preco: pr, curso_parcelas: f.curso_parcelas.value.trim() || null, curso_online_link: link || null
    };
    busy(btn, true);
    const { error } = await db.from('config').update(row).eq('id', 1);
    busy(btn, false);
    if (error) return setErr(f, traduz(error.message));
    toast('Informações salvas. O site já usa os novos dados.'); carregarConfig();
  });

  // ---------- Ponte para o módulo de cursos ----------
  window.KTA = {
    db, $, $$, esc, toast, busy, setErr, traduz, parsePreco, precoTxt,
    abrirForm: (titulo, html, onSave, depois) => { editando = { tipo: 'custom', onSave }; $('#sheet-title').textContent = titulo; $('#sheet-body').innerHTML = html; if (depois) depois($('#f-sheet')); abrirSheet(); },
    fecharForm: () => fecharSheet()
  };

  // ---------- Início ----------
  (async () => {
    if (linkErr) { show('login'); setErr($('#f-login'), traduz(linkErr)); history.replaceState(null, '', location.pathname); return; }
    // dá tempo para o cliente ler o link do e-mail, se houver
    if (linkType) await new Promise((r) => setTimeout(r, 400));
    entrar();
  })();
})();
