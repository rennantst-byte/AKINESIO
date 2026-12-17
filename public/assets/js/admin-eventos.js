(() => {
  'use strict';
  // Eventos no painel: página do evento, valores (ingressos), inscrições, relatórios e check-in.
  const K = () => window.KTA;
  const brl = (n) => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''));
  const slugify = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  const hoje = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const dt = (d) => d ? new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
  const localInput = (iso) => { if (!iso) return ''; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
  const linkEvento = (e) => location.origin + '/evento/?e=' + encodeURIComponent(e.slug || '');
  const STATUS = { pago: ['Pago', 'on'], pendente: ['Aguardando', 'wait'], cancelado: ['Cancelado', 'off'], reembolsado: ['Reembolsado', 'off'] };
  const css = document.createElement('style');
  css.textContent = '.badge.wait{background:rgba(255,194,26,.15);color:#FFC21A}.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-bottom:22px}.stat{padding:18px;border-radius:16px;background:#121212;box-shadow:inset 0 0 0 1px rgba(255,255,255,.06)}.stat b{display:block;font:900 34px/1 "Big Shoulders Display";font-variant-numeric:tabular-nums;margin-top:6px}.tbl-wrap{overflow-x:auto;border-radius:16px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.06)}.tbl{width:100%;border-collapse:collapse;font-size:14px;min-width:860px}.tbl th{text-align:left;font-weight:600;color:#A8A8A8;padding:12px;background:#111;position:sticky;top:0}.tbl td{padding:12px;border-top:1px solid rgba(255,255,255,.06);vertical-align:middle}.tbl tr:hover td{background:#0F0F0F}.tbl td.num{font-variant-numeric:tabular-nums;white-space:nowrap}.filters{display:flex;gap:10px;flex-wrap:wrap;margin:16px 0}.filters input{max-width:320px}.filters select{width:auto;min-width:170px}.mini{min-height:32px!important;padding:0 10px!important;font-size:13px!important}.qrbox{background:#fff;border-radius:14px;padding:12px;width:220px}.qrbox svg{width:100%;height:auto;display:block}';
  document.head.appendChild(css);

  let eventos = [], aberto = null, filtro = { q: '', st: 'todos' };

  window.KTE = { carregar: () => (aberto ? abrirEvento(aberto) : lista()) };
  const prevAba = window.KTA_aba;
  window.KTA_aba = (t) => { if (prevAba) prevAba(t); if (t === 'eventos') window.KTE.carregar(); };
  const box = () => document.getElementById('t-eventos');

  // ================= Lista de eventos =================
  async function lista() {
    const { db, esc, toast, traduz } = K();
    aberto = null;
    const [{ data, error }, { data: ins }, { data: gsAll }] = await Promise.all([
      db.from('eventos').select('*').order('data', { ascending: false }),
      db.from('inscricoes').select('evento_id,status,valor,checkin_em'),
      db.from('ingressos').select('evento_id').eq('ativo', true)
    ]);
    if (error) return toast(traduz(error.message), true);
    eventos = data || [];
    const h = hoje(), fut = eventos.filter((e) => e.data >= h).sort((a, b) => a.data.localeCompare(b.data)), pas = eventos.filter((e) => e.data < h);
    const row = (e, passado) => {
      const is = (ins || []).filter((i) => i.evento_id === e.id), pagos = is.filter((i) => i.status === 'pago'), pend = is.filter((i) => i.status === 'pendente');
      const total = pagos.reduce((a, i) => a + Number(i.valor), 0), [y, m, d] = e.data.split('-');
      const st = passado ? '<span class="badge off">Já passou</span>' : !e.ativo ? '<span class="badge off">Oculto</span>' : e.inscricoes_abertas ? ((gsAll || []).some((g) => g.evento_id === e.id) ? '<span class="badge on">Inscrições abertas</span>' : '<span class="badge off">Falta cadastrar valores</span>') : '<span class="badge off">Sem inscrição online</span>';
      return '<div class="item' + (passado || !e.ativo ? ' off' : '') + '"><div class="date">' + d + '/' + m + '<small>' + y + '</small></div>' +
        '<div><h3>' + esc(e.nome) + st + '</h3><div class="meta">' + esc([e.local, e.horario].filter(Boolean).join('. ')) + (is.length ? (e.local ? '. ' : '') + pagos.length + ' pagos, ' + pend.length + ' aguardando, ' + brl(total) : '') + '</div></div>' +
        '<div class="acts"><button class="btn sm primary" data-abrir="' + e.id + '">Inscrições e valores</button><button class="btn sm" data-editar="' + e.id + '">Editar</button>' +
        (e.slug ? '<button class="btn sm" data-copiar="' + e.id + '">Copiar link</button>' : '') + '<button class="btn sm danger" data-excluir="' + e.id + '">Excluir</button></div></div>';
    };
    box().innerHTML = '<div class="head"><div><h1>Eventos</h1><p class="muted">Cada evento tem uma página com link próprio para divulgar, valores, inscrição com pagamento e lista de participantes.</p></div><button class="btn primary" id="ev-novo">Novo evento</button></div>' +
      '<div class="list">' + (fut.length ? fut.map((e) => row(e, false)).join('') : '<div class="empty">Nenhum evento futuro. Clique em <strong>Novo evento</strong>.</div>') + '</div>' +
      (pas.length ? '<h2 style="font-size:24px;margin:28px 0 8px;color:#A8A8A8">Já passaram</h2><div class="list">' + pas.map((e) => row(e, true)).join('') + '</div>' : '');
    const b = box();
    b.querySelector('#ev-novo').onclick = () => formEvento(null);
    b.querySelectorAll('[data-abrir]').forEach((x) => { x.onclick = () => abrirEvento(x.dataset.abrir); });
    b.querySelectorAll('[data-editar]').forEach((x) => { x.onclick = () => formEvento(eventos.find((e) => e.id === x.dataset.editar)); });
    b.querySelectorAll('[data-copiar]').forEach((x) => { x.onclick = () => copiar(linkEvento(eventos.find((e) => e.id === x.dataset.copiar))); });
    b.querySelectorAll('[data-excluir]').forEach((x) => { x.onclick = () => excluir(eventos.find((e) => e.id === x.dataset.excluir)); });
  }
  async function copiar(t) { try { await navigator.clipboard.writeText(t); K().toast('Link copiado. É só colar no WhatsApp ou Instagram.'); } catch (e) { prompt('Copie o link:', t); } }
  async function excluir(e) {
    const { db, toast, traduz } = K();
    const { count } = await db.from('inscricoes').select('id', { count: 'exact', head: true }).eq('evento_id', e.id).eq('status', 'pago');
    if (!confirm('Excluir o evento "' + e.nome + '"?' + (count ? ' Ele tem ' + count + ' inscrições pagas, que também serão apagadas. Prefira ocultar o evento ou exportar a lista antes.' : '') + ' Não dá para desfazer.')) return;
    const { error } = await db.from('eventos').delete().eq('id', e.id);
    if (error) return toast(traduz(error.message), true);
    toast('Evento excluído.'); lista();
  }

  // ================= Editor do evento =================
  function formEvento(e) {
    const { esc, db, toast } = K();
    let capa = null, tirarCapa = false;
    K().abrirForm(e ? 'Editar evento' : 'Novo evento',
      '<label>Nome do evento<input name="nome" required maxlength="120" value="' + esc(e ? e.nome : '') + '" placeholder="Ex.: Brutus Race Fortaleza"></label>' +
      '<label>Endereço da página<input name="slug" maxlength="60" value="' + esc(e ? e.slug || '' : '') + '" placeholder="brutus-race-fortaleza"><small id="slug-prev" class="muted"></small></label>' +
      '<div class="two"><label>Data<input name="data" type="date" required value="' + esc(e ? e.data : '') + '"></label><label>Horário<input name="horario" maxlength="40" value="' + esc(e ? e.horario || '' : '') + '" placeholder="07:00 às 12:00"></label></div>' +
      '<div class="two"><label>Local<input name="local" maxlength="120" value="' + esc(e ? e.local || '' : '') + '" placeholder="Ex.: Parque do Cocó"></label><label>Endereço<input name="endereco" maxlength="200" value="' + esc(e ? e.endereco || '' : '') + '" placeholder="Rua, número, bairro, cidade"></label></div>' +
      '<label>Chamada curta<input name="tipo" maxlength="120" value="' + esc(e ? e.tipo || '' : '') + '" placeholder="Ex.: Tenda de aplicação antes da largada"><small class="muted">Aparece na agenda do site.</small></label>' +
      '<label>Descrição<textarea name="descricao" maxlength="4000" placeholder="O que está incluso, como funciona, o que levar">' + esc(e ? e.descricao || '' : '') + '</textarea></label>' +
      '<div><div class="legend">Foto de capa</div><div class="photo" style="margin-top:6px"><div class="prev" id="capa-prev">' + (e && e.capa_url ? '<img src="' + esc(e.capa_url) + '" alt="">' : 'Sem foto: usa uma foto padrão') + '</div>' +
      '<div style="display:flex;flex-direction:column;gap:8px"><label class="btn sm" style="position:relative;flex-direction:row">Escolher foto<input type="file" name="capa" accept="image/*,.heic,.heif" style="position:absolute;opacity:0;width:1px;height:1px"></label><button type="button" class="btn sm" id="capa-rm"' + (e && e.capa_url ? '' : ' hidden') + '>Remover foto</button></div></div></div>' +
      '<label class="check"><input type="checkbox" name="inscricoes"' + (!e || e.inscricoes_abertas ? ' checked' : '') + '> Receber inscrições online (com pagamento)</label>' +
      '<label>Inscrições até (opcional)<input name="ate" type="datetime-local" value="' + localInput(e && e.inscricoes_ate) + '"></label>' +
      '<label>Link externo da prova (opcional)<input name="link" type="url" value="' + esc(e ? e.link || '' : '') + '" placeholder="https://…"></label>' +
      '<label>Termo de responsabilidade<textarea name="termo" maxlength="6000" placeholder="Deixe vazio para usar o termo padrão de bandagem">' + esc(e ? e.termo || '' : '') + '</textarea></label>' +
      '<label class="check"><input type="checkbox" name="ativo"' + (!e || e.ativo ? ' checked' : '') + '> Evento visível no site</label>',
      async (f) => {
        const nome = f.nome.value.trim(), data = f.data.value, link = f.link.value.trim();
        if (!nome) throw new Error('Dê um nome ao evento.');
        if (!data) throw new Error('Escolha a data do evento.');
        if (link && !/^https:\/\//.test(link)) throw new Error('O link precisa começar com https://');
        const slug = slugify(f.slug.value || nome) || slugify(nome + '-' + data);
        let capa_url = e ? e.capa_url : null;
        if (tirarCapa) capa_url = null;
        if (capa) {
          const path = 'eventos/' + uid() + '.' + (capa.type === 'image/webp' ? 'webp' : 'jpg');
          const { error: ue } = await db.storage.from('produtos').upload(path, capa, { contentType: capa.type, cacheControl: '31536000' });
          if (ue) throw new Error('Não foi possível enviar a foto: ' + ue.message);
          capa_url = db.storage.from('produtos').getPublicUrl(path).data.publicUrl;
        }
        const row = { nome, slug, data, horario: f.horario.value.trim() || null, local: f.local.value.trim() || null, endereco: f.endereco.value.trim() || null,
          tipo: f.tipo.value.trim() || null, descricao: f.descricao.value.trim() || null, capa_url, link: link || null, termo: f.termo.value.trim() || null,
          inscricoes_abertas: f.inscricoes.checked, inscricoes_ate: f.ate.value ? new Date(f.ate.value).toISOString() : null, ativo: f.ativo.checked };
        const res = e ? await db.from('eventos').update(row).eq('id', e.id).select('id').single() : await db.from('eventos').insert(row).select('id').single();
        if (res.error) { if (/eventos_slug_uidx|duplicate/i.test(res.error.message)) throw new Error('Já existe um evento com esse endereço de página. Mude o endereço.'); throw res.error; }
        if (e && e.capa_url && e.capa_url !== capa_url) { const m = e.capa_url.match(/\/object\/public\/produtos\/(.+)$/); if (m) db.storage.from('produtos').remove([decodeURIComponent(m[1])]); }
        toast(e ? 'Evento atualizado.' : 'Evento criado. Agora cadastre os valores.');
        if (!e) setTimeout(() => abrirEvento(res.data.id), 300); else window.KTE.carregar();
      },
      (f) => {
        const prev = () => { document.getElementById('slug-prev').textContent = location.origin + '/evento/?e=' + (slugify(f.slug.value || f.nome.value) || '…'); };
        let editouSlug = !!(e && e.slug);
        f.nome.addEventListener('input', () => { if (!editouSlug) f.slug.value = slugify(f.nome.value); prev(); });
        f.slug.addEventListener('input', () => { editouSlug = true; prev(); }); prev();
        f.capa.addEventListener('change', async () => {
          const file = f.capa.files[0]; f.capa.value = ''; if (!file) return;
          try { const p = await window.KTImg.editar(file, 'Ajustar foto de capa'); if (!p) return; capa = p; tirarCapa = false;
            document.getElementById('capa-prev').innerHTML = '<img src="' + URL.createObjectURL(p) + '" alt="">'; document.getElementById('capa-rm').hidden = false; } catch (x) { K().setErr(f, x.message); }
        });
        document.getElementById('capa-rm').onclick = () => { capa = null; tirarCapa = true; document.getElementById('capa-prev').textContent = 'Sem foto: usa uma foto padrão'; document.getElementById('capa-rm').hidden = true; };
      });
  }

  // ================= Detalhe: valores e inscrições =================
  async function abrirEvento(id) {
    const { db, esc, toast, traduz } = K();
    aberto = id;
    const [{ data: e }, { data: gs }, { data: ins, error }] = await Promise.all([
      db.from('eventos').select('*').eq('id', id).maybeSingle(),
      db.from('ingressos').select('*').eq('evento_id', id).order('ordem').order('preco'),
      db.from('inscricoes').select('*').eq('evento_id', id).order('criado_em', { ascending: false })
    ]);
    if (!e) { aberto = null; return lista(); }
    if (error) return toast(traduz(error.message), true);
    const agora = new Date(), lst = (ins || []).map((i) => ({ ...i, _exp: i.status === 'pendente' && new Date(i.expira_em) < agora }));
    const pagos = lst.filter((i) => i.status === 'pago'), pend = lst.filter((i) => i.status === 'pendente' && !i._exp);
    const total = pagos.reduce((a, i) => a + Number(i.valor), 0), chk = pagos.filter((i) => i.checkin_em).length;
    const ocup = (g) => lst.filter((i) => i.ingresso_id === g.id && (i.status === 'pago' || (i.status === 'pendente' && !i._exp))).length;
    const link = linkEvento(e);
    let qr = ''; try { const q = qrcode(0, 'M'); q.addData(link); q.make(); qr = q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); } catch (x) {}
    box().innerHTML = '<button class="link" id="ev-voltar">Voltar para eventos</button>' +
      '<div class="head" style="margin-top:4px"><div><h1>' + esc(e.nome) + '</h1><p class="muted">' + new Date(e.data + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }) + (e.local ? '. ' + esc(e.local) : '') + '</p></div>' +
      '<div class="acts" style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" id="ev-edit">Editar evento</button><a class="btn" href="/admin/checkin/?e=' + e.id + '" target="_blank" rel="noopener">Abrir check-in</a></div></div>' +
      (!e.inscricoes_abertas || !e.ativo ? '<div class="panel" style="padding:14px 18px;margin-bottom:16px;box-shadow:inset 3px 0 0 #FFC21A">' + (!e.ativo ? 'Este evento está oculto do site.' : 'As inscrições online estão desligadas. Ligue em "Editar evento" para receber inscrições.') + '</div>' : '') +
      (e.ativo && e.inscricoes_abertas && !(gs || []).some((g) => g.ativo) ? '<div class="panel" style="padding:14px 18px;margin-bottom:16px;box-shadow:inset 3px 0 0 #FFC21A"><b>Falta cadastrar os valores.</b> Sem pelo menos um valor ativo, a página do evento mostra "Inscrições em breve" e ninguém consegue se inscrever. Use o botão "Novo valor" abaixo (para evento gratuito, coloque preço 0).</div>' : '') +
      '<div class="stats"><div class="stat"><span class="muted">Inscritos pagos</span><b>' + pagos.length + '</b></div><div class="stat"><span class="muted">Aguardando pagamento</span><b>' + pend.length + '</b></div>' +
      '<div class="stat"><span class="muted">Arrecadado</span><b>' + brl(total) + '</b></div><div class="stat"><span class="muted">Check-ins</span><b>' + chk + (pagos.length ? '<small style="font-size:16px;color:#8F8F8F"> de ' + pagos.length + '</small>' : '') + '</b></div></div>' +
      '<div class="panel" style="flex-direction:row;flex-wrap:wrap;align-items:center;gap:24px;margin-bottom:24px"><div class="qrbox" id="qrbox">' + qr + '</div><div style="flex:1;min-width:240px;display:flex;flex-direction:column;gap:10px">' +
      '<h2 style="font-size:28px;margin:0">Link de divulgação</h2><input readonly value="' + esc(link) + '" id="ev-link"><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm primary" id="ev-copiar">Copiar link</button><a class="btn sm" href="' + esc(link) + '" target="_blank" rel="noopener">Abrir página</a>' +
      '<button class="btn sm" id="ev-qr">Baixar QR Code</button><a class="btn sm" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(e.nome + '. Inscrições: ' + link) + '">Enviar no WhatsApp</a></div></div></div>' +
      '<div class="head"><div><h1 style="font-size:36px">Valores</h1><p class="muted">Opções que o participante escolhe. Vagas vazias = sem limite.</p></div><button class="btn primary" id="g-novo">Novo valor</button></div>' +
      '<div class="list" style="margin-bottom:28px">' + ((gs || []).length ? gs.map((g) => '<div class="item' + (g.ativo ? '' : ' off') + '"><div class="thumb" style="font-weight:600;color:#1FC8E6;font-size:13px;text-align:center">' + (g.vagas != null ? ocup(g) + '/' + g.vagas : ocup(g)) + '</div>' +
        '<div><h3>' + esc(g.nome) + ' <span style="font-weight:600;margin-left:6px">' + (Number(g.preco) ? brl(g.preco) : 'Grátis') + '</span>' + (g.ativo ? '' : '<span class="badge off">Pausado</span>') + '</h3><div class="meta">' + esc(g.descricao || '') + (g.vendas_ate ? (g.descricao ? '. ' : '') + 'Vendas até ' + dt(g.vendas_ate) : '') + '</div></div>' +
        '<div class="acts"><button class="btn sm" data-g-edit="' + g.id + '">Editar</button><button class="btn sm danger" data-g-del="' + g.id + '">Excluir</button></div></div>').join('')
        : '<div class="empty">Cadastre pelo menos um valor, por exemplo "Aplicação na prova".</div>') + '</div>' +
      '<div class="head"><div><h1 style="font-size:36px">Inscrições</h1><p class="muted">' + lst.length + ' no total.</p></div><button class="btn" id="ev-csv"' + (lst.length ? '' : ' disabled') + '>Exportar relatório (Excel)</button></div>' +
      '<div class="filters"><input id="f-q" placeholder="Buscar por nome, CPF, e-mail ou código" value="' + esc(filtro.q) + '"><select id="f-st"><option value="todos">Todas</option><option value="pago">Pagas</option><option value="pendente">Aguardando pagamento</option><option value="checkin">Fizeram check-in</option><option value="semcheckin">Pagas sem check-in</option><option value="cancelado">Canceladas e expiradas</option></select></div>' +
      '<div id="ins-tab"></div>';
    const b = box();
    b.querySelector('#f-st').value = filtro.st;
    b.querySelector('#ev-voltar').onclick = () => { aberto = null; lista(); };
    b.querySelector('#ev-edit').onclick = () => formEvento(e);
    b.querySelector('#ev-copiar').onclick = () => copiar(link);
    b.querySelector('#ev-qr').onclick = () => baixarQR(link, e.slug || 'evento');
    b.querySelector('#g-novo').onclick = () => formIngresso(e, null, (gs || []).length);
    b.querySelectorAll('[data-g-edit]').forEach((x) => { x.onclick = () => formIngresso(e, gs.find((g) => g.id === x.dataset.gEdit)); });
    b.querySelectorAll('[data-g-del]').forEach((x) => { x.onclick = async () => {
      const g = gs.find((y) => y.id === x.dataset.gDel), usados = lst.filter((i) => i.ingresso_id === g.id).length;
      if (usados) { if (!confirm('Esta opção já tem ' + usados + ' inscrições. Em vez de excluir, ela será pausada (some da página). Continuar?')) return;
        const { error: er } = await db.from('ingressos').update({ ativo: false }).eq('id', g.id); if (er) return toast(traduz(er.message), true); toast('Opção pausada.'); return abrirEvento(id); }
      if (!confirm('Excluir a opção "' + g.nome + '"?')) return;
      const { error: er } = await db.from('ingressos').delete().eq('id', g.id); if (er) return toast(traduz(er.message), true); toast('Opção excluída.'); abrirEvento(id);
    }; });
    const tab = () => tabela(e, lst);
    b.querySelector('#f-q').oninput = (ev) => { filtro.q = ev.target.value; tab(); };
    b.querySelector('#f-st').onchange = (ev) => { filtro.st = ev.target.value; tab(); };
    b.querySelector('#ev-csv').onclick = () => exportar(e, filtrar(lst));
    tab();
  }

  function filtrar(lst) {
    const q = filtro.q.trim().toLowerCase(), qd = q.replace(/\D/g, '');
    return lst.filter((i) => {
      const st = filtro.st;
      if (st === 'pago' && i.status !== 'pago') return false;
      if (st === 'pendente' && !(i.status === 'pendente' && !i._exp)) return false;
      if (st === 'checkin' && !i.checkin_em) return false;
      if (st === 'semcheckin' && !(i.status === 'pago' && !i.checkin_em)) return false;
      if (st === 'cancelado' && !(i.status === 'cancelado' || i.status === 'reembolsado' || i._exp)) return false;
      if (!q) return true;
      return (i.nome || '').toLowerCase().includes(q) || (i.email || '').includes(q) || (i.codigo || '').toLowerCase().includes(q) || (qd.length >= 3 && ((i.cpf || '').includes(qd) || (i.whatsapp || '').includes(qd)));
    });
  }
  const cpfFmt = (c) => String(c || '').replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  const telFmt = (t) => { const d = String(t || '').replace(/^55(?=\d{10,11}$)/, ''); return d.length >= 10 ? '(' + d.slice(0, 2) + ') ' + d.slice(2, d.length - 4) + '-' + d.slice(-4) : d; };
  const waNum = (t) => { const d = String(t || '').replace(/\D/g, ''); return d.length <= 11 ? '55' + d : d; };
  const metodoTxt = (m) => ({ pix: 'Pix', cartao: 'Cartão', manual: 'Manual', gratuito: 'Gratuito' }[m] || m || '');

  function tabela(e, lst) {
    const { esc, db, toast, traduz } = K();
    const rows = filtrar(lst), el = document.getElementById('ins-tab');
    if (!rows.length) { el.innerHTML = '<div class="empty">' + (lst.length ? 'Nenhuma inscrição com esse filtro.' : 'Nenhuma inscrição ainda. Divulgue o link do evento.') + '</div>'; return; }
    el.innerHTML = '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Participante</th><th>Contato</th><th>Opção</th><th>Valor</th><th>Situação</th><th>Check-in</th><th></th></tr></thead><tbody>' + rows.map((i) => {
      const [t, c] = i._exp ? ['Reserva expirada', 'off'] : STATUS[i.status] || [i.status, 'off'];
      return '<tr><td><strong>' + esc(i.nome) + '</strong><div class="muted" style="font-size:12px">CPF ' + esc(cpfFmt(i.cpf)) + '. ' + esc(i.codigo) + '</div></td>' +
        '<td><a href="https://wa.me/' + waNum(i.whatsapp) + '" target="_blank" rel="noopener">' + esc(telFmt(i.whatsapp)) + '</a><div class="muted" style="font-size:12px">' + esc(i.email) + '</div></td>' +
        '<td>' + esc(i.ingresso_nome) + '</td><td class="num">' + brl(i.valor) + '<div class="muted" style="font-size:12px">' + esc(metodoTxt(i.metodo)) + '</div></td>' +
        '<td><span class="badge ' + c + '" style="margin:0">' + t + '</span><div class="muted" style="font-size:12px">' + esc(i.status === 'pago' ? dt(i.pago_em) : dt(i.criado_em)) + '</div></td>' +
        '<td>' + (i.checkin_em ? '<span style="color:#5FE0B0">' + dt(i.checkin_em) + '</span>' : i.status === 'pago' ? '<button class="btn mini" data-chk="' + i.id + '">Marcar</button>' : '') + '</td>' +
        '<td style="white-space:nowrap">' + (i.status === 'pendente' || i._exp || i.status === 'cancelado' ? '<button class="btn mini primary" data-pagar="' + i.id + '">Confirmar pagamento</button> ' : '') +
        (i.status === 'pendente' && !i._exp ? '<button class="btn mini" data-cancelar="' + i.id + '">Cancelar</button>' : '') +
        (i.status === 'pago' && i.checkin_em ? '<button class="btn mini" data-unchk="' + i.id + '">Desfazer check-in</button>' : '') + '</td></tr>';
    }).join('') + '</tbody></table></div>';
    const upd = async (iid, row, msg) => { const { error } = await db.from('inscricoes').update(row).eq('id', iid); if (error) return toast(traduz(error.message), true); toast(msg); abrirEvento(e.id); };
    el.querySelectorAll('[data-pagar]').forEach((x) => { x.onclick = () => { const i = lst.find((y) => y.id === x.dataset.pagar); if (confirm('Confirmar que ' + i.nome + ' pagou ' + brl(i.valor) + ' por fora (Pix direto, dinheiro)? A inscrição passa a valer como paga.')) upd(i.id, { status: 'pago', pago_em: new Date().toISOString(), metodo: i.metodo && i.metodo !== 'manual' ? i.metodo : 'manual', observacao: 'Confirmado manualmente no painel' }, 'Pagamento confirmado.'); }; });
    el.querySelectorAll('[data-cancelar]').forEach((x) => { x.onclick = () => { if (confirm('Cancelar esta inscrição? A vaga é liberada.')) upd(x.dataset.cancelar, { status: 'cancelado', observacao: 'Cancelada no painel' }, 'Inscrição cancelada.'); }; });
    el.querySelectorAll('[data-chk]').forEach((x) => { x.onclick = () => upd(x.dataset.chk, { checkin_em: new Date().toISOString() }, 'Check-in registrado.'); });
    el.querySelectorAll('[data-unchk]').forEach((x) => { x.onclick = () => { if (confirm('Desfazer o check-in?')) upd(x.dataset.unchk, { checkin_em: null }, 'Check-in desfeito.'); }; });
  }

  function exportar(e, rows) {
    const cab = ['Código', 'Nome', 'CPF', 'WhatsApp', 'E-mail', 'Opção', 'Valor', 'Situação', 'Forma de pagamento', 'Pago em', 'Check-in', 'Inscrito em', 'Aceitou termo', 'Aceitou LGPD'];
    const cel = (v) => { const s = String(v ?? ''); return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const linhas = rows.map((i) => [i.codigo, i.nome, cpfFmt(i.cpf), telFmt(i.whatsapp), i.email, i.ingresso_nome, Number(i.valor).toFixed(2).replace('.', ','),
      i._exp ? 'Reserva expirada' : (STATUS[i.status] || [i.status])[0], metodoTxt(i.metodo), i.pago_em ? new Date(i.pago_em).toLocaleString('pt-BR') : '', i.checkin_em ? new Date(i.checkin_em).toLocaleString('pt-BR') : '',
      new Date(i.criado_em).toLocaleString('pt-BR'), i.aceite_termo ? 'Sim' : 'Não', i.aceite_lgpd ? 'Sim' : 'Não'].map(cel).join(';'));
    const csv = '\ufeff' + [cab.join(';')].concat(linhas).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'inscricoes-' + (e.slug || 'evento') + '-' + hoje() + '.csv'; a.click();
    K().toast(rows.length + ' inscrições exportadas. Abra no Excel.');
  }

  function baixarQR(link, nome) {
    try {
      const q = qrcode(0, 'H'); q.addData(link); q.make();
      const n = q.getModuleCount(), cell = Math.floor(1000 / (n + 8)), size = cell * (n + 8), c = document.createElement('canvas'); c.width = c.height = size;
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, size, size); g.fillStyle = '#000';
      for (let r = 0; r < n; r++) for (let col = 0; col < n; col++) if (q.isDark(r, col)) g.fillRect((col + 4) * cell, (r + 4) * cell, cell, cell);
      c.toBlob((bl) => { const a = document.createElement('a'); a.href = URL.createObjectURL(bl); a.download = 'qrcode-' + nome + '.png'; a.click(); }, 'image/png');
    } catch (x) { K().toast('Não foi possível gerar o QR Code.', true); }
  }

  function formIngresso(e, g, n) {
    const { esc, db, toast } = K();
    K().abrirForm(g ? 'Editar valor' : 'Novo valor',
      '<label>Nome da opção<input name="nome" required maxlength="80" value="' + esc(g ? g.nome : '') + '" placeholder="Ex.: Aplicação na prova"></label>' +
      '<label>Descrição (opcional)<input name="descricao" maxlength="200" value="' + esc(g ? g.descricao || '' : '') + '" placeholder="Ex.: Inclui avaliação e aplicação em 1 articulação"></label>' +
      '<div class="two"><label>Preço (R$)<input name="preco" inputmode="decimal" required value="' + esc(g ? K().precoTxt(g.preco) : '') + '" placeholder="Ex.: 40,00"><small class="muted">0 = gratuito</small></label>' +
      '<label>Vagas<input name="vagas" type="number" min="0" step="1" value="' + (g && g.vagas != null ? g.vagas : '') + '" placeholder="Sem limite"></label></div>' +
      '<div class="two"><label>Vender até (opcional)<input name="ate" type="datetime-local" value="' + localInput(g && g.vendas_ate) + '"><small class="muted">Útil para lotes: Lote 1 até uma data.</small></label>' +
      '<label>Ordem<input name="ordem" type="number" step="1" value="' + (g ? g.ordem : (n || 0) + 1) + '"></label></div>' +
      '<label class="check"><input type="checkbox" name="ativo"' + (!g || g.ativo ? ' checked' : '') + '> À venda</label>',
      async (f) => {
        const nome = f.nome.value.trim(), preco = K().parsePreco(f.preco.value);
        if (!nome) throw new Error('Dê um nome à opção.');
        if (preco == null || Number.isNaN(preco)) throw new Error('Preço inválido. Use o formato 40,00.');
        const row = { evento_id: e.id, nome, descricao: f.descricao.value.trim() || null, preco, vagas: f.vagas.value === '' ? null : parseInt(f.vagas.value, 10),
          vendas_ate: f.ate.value ? new Date(f.ate.value).toISOString() : null, ordem: parseInt(f.ordem.value, 10) || 0, ativo: f.ativo.checked };
        const { error } = g ? await db.from('ingressos').update(row).eq('id', g.id) : await db.from('ingressos').insert(row);
        if (error) throw error;
        toast(g ? 'Valor atualizado.' : 'Valor cadastrado.'); abrirEvento(e.id);
      });
  }
})();
