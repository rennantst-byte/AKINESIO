(() => {
  'use strict';
  // Links de convite e de redefinição de senha do Supabase chegam na página inicial:
  // repassa para o painel, que sabe criar a senha.
  if (/(access_token|type=(invite|recovery|signup|magiclink)|error_description)/.test(location.hash + location.search)) {
    location.replace('/admin/' + location.search + location.hash);
    return;
  }
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = (n) => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const onlyDigits = (s) => String(s || '').replace(/\D/g, '');

  const app = $('#app');
  const scenes = $$('.scene', app);
  const N = scenes.length;

  // ---------- Estado ----------
  const S = {
    scene: 0, lock: 0, dir: 1, wipeN: 0,
    produtos: [], eventos: [], config: {},
    cat: 'Todos', catN: 0, sel: {},
    cart: loadCart(), bumpN: 0,
    drawer: false, qv: null, qvColor: 0, qvQty: 1,
    course: 'online'
  };

  function loadCart() { try { return JSON.parse(localStorage.getItem('kt_cart') || '{}') || {}; } catch (e) { return {}; } }
  function saveCart() { try { localStorage.setItem('kt_cart', JSON.stringify(S.cart)); } catch (e) {} }

  // ---------- Letreiros ----------
  $$('[data-marq]').forEach((el) => {
    const words = el.dataset.marq.split('|');
    const gap = el.dataset.gap || 64, rep = +(el.dataset.rep || 2);
    let html = '';
    for (let i = 0; i < rep * 2; i++) words.forEach((w) => { html += '<span style="padding-right:' + gap + 'px">' + esc(w) + '</span>'; });
    el.innerHTML = html;
  });

  // ---------- Cenas ----------
  function paintScenes() {
    scenes.forEach((s, i) => {
      s.classList.toggle('is-active', i === S.scene);
      s.classList.toggle('is-before', i < S.scene);
      s.setAttribute('aria-hidden', i === S.scene ? 'false' : 'true');
      s.inert = i !== S.scene;
    });
    $$('.navlinks button').forEach((b) => {
      const g = +b.dataset.go;
      b.classList.toggle('act', g === S.scene || (g === 1 && S.scene === 2));
    });
    $('#mouse').style.opacity = S.scene === 0 ? '1' : '0';
  }
  function go(i) {
    const n = Math.max(0, Math.min(N - 1, i));
    if (n === S.scene) return;
    S.dir = n > S.scene ? 1 : -1;
    S.scene = n; S.lock = Date.now(); S.wipeN++;
    const w = $('#wipe');
    w.className = 'wipe ' + (S.wipeN % 2 ? 'wA' : 'wB') + (S.dir < 0 ? ' up' : '');
    closeCart(); closeModal();
    paintScenes();
  }
  function step(dir) {
    if (S.drawer || S.qv) return;
    if (Date.now() - S.lock < 1250) return;
    const el = scenes[S.scene];
    if (dir > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 4) return;
    if (dir < 0 && el.scrollTop > 4) return;
    go(S.scene + dir);
  }
  app.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) < 12) return; step(e.deltaY > 0 ? 1 : -1); }, { passive: true });
  let ty = null;
  app.addEventListener('touchstart', (e) => { ty = e.touches[0].clientY; }, { passive: true });
  app.addEventListener('touchend', (e) => { if (ty == null) return; const d = ty - e.changedTouches[0].clientY; ty = null; if (Math.abs(d) > 50) step(d > 0 ? 1 : -1); }, { passive: true });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (S.qv) closeModal(); else if (S.drawer) closeCart(); return; }
    if (S.qv || S.drawer) return;
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea') return;
    if (e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); step(-1); }
  });

  // ---------- Luz e profundidade ----------
  let mx = 0, my = 0, cx = 0, cy = 0, raf = 0;
  function loop() {
    cx += (mx - cx) * 0.18; cy += (my - cy) * 0.18;
    app.style.setProperty('--px', cx + 'px'); app.style.setProperty('--py', cy + 'px');
    app.style.setProperty('--mx', (mx / app.clientWidth - 0.5).toFixed(3)); app.style.setProperty('--my', (my / app.clientHeight - 0.5).toFixed(3));
    raf = Math.abs(mx - cx) + Math.abs(my - cy) > 0.3 ? requestAnimationFrame(loop) : 0;
  }
  app.addEventListener('mousemove', (e) => { const b = app.getBoundingClientRect(); mx = e.clientX - b.left; my = e.clientY - b.top; if (!raf) raf = requestAnimationFrame(loop); });
  app.addEventListener('mousemove', (e) => {
    const el = e.target.closest && e.target.closest('.tilt'); if (!el) return;
    const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    el.style.setProperty('--rx', (x - 0.5).toFixed(3)); el.style.setProperty('--ry', (y - 0.5).toFixed(3));
    el.style.setProperty('--gx', (x * 100).toFixed(1) + '%'); el.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
  });
  app.addEventListener('mouseout', (e) => {
    const el = e.target.closest && e.target.closest('.tilt');
    if (el && !el.contains(e.relatedTarget)) { el.style.setProperty('--rx', '0'); el.style.setProperty('--ry', '0'); }
  });

  // ---------- Cores dos rolos ----------
  function fillOf(c) {
    if (c === 'stripe') return 'repeating-linear-gradient(45deg,#F2F2F2 0 8px,#1A1A1A 8px 16px)';
    if (c === 'spectrum') return 'conic-gradient(#FFC21A,#F7801E,#E8263A,#8A2BE2,#1F6FE5,#1FC8E6,#FFC21A)';
    if (c === 'blue') return 'conic-gradient(#1F6FE5,#1FC8E6,#8A2BE2,#1F6FE5)';
    const hex = /^#[0-9a-fA-F]{3,8}$/.test(c || '') ? c : '#888888';
    return 'conic-gradient(from 40deg,' + hex + ',color-mix(in srgb,' + hex + ' 70%,#000),' + hex + ',color-mix(in srgb,' + hex + ' 80%,#fff),' + hex + ')';
  }
  const rollHtml = (c, size, hole, cls) => '<span class="roll ' + (cls || '') + '" aria-hidden="true" style="width:' + size + 'px;height:' + size + 'px;background:radial-gradient(circle,' + (hole || '#000') + ' 0 27%,#2A2A2A 28% 31%,transparent 32%),' + fillOf(c) + '"></span>';
  const coresDe = (p) => (Array.isArray(p.cores) && p.cores.length ? p.cores : [{ nome: 'Padrão', cor: 'spectrum' }]);
  const fotoOk = (u) => /^https:\/\//.test(u || '');
  // foto de qualquer formato: aparece inteira, com o fundo preenchido pela própria foto desfocada
  const fotoHtml = (u, alt, cls) => '<span class="fotobox ' + (cls || '') + '"><img class="fb-bg" src="' + esc(u) + '" alt="" aria-hidden="true" loading="lazy"><img class="fb-img" src="' + esc(u) + '" alt="' + esc(alt) + '" loading="lazy"></span>';

  // ---------- Loja ----------
  const CATS = ['Todos', 'Bandagens', 'Kits', 'Acessórios'];
  function renderCats() {
    $('#cats').innerHTML = CATS.map((c) => {
      const n = c === 'Todos' ? S.produtos.length : S.produtos.filter((p) => p.categoria === c).length;
      return '<button class="btn chip" data-cat="' + esc(c) + '" aria-pressed="' + (S.cat === c) + '">' + esc(c) + ' <span class="c">' + n + '</span></button>';
    }).join('');
  }
  const ICO = '<span class="ico" aria-hidden="true"><svg class="a" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg><svg class="b" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>';
  function qtyInCart(id) { return Object.values(S.cart).filter((l) => l.id === id).reduce((a, l) => a + l.qty, 0); }
  function renderGrid(animate) {
    const list = S.produtos.filter((p) => S.cat === 'Todos' || p.categoria === S.cat);
    const grid = $('#grid');
    if (!list.length) { grid.innerHTML = '<p class="dim">Nenhum produto nesta categoria por enquanto.</p>'; return; }
    grid.className = 'grid' + (animate ? (S.catN % 2 ? ' gA' : ' gB') : '');
    grid.innerHTML = list.map((p, k) => {
      const cores = coresDe(p), ci = Math.min(S.sel[p.id] || 0, cores.length - 1), n = qtyInCart(p.id);
      const visual = fotoOk(p.foto_url) ? fotoHtml(p.foto_url, '') : rollHtml(cores[ci].cor, 96, '#000', 'spin');
      const sws = cores.length > 1 ? cores.map((c, i) => '<button class="sw" data-sw="' + esc(p.id) + '" data-i="' + i + '" aria-label="Cor ' + esc(c.nome) + '" title="' + esc(c.nome) + '" aria-pressed="' + (i === ci) + '"><span style="background:' + fillOf(c.cor) + '"></span></button>').join('') : '';
      return '<article class="st" style="--d:' + (k + 2) + '"><div class="tilt card">' +
        '<button class="qv" data-qv="' + esc(p.id) + '" aria-label="Ver detalhes de ' + esc(p.nome) + '">' + visual + '<span class="tag">Ver detalhes</span><span class="cat">' + esc(p.categoria) + '</span></button>' +
        '<div style="padding:14px 8px 0;display:flex;flex-direction:column;gap:8px;flex-grow:1">' +
        '<h3 style="margin:0;font-size:16px;font-weight:600;line-height:1.3">' + esc(p.nome) + '</h3>' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:30px"><span style="font-weight:600;font-size:17px;font-variant-numeric:tabular-nums">' + brl(p.preco) + '</span><div style="display:flex;gap:2px">' + sws + '</div></div>' +
        '<button class="btn addbtn' + (n ? ' on' : '') + '" data-add="' + esc(p.id) + '">' + ICO + (n ? 'No carrinho (' + n + ')' : 'Adicionar') + '</button>' +
        '</div></div></article>';
    }).join('');
  }

  function addToCart(id, ci, qty) {
    const p = S.produtos.find((x) => x.id === id); if (!p) return;
    const key = id + '|' + ci;
    const cur = S.cart[key] || { id, color: ci, qty: 0 };
    S.cart[key] = { ...cur, qty: cur.qty + qty };
    S.bumpN++; saveCart(); renderCart(key); renderGrid(false);
    showToast(p.nome);
  }
  let tt = 0;
  function showToast(name) {
    const t = $('#toast'); $('#toast-name').textContent = name;
    t.hidden = true; void t.offsetWidth; t.hidden = false;
    clearTimeout(tt); tt = setTimeout(() => { t.hidden = true; }, 2600);
  }

  function cartLines() {
    return Object.entries(S.cart).map(([key, l]) => {
      const p = S.produtos.find((x) => x.id === l.id); if (!p) return null;
      const cores = coresDe(p), col = cores[Math.min(l.color, cores.length - 1)];
      return { key, l, p, col, total: Number(p.preco) * l.qty };
    }).filter(Boolean);
  }
  function renderCart(bumpKey) {
    const lines = cartLines();
    // remove itens que não existem mais na loja
    Object.keys(S.cart).forEach((k) => { if (!lines.find((x) => x.key === k) && S.produtos.length) delete S.cart[k]; });
    const count = lines.reduce((a, x) => a + x.l.qty, 0), sub = lines.reduce((a, x) => a + x.total, 0);
    const cc = $('#cart-count'); cc.textContent = '(' + count + ')';
    if (bumpKey) { cc.classList.remove('bumpA', 'bumpB'); void cc.offsetWidth; cc.classList.add(S.bumpN % 2 ? 'bumpA' : 'bumpB'); }
    $('#cart-count-2').textContent = 'Ver carrinho (' + count + ')';
    $('#subtotal-side').textContent = brl(sub); $('#subtotal').textContent = brl(sub);
    $('#cart-label').textContent = count ? count + (count === 1 ? ' item' : ' itens') : 'Nenhum item ainda';
    $('#cart-foot').style.display = lines.length ? 'flex' : 'none';
    if (!lines.length) {
      $('#lines').innerHTML = '<div style="min-height:320px;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:14px">' + rollHtml('spectrum', 96, '#0E0E0E', 'spin') +
        '<div style="font-weight:600;font-size:18px">Seu carrinho está vazio</div><div class="dim" style="font-size:15px;max-width:260px">Escolha uma bandagem ou um kit para a próxima prova.</div>' +
        '<button class="btn btn-light" data-shop style="margin-top:6px;min-height:48px;padding:0 24px;font-size:15px">Ver produtos</button></div>';
    } else {
      $('#lines').innerHTML = lines.map((x) => {
        const multi = coresDe(x.p).length > 1;
        const bump = x.key === bumpKey ? (S.bumpN % 2 ? 'bumpA' : 'bumpB') : '';
        return '<div class="line" style="display:grid;grid-template-columns:64px minmax(0,1fr) auto;gap:14px;align-items:center;padding:16px 0;box-shadow:inset 0 -1px 0 rgba(255,255,255,.07)">' +
          '<div style="width:64px;height:64px;border-radius:12px;background:#000;display:flex;align-items:center;justify-content:center;overflow:hidden">' + (fotoOk(x.p.foto_url) ? '<img src="' + esc(x.p.foto_url) + '" alt="" style="width:100%;height:100%;object-fit:cover">' : rollHtml(x.col.cor, 48)) + '</div>' +
          '<div style="min-width:0"><div style="font-weight:600;font-size:15px;line-height:1.3">' + esc(x.p.nome) + '</div><div class="dim" style="font-size:13px">' + (multi ? 'Cor: ' : '') + esc(x.col.nome) + '</div>' +
          '<div style="display:flex;align-items:center;gap:4px;margin-top:8px"><button class="btn qty" data-dec="' + esc(x.key) + '" aria-label="Diminuir quantidade"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg></button>' +
          '<span class="' + bump + '" style="display:inline-block;min-width:28px;text-align:center;font-weight:600;font-variant-numeric:tabular-nums">' + x.l.qty + '</span>' +
          '<button class="btn qty" data-inc="' + esc(x.key) + '" aria-label="Aumentar quantidade"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button></div></div>' +
          '<div style="display:flex;flex-direction:column;align-items:flex-end;gap:10px"><span style="font-weight:600;font-variant-numeric:tabular-nums">' + brl(x.total) + '</span><button class="btn" data-rm="' + esc(x.key) + '" aria-label="Remover ' + esc(x.p.nome) + '" style="min-height:32px;padding:0 10px;border-radius:999px;background:transparent;color:#A8A8A8;font:500 13px \'Instrument Sans\',sans-serif">Remover</button></div></div>';
      }).join('');
    }
    const msg = 'Olá! Quero fazer este pedido na loja Kinesio Therapy:\n\n' +
      lines.map((x) => '• ' + x.l.qty + 'x ' + x.p.nome + (coresDe(x.p).length > 1 ? ' (' + x.col.nome + ')' : '') + ': ' + brl(x.total)).join('\n') +
      '\n\nSubtotal: ' + brl(sub) + '\n\nComo combinamos o frete e o pagamento?';
    $('#checkout').href = waUrl(msg);
  }
  function setQty(key, q) {
    if (!S.cart[key]) return;
    if (q <= 0) delete S.cart[key]; else S.cart[key].qty = q;
    S.bumpN++; saveCart(); renderCart(key); renderGrid(false);
  }
  function openCart() { S.drawer = true; S.qv = null; $('#modal').hidden = true; $('#toast').hidden = true; renderCart(); $('#drawer').classList.add('open'); $('#dr-bg').classList.add('open'); $('#drawer').setAttribute('aria-hidden', 'false'); setTimeout(() => { const b = $('#drawer [data-close-cart]'); b && b.focus({ preventScroll: true }); }, 50); }
  function closeCart() { if (!S.drawer) return; S.drawer = false; $('#drawer').classList.remove('open'); $('#dr-bg').classList.remove('open'); $('#drawer').setAttribute('aria-hidden', 'true'); app.focus({ preventScroll: true }); }

  // ---------- Detalhes do produto ----------
  function openModal(id) {
    const p = S.produtos.find((x) => x.id === id); if (!p) return;
    S.qv = id; S.qvColor = Math.min(S.sel[id] || 0, coresDe(p).length - 1); S.qvQty = 1;
    renderModal(); $('#modal').hidden = false;
    setTimeout(() => { const b = $('#modal [data-close-modal].round'); b && b.focus({ preventScroll: true }); }, 50);
  }
  function closeModal() { if (!S.qv) return; S.qv = null; $('#modal').hidden = true; app.focus({ preventScroll: true }); }
  function renderModal() {
    const p = S.produtos.find((x) => x.id === S.qv); if (!p) return;
    const cores = coresDe(p), col = cores[S.qvColor];
    const visual = fotoOk(p.foto_url) ? fotoHtml(p.foto_url, p.nome, 'modal') : rollHtml(col.cor, 260, '#111', 'rot');
    const sws = cores.length > 1 ? '<div><div class="dim" style="font-size:14px;margin-bottom:8px">Cor: <span style="color:#F2F2F2">' + esc(col.nome) + '</span></div><div style="display:flex;gap:8px;flex-wrap:wrap">' +
      cores.map((c, i) => '<button class="btn sw lg" data-msw="' + i + '" aria-label="Cor ' + esc(c.nome) + '" aria-pressed="' + (i === S.qvColor) + '"><span style="background:' + fillOf(c.cor) + '"></span></button>').join('') + '</div></div>' : '';
    $('#modal-box').innerHTML =
      '<div style="flex:1 1 320px;min-height:340px;background:radial-gradient(circle at 50% 55%,#1E1E1E,#000 70%);display:flex;align-items:center;justify-content:center;border-radius:24px 0 0 24px">' + visual + '</div>' +
      '<div style="flex:1 1 340px;min-width:0;padding:36px;display:flex;flex-direction:column;gap:14px">' +
      '<span class="dim" style="font-size:14px">' + esc(p.categoria) + '</span>' +
      '<h3 id="m-name" class="display" style="margin:0;font-weight:900;font-size:44px;line-height:.95">' + esc(p.nome) + '</h3>' +
      '<div style="font-size:24px;font-weight:600;font-variant-numeric:tabular-nums">' + brl(p.preco) + '</div>' +
      '<p class="muted" style="margin:0;font-size:16px;white-space:pre-line">' + esc(p.descricao) + '</p>' + sws +
      '<div style="display:flex;align-items:center;gap:12px;margin-top:6px;flex-wrap:wrap"><div style="display:flex;align-items:center;gap:4px;padding:4px;border-radius:999px;background:#1A1A1A">' +
      '<button class="btn qty" data-mdec aria-label="Diminuir quantidade" style="width:40px;height:40px;background:transparent"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg></button>' +
      '<span style="min-width:28px;text-align:center;font-weight:600;font-variant-numeric:tabular-nums">' + S.qvQty + '</span>' +
      '<button class="btn qty" data-minc aria-label="Aumentar quantidade" style="width:40px;height:40px;background:transparent"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button></div>' +
      '<button class="btn btn-light fill" data-madd style="flex:1;min-width:180px;min-height:52px;font-size:16px">Adicionar ' + brl(p.preco * S.qvQty) + '</button></div></div>' +
      '<button class="btn round" data-close-modal aria-label="Fechar detalhes" style="position:absolute;top:14px;right:14px"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
  }

  // ---------- Eventos ----------
  function fmtData(d) { const [y, m, dd] = String(d).split('-'); return dd + '/' + m; }
  function renderEventos() {
    const box = $('#events');
    const cores = ['#FFC21A', '#FF5A6B', '#1FC8E6'];
    const list = S.eventos.slice(0, 4);
    if (!list.length) { box.innerHTML = '<p class="st muted" style="--d:3">Novas datas em breve. Acompanhe pelo Instagram ou chame no WhatsApp.</p>'; return; }
    box.innerHTML = list.map((e, i) =>
      '<div class="st" style="--d:' + (i + 3) + '"><div class="rowh" style="display:grid;grid-template-columns:110px minmax(0,1fr) auto;gap:20px;align-items:center;padding:20px 12px 20px 0;box-shadow:inset 0 1px 0 rgba(255,255,255,.12)' + (i === list.length - 1 ? ',inset 0 -1px 0 rgba(255,255,255,.12)' : '') + '">' +
      '<span class="display" style="font-weight:800;font-size:28px;color:' + cores[i % 3] + '">' + esc(fmtData(e.data)) + '</span>' +
      '<div><div style="font-weight:600">' + esc(e.nome) + '</div><div class="dim" style="font-size:15px">' + esc([e.local, e.tipo].filter(Boolean).join(', ')) + '</div></div>' +
      (e.slug && e.inscricoes_abertas ? '<a class="btn btn-light fill" href="/evento/?e=' + encodeURIComponent(e.slug) + '" style="min-height:44px;display:flex;align-items:center;padding:0 18px;font-size:15px;text-decoration:none">Inscrever-se</a>'
        : e.slug ? '<a class="btn btn-ghost" href="/evento/?e=' + encodeURIComponent(e.slug) + '" style="min-height:44px;display:flex;align-items:center;padding:0 16px;font-size:15px;text-decoration:none">Ver evento</a>'
        : /^https:\/\//.test(e.link || '') ? '<a class="btn btn-ghost" href="' + esc(e.link) + '" target="_blank" rel="noopener" style="min-height:44px;display:flex;align-items:center;padding:0 16px;font-size:15px;text-decoration:none">Ver prova</a>'
        : '<button class="btn btn-ghost" data-wa-evento="' + esc(e.nome) + '" style="min-height:44px;padding:0 16px;font-size:15px">Reservar horário</button>') +
      '</div></div>').join('');
  }

  // ---------- Curso ----------
  const CURSO = {
    online: { t: 'Curso online', d: 'Aulas gravadas para assistir no seu ritmo, material de apoio em PDF e grupo para tirar dúvidas.' },
    presencial: { t: 'Curso presencial', d: 'Um dia inteiro de prática em turma pequena, com correção individual de cada aplicação. Fita e material inclusos.' }
  };
  function renderCurso(anim) {
    const on = S.course === 'online', c = CURSO[S.course], cfg = S.config;
    $('#pill').style.translate = on ? '0 0' : 'calc(100% + 6px) 0';
    $$('[data-course]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.course === S.course)));
    $('#course-title').textContent = c.t; $('#course-desc').textContent = c.d;
    const preco = on ? cfg.curso_online_preco : cfg.curso_presencial_preco;
    $('#course-price').textContent = preco != null ? brl(preco) : 'Consulte';
    $('#course-parc').innerHTML = cfg.curso_parcelas ? 'ou ' + esc(cfg.curso_parcelas) + ' no cartão' : '&nbsp;';
    if (anim) { const t = $('#course-text'); t.classList.remove('swap'); void t.offsetWidth; t.classList.add('swap'); }
  }

  // ---------- Contato ----------
  function waUrl(msg) {
    const n = onlyDigits(S.config.whatsapp);
    return (n ? 'https://wa.me/' + n : 'https://wa.me/') + '?text=' + encodeURIComponent(msg);
  }
  function renderContato() {
    const cfg = S.config;
    $('#wa-link').href = waUrl('Olá! Vim pelo site da Kinesio Therapy e quero agendar uma aplicação.');
    const ig = String(cfg.instagram || '').replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/.*$/, '');
    const igl = $('#ig-link');
    if (ig) { igl.href = 'https://instagram.com/' + encodeURIComponent(ig); igl.style.display = ''; } else igl.style.display = 'none';
    $('#footer-line').textContent = ['Kinesio Therapy', cfg.cidade, cfg.cnpj ? 'CNPJ ' + cfg.cnpj : ''].filter(Boolean).join('. ');
  }

  // ---------- Cliques ----------
  app.addEventListener('click', (e) => {
    const t = e.target.closest('button, a'); if (!t) return;
    const d = t.dataset;
    if (d.go !== undefined) return go(+d.go);
    if ('openCart' in d) return openCart();
    if ('closeCart' in d) return closeCart();
    if ('closeModal' in d) return closeModal();
    if ('shop' in d) { closeCart(); return go(3); }
    if (d.cat) { if (S.cat !== d.cat) { S.cat = d.cat; S.catN++; renderCats(); renderGrid(true); } return; }
    if (d.sw) { S.sel[d.sw] = +d.i; return renderGrid(false); }
    if (d.add) return addToCart(d.add, S.sel[d.add] || 0, 1);
    if (d.qv) return openModal(d.qv);
    if (d.inc) return setQty(d.inc, S.cart[d.inc].qty + 1);
    if (d.dec) return setQty(d.dec, S.cart[d.dec].qty - 1);
    if (d.rm) return setQty(d.rm, 0);
    if (d.msw !== undefined) { S.qvColor = +d.msw; S.sel[S.qv] = S.qvColor; return renderModal(); }
    if ('minc' in d) { S.qvQty++; return renderModal(); }
    if ('mdec' in d) { S.qvQty = Math.max(1, S.qvQty - 1); return renderModal(); }
    if ('madd' in d) { const id = S.qv, c = S.qvColor, q = S.qvQty; closeModal(); return addToCart(id, c, q); }
    if (d.course) { if (S.course !== d.course) { S.course = d.course; renderCurso(true); } return; }
    if (d.waEvento) { window.open(waUrl('Olá! Quero reservar um horário de aplicação na ' + d.waEvento + '.'), '_blank', 'noopener'); return; }
  });
  $('#dr-bg').addEventListener('click', closeCart);
  $('#course-buy').addEventListener('click', () => {
    const cfg = S.config;
    if (S.course === 'online' && /^https:\/\//.test(cfg.curso_online_link || '')) { window.open(cfg.curso_online_link, '_blank', 'noopener'); return; }
    window.open(waUrl('Olá! Quero me inscrever no ' + CURSO[S.course].t.toLowerCase() + ' de bandagem da Kinesio Therapy.'), '_blank', 'noopener');
  });

  // ---------- Dados ----------
  async function carregar() {
    const cfg = window.KT_CONFIG || {};
    if (!window.supabase || !cfg.SUPABASE_URL) { $('#grid').innerHTML = '<p class="dim">Não foi possível carregar a loja agora. Tente recarregar a página.</p>'; return; }
    const db = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY, { auth: { persistSession: false } });
    const hoje = new Date(); const iso = new Date(hoje.getTime() - hoje.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const [p, e, c] = await Promise.all([
      db.from('produtos').select('id,nome,categoria,preco,descricao,cores,foto_url,ordem').eq('ativo', true).order('ordem').order('criado_em'),
      db.from('eventos').select('id,data,nome,local,tipo,link,slug,inscricoes_abertas').eq('ativo', true).gte('data', iso).order('data'),
      db.from('config').select('*').eq('id', 1).maybeSingle()
    ]);
    if (p.error) { $('#grid').innerHTML = '<p class="dim">Não foi possível carregar os produtos agora. Tente recarregar a página.</p>'; }
    S.produtos = p.data || []; S.eventos = e.data || []; S.config = c.data || {};
    renderCats(); renderGrid(false); renderCart(); renderEventos(); renderCurso(false); renderContato();
  }

  // o palco nunca rola: só as cenas por dentro
  app.addEventListener('scroll', () => { if (app.scrollLeft || app.scrollTop) { app.scrollLeft = 0; app.scrollTop = 0; } });

  paintScenes(); renderCurso(false); renderContato(); renderCart();
  app.focus({ preventScroll: true });
  carregar();
})();
