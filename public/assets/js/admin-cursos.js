(() => {
  'use strict';
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''));
  // Módulo de treinamento do painel: cursos, aulas, vídeos, atividade, alunos e correções.
  const LIMITE_VIDEO = 50 * 1024 * 1024;          // limite por arquivo no plano gratuito
  const LIMITE_TOTAL = 1024 * 1024 * 1024;        // 1 GB de armazenamento no plano gratuito
  const mb = (b) => (Number(b || 0) / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' MB';
  const fmtNota = (n) => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
  const K = () => window.KTA;
  const ICON_X = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  let cursos = [], cursoAberto = null;

  window.KTA_iniciar = () => { carregarCursos(); contarPendentes(); };
  const LIMITE_PDF = 10 * 1024 * 1024;
  window.KTA_aba = (t) => { if (t === 'cursos') carregarCursos(); if (t === 'alunos') carregarAlunos(); if (t === 'correcoes') carregarCorrecoes(); if (t === 'duvidas') carregarDuvidas(); };

  async function contarPendentes() {
    const { count } = await K().db.from('entregas').select('id', { count: 'exact', head: true }).eq('status', 'enviada');
    const b = document.getElementById('badge-corr'); if (b) { b.hidden = !count; b.textContent = count || ''; }
    const { count: nd } = await K().db.from('duvidas').select('id', { count: 'exact', head: true }).is('resposta', null);
    const bd = document.getElementById('badge-duv'); if (bd) { bd.hidden = !nd; bd.textContent = nd || ''; }
  }

  // =================== CURSOS ===================
  async function carregarCursos() {
    const { db, esc } = K(), box = document.getElementById('t-cursos');
    if (cursoAberto) return abrirConteudo(cursoAberto);
    const [{ data, error }, { data: aulas }, { data: mats }, uso] = await Promise.all([
      db.from('cursos').select('*').order('criado_em'),
      db.from('aulas').select('id,curso_id'),
      db.from('matriculas').select('id,curso_id').eq('ativo', true),
      db.rpc('uso_armazenamento')
    ]);
    if (error) return K().toast(K().traduz(error.message), true);
    cursos = data || [];
    const u = (uso && uso.data) || { total: 0, videos: 0, fotos: 0 }, pct = Math.min(100, Math.round(100 * u.total / LIMITE_TOTAL));
    box.innerHTML = '<div class="head"><div><h1>Cursos</h1><p class="muted">Monte as aulas em vídeo, a atividade final e a nota mínima para o certificado.</p></div><button class="btn primary" id="novo-curso">Novo curso</button></div>' +
      '<div class="panel" style="gap:10px;margin-bottom:16px"><div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><strong>Espaço usado no plano gratuito</strong><span class="muted" style="font-variant-numeric:tabular-nums">' + mb(u.total) + ' de 1.024 MB (vídeos ' + mb(u.videos) + ', fotos ' + mb(u.fotos) + ')</span></div>' +
      '<div style="height:8px;border-radius:4px;background:#222;overflow:hidden"><span style="display:block;height:100%;width:' + pct + '%;background:' + (pct > 85 ? '#FF6B7A' : 'linear-gradient(90deg,#FFC21A,#E8263A,#8A2BE2,#1FC8E6)') + '"></span></div>' +
      '<small class="muted">Cada vídeo pode ter até 50 MB. Dica: aulas de 5 a 8 minutos em 720p.</small></div>' +
      '<div class="list">' + (cursos.length ? cursos.map((c) => {
        const na = (aulas || []).filter((a) => a.curso_id === c.id).length, nm = (mats || []).filter((m) => m.curso_id === c.id).length;
        return '<div class="item' + (c.ativo ? '' : ' off') + '"><div class="thumb" style="font-family:\'Big Shoulders Display\';font-weight:900;font-size:22px;color:#1FC8E6">' + esc((c.titulo || '?').slice(0, 2).toUpperCase()) + '</div>' +
          '<div><h3>' + esc(c.titulo) + '<span class="badge ' + (c.ativo ? 'on">Ativo' : 'off">Oculto') + '</span></h3><div class="meta">' + na + (na === 1 ? ' aula' : ' aulas') + '. ' + nm + (nm === 1 ? ' aluno' : ' alunos') + '. ' + (c.carga_horaria || 0) + ' h. Nota mínima ' + fmtNota(c.nota_minima) + '</div></div>' +
          '<div class="acts"><button class="btn sm primary" data-conteudo="' + c.id + '">Aulas e atividade</button><button class="btn sm" data-edit-c="' + c.id + '">Editar</button><button class="btn sm danger" data-del-c="' + c.id + '">Excluir</button></div></div>';
      }).join('') : '<div class="empty">Nenhum curso ainda. Clique em <strong>Novo curso</strong> para começar.</div>') + '</div>';
    box.querySelector('#novo-curso').onclick = () => formCurso(null);
    box.querySelectorAll('[data-conteudo]').forEach((b) => { b.onclick = () => abrirConteudo(b.dataset.conteudo); });
    box.querySelectorAll('[data-edit-c]').forEach((b) => { b.onclick = () => formCurso(cursos.find((c) => c.id === b.dataset.editC)); });
    box.querySelectorAll('[data-del-c]').forEach((b) => { b.onclick = () => excluirCurso(cursos.find((c) => c.id === b.dataset.delC)); });
  }

  function formCurso(c) {
    const { esc, db, toast } = K();
    K().abrirForm(c ? 'Editar curso' : 'Novo curso',
      '<label>Nome do curso<input name="titulo" required maxlength="120" value="' + esc(c ? c.titulo : '') + '" placeholder="Ex.: Kinesio taping no esporte"></label>' +
      '<label>Descrição<textarea name="descricao" maxlength="1000" placeholder="O que o aluno vai aprender">' + esc(c ? c.descricao : '') + '</textarea></label>' +
      '<div class="two"><label>Carga horária (horas)<input name="carga" type="number" min="0" step="1" value="' + (c ? c.carga_horaria : 8) + '"><small>Aparece no certificado.</small></label>' +
      '<label>Nota mínima para o certificado<input name="nota" inputmode="decimal" value="' + (c ? String(c.nota_minima).replace('.', ',') : '7') + '"><small>De 0 a 10.</small></label></div>' +
      '<label class="check"><input type="checkbox" name="ativo"' + (!c || c.ativo ? ' checked' : '') + '> Curso ativo</label>',
      async (f) => {
        const titulo = f.titulo.value.trim(), nota = Number(String(f.nota.value).replace(',', '.'));
        if (!titulo) throw new Error('Dê um nome ao curso.');
        if (!(nota >= 0 && nota <= 10)) throw new Error('A nota mínima precisa ser de 0 a 10.');
        const row = { titulo, descricao: f.descricao.value.trim() || null, carga_horaria: parseInt(f.carga.value, 10) || 0, nota_minima: nota, ativo: f.ativo.checked };
        const { error } = c ? await db.from('cursos').update(row).eq('id', c.id) : await db.from('cursos').insert(row);
        if (error) throw error;
        toast(c ? 'Curso atualizado.' : 'Curso criado. Agora adicione as aulas.'); carregarCursos();
      });
  }

  async function excluirCurso(c) {
    const { db, toast, traduz } = K();
    if (!confirm('Excluir o curso "' + c.titulo + '"? Isso apaga aulas, vídeos, matrículas, entregas e certificados dele. Não dá para desfazer.')) return;
    const { data: as } = await db.from('aulas').select('video_path,material_path').eq('curso_id', c.id);
    const paths = (as || []).map((a) => a.video_path).filter(Boolean), pdfs = (as || []).map((a) => a.material_path).filter(Boolean);
    const { error } = await db.from('cursos').delete().eq('id', c.id);
    if (error) return toast(traduz(error.message), true);
    if (paths.length) await db.storage.from('aulas').remove(paths);
    if (pdfs.length) await db.storage.from('materiais').remove(pdfs);
    toast('Curso excluído.'); carregarCursos();
  }

  // ---------- Conteúdo do curso ----------
  async function abrirConteudo(id) {
    const { db, esc, toast, traduz } = K(), box = document.getElementById('t-cursos');
    cursoAberto = id;
    const [{ data: c }, { data: mods }, { data: aulas }, { data: qs }, { data: gab }, { data: avs }] = await Promise.all([
      db.from('cursos').select('*').eq('id', id).maybeSingle(),
      db.from('modulos').select('*').eq('curso_id', id).order('ordem').order('criado_em'),
      db.from('aulas').select('*').eq('curso_id', id).order('ordem').order('criado_em'),
      db.from('questoes').select('*').eq('curso_id', id).order('ordem').order('criado_em'),
      db.from('gabarito').select('*'),
      db.from('avisos').select('*').eq('curso_id', id).order('criado_em', { ascending: false })
    ]);
    if (!c) { cursoAberto = null; return carregarCursos(); }
    const totalPts = (qs || []).reduce((a, q) => a + Number(q.pontos), 0);
    box.innerHTML = '<button class="link" id="voltar-cursos">Voltar para cursos</button>' +
      '<div class="head" style="margin-top:4px"><div><h1>' + esc(c.titulo) + '</h1><p class="muted">Aulas organizadas em módulos. O aluno assiste na ordem e, ao terminar, libera a atividade final.</p></div><button class="btn primary" id="novo-mod">Novo módulo</button></div>' +
      '<div class="list">' + ((mods || []).length ? mods.map((m) => {
        const as = (aulas || []).filter((a) => a.modulo_id === m.id);
        return '<div class="panel" style="gap:10px"><div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><h2 style="font-size:26px;margin:0">' + esc(m.titulo) + '</h2>' +
          '<div class="acts" style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm primary" data-nova-aula="' + m.id + '">Nova aula</button><button class="btn sm" data-edit-m="' + m.id + '">Renomear</button><button class="btn sm danger" data-del-m="' + m.id + '">Excluir módulo</button></div></div>' +
          (as.length ? as.map((a) => '<div class="item"><div class="thumb">' + (a.video_path ? '<span title="Vídeo enviado">' + videoIcon('#1FC8E6') + '</span>' : a.youtube_url ? '<span title="YouTube">' + videoIcon('#FF6B7A') + '</span>' : '<span title="Sem vídeo">' + videoIcon('#555') + '</span>') + '</div>' +
            '<div><h3>' + esc(a.titulo) + '</h3><div class="meta">' + (a.video_path ? 'Vídeo enviado, ' + mb(a.video_tamanho) : a.youtube_url ? 'YouTube não listado' : 'Sem vídeo') + (a.duracao_min ? '. ' + a.duracao_min + ' min' : '') + (a.material_path ? '. PDF anexado' : '') + '</div></div>' +
            '<div class="acts"><button class="btn sm" data-edit-a="' + a.id + '">Editar</button><button class="btn sm danger" data-del-a="' + a.id + '">Excluir</button></div></div>').join('')
            : '<p class="muted" style="margin:0">Nenhuma aula neste módulo.</p>') + '</div>';
      }).join('') : '<div class="empty">Comece criando um módulo, por exemplo "Fundamentos".</div>') + '</div>' +
      '<div class="head" style="margin-top:36px"><div><h1 style="font-size:40px">Atividade final</h1><p class="muted">' + (qs || []).length + ((qs || []).length === 1 ? ' questão' : ' questões') + ', ' + fmtNota(totalPts) + ' pontos no total. A nota do aluno vai de 0 a 10, proporcional aos pontos. Nota mínima: ' + fmtNota(c.nota_minima) + '.</p></div><button class="btn primary" id="nova-q">Nova questão</button></div>' +
      '<div class="list">' + ((qs || []).length ? qs.map((q, i) => {
        const g = (gab || []).find((x) => x.questao_id === q.id);
        return '<div class="item"><div class="date">' + (i + 1) + '</div><div><h3>' + esc(q.enunciado) + '</h3><div class="meta">' + (q.tipo === 'multipla' ? 'Múltipla escolha. Certa: ' + esc((q.opcoes || [])[g ? g.correta : -1] || 'não definida') : 'Resposta escrita, corrigida por você') + '. ' + fmtNota(q.pontos) + ' pts</div></div>' +
          '<div class="acts"><button class="btn sm" data-edit-q="' + q.id + '">Editar</button><button class="btn sm danger" data-del-q="' + q.id + '">Excluir</button></div></div>';
      }).join('') : '<div class="empty">Sem atividade. Sem questões, o curso não emite certificado.</div>') + '</div>' +
      '<div class="head" style="margin-top:36px"><div><h1 style="font-size:40px">Mural de avisos</h1><p class="muted">Recados para os alunos deste curso. O mais recente aparece em destaque na página do curso.</p></div><button class="btn primary" id="novo-aviso">Novo aviso</button></div>' +
      '<div class="list">' + ((avs || []).length ? avs.map((v) => '<div class="item"><div class="date">' + new Date(v.criado_em).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + '</div><div><h3>' + esc(v.titulo) + '</h3><div class="meta" style="white-space:pre-line">' + esc(v.texto || '') + '</div></div>' +
        '<div class="acts"><button class="btn sm danger" data-del-v="' + v.id + '">Excluir</button></div></div>').join('') : '<div class="empty">Nenhum aviso publicado.</div>') + '</div>';

    box.querySelector('#voltar-cursos').onclick = () => { cursoAberto = null; carregarCursos(); };
    box.querySelector('#novo-mod').onclick = () => formModulo(c, null, (mods || []).length);
    box.querySelector('#nova-q').onclick = () => formQuestao(c, null, null, (qs || []).length);
    box.querySelectorAll('[data-edit-m]').forEach((b) => { b.onclick = () => formModulo(c, mods.find((m) => m.id === b.dataset.editM)); });
    box.querySelectorAll('[data-del-m]').forEach((b) => { b.onclick = async () => {
      const m = mods.find((x) => x.id === b.dataset.delM), as = (aulas || []).filter((a) => a.modulo_id === m.id);
      if (!confirm('Excluir o módulo "' + m.titulo + '"' + (as.length ? ' e suas ' + as.length + ' aulas' : '') + '?')) return;
      const { error } = await db.from('modulos').delete().eq('id', m.id); if (error) return toast(traduz(error.message), true);
      const paths = as.map((a) => a.video_path).filter(Boolean); if (paths.length) await db.storage.from('aulas').remove(paths);
      const pdfs = as.map((a) => a.material_path).filter(Boolean); if (pdfs.length) await db.storage.from('materiais').remove(pdfs);
      toast('Módulo excluído.'); abrirConteudo(id);
    }; });
    box.querySelectorAll('[data-nova-aula]').forEach((b) => { b.onclick = () => formAula(c, mods, null, b.dataset.novaAula, (aulas || []).filter((a) => a.modulo_id === b.dataset.novaAula).length); });
    box.querySelectorAll('[data-edit-a]').forEach((b) => { b.onclick = () => formAula(c, mods, aulas.find((a) => a.id === b.dataset.editA)); });
    box.querySelectorAll('[data-del-a]').forEach((b) => { b.onclick = async () => {
      const a = aulas.find((x) => x.id === b.dataset.delA);
      if (!confirm('Excluir a aula "' + a.titulo + '"' + (a.video_path ? ' e o vídeo dela' : '') + '?')) return;
      const { error } = await db.from('aulas').delete().eq('id', a.id); if (error) return toast(traduz(error.message), true);
      if (a.video_path) await db.storage.from('aulas').remove([a.video_path]);
      if (a.material_path) await db.storage.from('materiais').remove([a.material_path]);
      toast('Aula excluída.'); abrirConteudo(id);
    }; });
    box.querySelector('#novo-aviso').onclick = () => K().abrirForm('Novo aviso',
      '<label>Título<input name="titulo" required maxlength="120" placeholder="Ex.: Aula ao vivo na sexta"></label><label>Mensagem<textarea name="texto" maxlength="2000"></textarea></label>',
      async (f) => { const t = f.titulo.value.trim(); if (!t) throw new Error('Dê um título ao aviso.');
        const { error } = await db.from('avisos').insert({ curso_id: id, titulo: t, texto: f.texto.value.trim() || null }); if (error) throw error;
        toast('Aviso publicado para os alunos.'); abrirConteudo(id); });
    box.querySelectorAll('[data-del-v]').forEach((b) => { b.onclick = async () => { if (!confirm('Excluir este aviso?')) return;
      const { error } = await db.from('avisos').delete().eq('id', b.dataset.delV); if (error) return toast(traduz(error.message), true); toast('Aviso excluído.'); abrirConteudo(id); }; });
    box.querySelectorAll('[data-edit-q]').forEach((b) => { b.onclick = () => { const q = qs.find((x) => x.id === b.dataset.editQ); formQuestao(c, q, (gab || []).find((g) => g.questao_id === q.id)); }; });
    box.querySelectorAll('[data-del-q]').forEach((b) => { b.onclick = async () => {
      if (!confirm('Excluir esta questão?')) return;
      const { error } = await db.from('questoes').delete().eq('id', b.dataset.delQ); if (error) return toast(traduz(error.message), true);
      toast('Questão excluída.'); abrirConteudo(id);
    }; });
  }
  const videoIcon = (cor) => '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="' + cor + '" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.5v5l4-2.5z" fill="' + cor + '"/></svg>';

  function formModulo(c, m, n) {
    const { esc, db, toast } = K();
    K().abrirForm(m ? 'Renomear módulo' : 'Novo módulo',
      '<label>Nome do módulo<input name="titulo" required maxlength="120" value="' + esc(m ? m.titulo : '') + '" placeholder="Ex.: Fundamentos"></label>' +
      '<label>Ordem<input name="ordem" type="number" step="1" value="' + (m ? m.ordem : (n || 0) + 1) + '"><small>Menor número aparece primeiro.</small></label>',
      async (f) => {
        const titulo = f.titulo.value.trim(); if (!titulo) throw new Error('Dê um nome ao módulo.');
        const row = { titulo, ordem: parseInt(f.ordem.value, 10) || 0, curso_id: c.id };
        const { error } = m ? await db.from('modulos').update(row).eq('id', m.id) : await db.from('modulos').insert(row);
        if (error) throw error; toast(m ? 'Módulo atualizado.' : 'Módulo criado.'); abrirConteudo(c.id);
      });
  }

  // envio com barra de progresso direto para o armazenamento
  async function enviarVideo(file, path, onProg) {
    const { db } = K(), cfg = window.KT_CONFIG;
    const { data: { session } } = await db.auth.getSession();
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open('POST', cfg.SUPABASE_URL + '/storage/v1/object/aulas/' + path);
      x.setRequestHeader('Authorization', 'Bearer ' + session.access_token);
      x.setRequestHeader('apikey', cfg.SUPABASE_KEY);
      x.setRequestHeader('x-upsert', 'false');
      x.setRequestHeader('Content-Type', file.type || 'video/mp4');
      x.setRequestHeader('cache-control', 'max-age=3600');
      x.upload.onprogress = (e) => { if (e.lengthComputable) onProg(e.loaded / e.total); };
      x.onload = () => (x.status >= 200 && x.status < 300) ? resolve() : reject(new Error(/exceeded|too large|413/i.test(x.responseText + x.status) ? 'O vídeo passa do limite de 50 MB.' : 'Falha ao enviar o vídeo (' + x.status + '). Tente de novo.'));
      x.onerror = () => reject(new Error('A conexão caiu durante o envio. Tente de novo.'));
      x.send(file);
    });
  }

  function formAula(c, mods, a, moduloId, n) {
    const { esc, db, toast } = K();
    const modo = a && a.youtube_url && !a.video_path ? 'youtube' : 'arquivo';
    let arquivo = null, pdf = null, tirarPdf = false;
    K().abrirForm(a ? 'Editar aula' : 'Nova aula',
      '<label>Título da aula<input name="titulo" required maxlength="140" value="' + esc(a ? a.titulo : '') + '" placeholder="Ex.: Corte em Y para joelho"></label>' +
      '<div class="two"><label>Módulo<select name="modulo">' + mods.map((m) => '<option value="' + m.id + '"' + ((a ? a.modulo_id : moduloId) === m.id ? ' selected' : '') + '>' + esc(m.titulo) + '</option>').join('') + '</select></label>' +
      '<label>Ordem no módulo<input name="ordem" type="number" step="1" value="' + (a ? a.ordem : (n || 0) + 1) + '"></label></div>' +
      '<label>Descrição (opcional)<textarea name="descricao" maxlength="2000" placeholder="Resumo, materiais, observações">' + esc(a ? a.descricao : '') + '</textarea></label>' +
      '<label>Duração (minutos)<input name="duracao" type="number" min="0" step="1" value="' + (a && a.duracao_min ? a.duracao_min : '') + '"></label>' +
      '<div><div class="legend">Vídeo</div><div style="display:flex;gap:16px;margin:8px 0;flex-wrap:wrap">' +
      '<label class="check"><input type="radio" name="modo" value="arquivo"' + (modo === 'arquivo' ? ' checked' : '') + '> Enviar arquivo (privado)</label>' +
      '<label class="check"><input type="radio" name="modo" value="youtube"' + (modo === 'youtube' ? ' checked' : '') + '> Link do YouTube</label></div>' +
      '<div id="m-arquivo"><div class="panel" style="padding:16px;gap:10px"><div id="arq-info" class="muted">' + (a && a.video_path ? 'Vídeo atual: ' + mb(a.video_tamanho) + '. Escolha outro só se quiser trocar.' : 'MP4 de até 50 MB. Aulas de 5 a 8 minutos em 720p costumam caber.') + '</div>' +
      '<label class="btn sm" style="position:relative;flex-direction:row;align-self:flex-start">Escolher vídeo<input type="file" name="video" accept="video/mp4,video/webm,video/quicktime" style="position:absolute;opacity:0;width:1px;height:1px"></label>' +
      '<div id="prog" hidden style="height:8px;border-radius:4px;background:#222;overflow:hidden"><span style="display:block;height:100%;width:0;background:#1FC8E6;transition:width .2s"></span></div></div></div>' +
      '<div id="m-youtube" style="margin-top:0"><label>Link do vídeo<input name="youtube" type="url" value="' + esc(a ? a.youtube_url : '') + '" placeholder="https://youtu.be/…"><small>Publique como "Não listado" no YouTube. Quem tiver o link consegue assistir fora do site.</small></label></div></div>' +
      '<div><div class="legend">Material em PDF (opcional)</div><div class="panel" style="padding:16px;gap:10px;margin-top:6px"><div id="pdf-info" class="muted">' + (a && a.material_path ? 'Anexado: ' + esc(a.material_nome || 'material.pdf') : 'Apostila ou resumo para o aluno baixar. Até 10 MB.') + '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><label class="btn sm" style="position:relative;flex-direction:row">Escolher PDF<input type="file" name="pdf" accept="application/pdf" style="position:absolute;opacity:0;width:1px;height:1px"></label>' +
      '<button type="button" class="btn sm" id="pdf-rm"' + (a && a.material_path ? '' : ' hidden') + '>Remover PDF</button></div></div></div>',
      async (f) => {
        const titulo = f.titulo.value.trim(); if (!titulo) throw new Error('Dê um título à aula.');
        const usarYt = f.modo.value === 'youtube';
        const yt = f.youtube.value.trim();
        if (usarYt && !/^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//.test(yt)) throw new Error('Cole um link do YouTube válido.');
        if (!usarYt && !arquivo && !(a && a.video_path)) throw new Error('Escolha o arquivo do vídeo ou use um link do YouTube.');
        let video_path = a ? a.video_path : null, video_tamanho = a ? a.video_tamanho : null;
        const antigo = video_path;
        if (!usarYt && arquivo) {
          const ext = (arquivo.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
          const path = c.id + '/' + uid() + '.' + ext;
          const pr = document.getElementById('prog'); pr.hidden = false;
          const btn = document.getElementById('sheet-save');
          await enviarVideo(arquivo, path, (p) => { pr.firstChild.style.width = Math.round(p * 100) + '%'; btn.textContent = 'Enviando ' + Math.round(p * 100) + '%'; });
          video_path = path; video_tamanho = arquivo.size;
        }
        if (usarYt) { video_path = null; video_tamanho = null; }
        let material_path = a ? a.material_path : null, material_nome = a ? a.material_nome : null;
        const pdfAntigo = material_path;
        if (tirarPdf) { material_path = null; material_nome = null; }
        if (pdf) {
          const pp = c.id + '/' + uid() + '.pdf';
          const { error: pe } = await db.storage.from('materiais').upload(pp, pdf, { contentType: 'application/pdf' });
          if (pe) throw new Error('Não foi possível enviar o PDF: ' + pe.message);
          material_path = pp; material_nome = pdf.name.replace(/[^\w.\- ()À-ú]/g, '_').slice(0, 120);
        }
        const row = { material_path, material_nome, titulo, curso_id: c.id, modulo_id: f.modulo.value, ordem: parseInt(f.ordem.value, 10) || 0, descricao: f.descricao.value.trim() || null,
          duracao_min: parseInt(f.duracao.value, 10) || null, youtube_url: usarYt ? yt : null, video_path, video_tamanho };
        const { error } = a ? await db.from('aulas').update(row).eq('id', a.id) : await db.from('aulas').insert(row);
        if (error) { if (video_path && video_path !== antigo) await db.storage.from('aulas').remove([video_path]); throw error; }
        if (antigo && antigo !== video_path) await db.storage.from('aulas').remove([antigo]);
        if (pdfAntigo && pdfAntigo !== material_path) await db.storage.from('materiais').remove([pdfAntigo]);
        toast(a ? 'Aula atualizada.' : 'Aula publicada para os alunos.'); abrirConteudo(c.id);
      },
      (f) => {
        const sync = () => { const y = f.modo.value === 'youtube'; document.getElementById('m-youtube').hidden = !y; document.getElementById('m-arquivo').hidden = y; };
        f.querySelectorAll('[name=modo]').forEach((r) => { r.onchange = sync; }); sync();
        f.video.onchange = () => {
          const file = f.video.files[0]; if (!file) return;
          if (file.size > LIMITE_VIDEO) { f.video.value = ''; arquivo = null; K().setErr(f, 'Este vídeo tem ' + mb(file.size) + '. O limite é 50 MB: exporte em 720p com bitrate menor ou divida a aula em duas.'); return; }
          K().setErr(f); arquivo = file; document.getElementById('arq-info').textContent = 'Selecionado: ' + file.name + ' (' + mb(file.size) + ')';
        };
        f.pdf.onchange = () => {
          const file = f.pdf.files[0]; if (!file) return;
          if (file.type !== 'application/pdf') { f.pdf.value = ''; return K().setErr(f, 'Escolha um arquivo PDF.'); }
          if (file.size > LIMITE_PDF) { f.pdf.value = ''; return K().setErr(f, 'Este PDF tem ' + mb(file.size) + '. O limite é 10 MB.'); }
          K().setErr(f); pdf = file; tirarPdf = false; document.getElementById('pdf-info').textContent = 'Selecionado: ' + file.name + ' (' + mb(file.size) + ')'; document.getElementById('pdf-rm').hidden = false;
        };
        document.getElementById('pdf-rm').onclick = () => { pdf = null; tirarPdf = true; f.pdf.value = ''; document.getElementById('pdf-info').textContent = 'Sem PDF.'; document.getElementById('pdf-rm').hidden = true; };
      });
  }

  function formQuestao(c, q, g, n) {
    const { esc, db, toast } = K();
    const opcoes = q && q.opcoes && q.opcoes.length ? q.opcoes : ['', '', '', ''];
    const linha = (o, i, certa) => '<div class="cor" style="grid-template-columns:44px minmax(0,1fr) 44px"><label class="check" title="Resposta certa" style="justify-content:center"><input type="radio" name="certa" value="' + i + '"' + (certa ? ' checked' : '') + ' aria-label="Marcar como certa"></label><input name="opc" value="' + esc(o) + '" placeholder="Alternativa"><button type="button" class="btn icon" data-rm-opc aria-label="Remover alternativa">' + ICON_X + '</button></div>';
    K().abrirForm(q ? 'Editar questão' : 'Nova questão',
      '<label>Tipo<select name="tipo"><option value="multipla"' + (!q || q.tipo === 'multipla' ? ' selected' : '') + '>Múltipla escolha (corrigida sozinha)</option><option value="aberta"' + (q && q.tipo === 'aberta' ? ' selected' : '') + '>Resposta escrita (você corrige)</option></select></label>' +
      '<label>Pergunta<textarea name="enunciado" required maxlength="1500">' + esc(q ? q.enunciado : '') + '</textarea></label>' +
      '<div class="two"><label>Pontos<input name="pontos" inputmode="decimal" value="' + (q ? String(q.pontos).replace('.', ',') : '1') + '"></label><label>Ordem<input name="ordem" type="number" step="1" value="' + (q ? q.ordem : (n || 0) + 1) + '"></label></div>' +
      '<div id="bloco-opc"><div class="legend">Alternativas: marque a certa</div><div class="cores" id="opcs" style="margin-top:6px">' + opcoes.map((o, i) => linha(o, i, g ? g.correta === i : false)).join('') + '</div>' +
      '<button type="button" class="btn sm" id="add-opc" style="margin-top:8px">Adicionar alternativa</button></div>',
      async (f) => {
        const enunciado = f.enunciado.value.trim(), pontos = Number(String(f.pontos.value).replace(',', '.')), tipo = f.tipo.value;
        if (!enunciado) throw new Error('Escreva a pergunta.');
        if (!(pontos > 0)) throw new Error('Os pontos precisam ser maiores que zero.');
        let ops = [], certa = null;
        if (tipo === 'multipla') {
          const inputs = Array.from(f.querySelectorAll('[name=opc]')), radios = Array.from(f.querySelectorAll('[name=certa]'));
          const marcada = radios.findIndex((r) => r.checked);
          inputs.forEach((inp, i) => { const v = inp.value.trim(); if (v) { if (i === marcada) certa = ops.length; ops.push(v); } });
          if (ops.length < 2) throw new Error('Coloque pelo menos duas alternativas.');
          if (certa === null) throw new Error('Marque qual alternativa é a certa.');
        }
        const row = { curso_id: c.id, tipo, enunciado, pontos, ordem: parseInt(f.ordem.value, 10) || 0, opcoes: ops };
        let id = q && q.id;
        if (q) { const { error } = await db.from('questoes').update(row).eq('id', q.id); if (error) throw error; }
        else { const { data, error } = await db.from('questoes').insert(row).select('id').single(); if (error) throw error; id = data.id; }
        if (tipo === 'multipla') { const { error } = await db.from('gabarito').upsert({ questao_id: id, correta: certa }); if (error) throw error; }
        else await db.from('gabarito').delete().eq('questao_id', id);
        toast(q ? 'Questão atualizada.' : 'Questão adicionada.'); abrirConteudo(c.id);
      },
      (f) => {
        const sync = () => { document.getElementById('bloco-opc').hidden = f.tipo.value !== 'multipla'; };
        f.tipo.onchange = sync; sync();
        const reindex = () => f.querySelectorAll('[name=certa]').forEach((r, i) => { r.value = i; });
        document.getElementById('add-opc').onclick = () => { const box = document.getElementById('opcs'); if (box.children.length >= 6) return; box.insertAdjacentHTML('beforeend', linha('', box.children.length, false)); };
        document.getElementById('opcs').onclick = (e) => { const b = e.target.closest('[data-rm-opc]'); if (b && document.getElementById('opcs').children.length > 2) { b.closest('.cor').remove(); reindex(); } };
      });
  }

  // =================== ALUNOS ===================
  async function carregarAlunos() {
    const { db, esc, toast, traduz } = K(), box = document.getElementById('t-alunos');
    const [{ data: mats, error }, { data: cs }, { data: aulas }, { data: prog }, { data: ents }] = await Promise.all([
      db.from('matriculas').select('*').order('criado_em', { ascending: false }),
      db.from('cursos').select('id,titulo').order('criado_em'),
      db.from('aulas').select('id,curso_id'),
      db.from('progresso').select('aluno_id,curso_id'),
      db.from('entregas').select('id,curso_id,aluno_id,status,nota,aprovado')
    ]);
    if (error) return toast(traduz(error.message), true);
    cursos = cs || [];
    box.innerHTML = '<div class="head"><div><h1>Alunos</h1><p class="muted">Matricule quem comprou o curso. O aluno recebe uma senha provisória e entra em <strong>' + esc(location.host) + '/aluno</strong>.</p></div><button class="btn primary" id="matricular"' + (cursos.length ? '' : ' disabled') + '>Matricular aluno</button></div>' +
      '<div class="list">' + ((mats || []).length ? mats.map((m) => {
        const c = cursos.find((x) => x.id === m.curso_id), tot = (aulas || []).filter((a) => a.curso_id === m.curso_id).length;
        const feitas = (prog || []).filter((p) => p.curso_id === m.curso_id && p.aluno_id === m.aluno_id).length, pct = tot ? Math.round(100 * feitas / tot) : 0;
        const e = (ents || []).find((x) => x.curso_id === m.curso_id && x.aluno_id === m.aluno_id);
        const st = !e ? (pct === 100 ? 'Aulas concluídas, falta a atividade' : pct + '% das aulas') : e.status === 'enviada' ? 'Atividade aguardando correção' : (e.aprovado ? 'Aprovado, nota ' + fmtNota(e.nota) : 'Reprovado, nota ' + fmtNota(e.nota));
        return '<div class="item' + (m.ativo ? '' : ' off') + '"><div class="thumb" style="font-weight:600;color:#1FC8E6">' + pct + '%</div>' +
          '<div><h3>' + esc(m.aluno_nome) + (m.ativo ? '' : '<span class="badge off">Sem acesso</span>') + '</h3><div class="meta">' + esc(m.aluno_email) + '. ' + esc(c ? c.titulo : 'Curso removido') + '. ' + esc(st) + '</div></div>' +
          '<div class="acts"><button class="btn sm" data-senha="' + m.aluno_id + '" data-nome="' + esc(m.aluno_nome) + '" data-email="' + esc(m.aluno_email) + '">Nova senha</button>' +
          (e ? '<button class="btn sm" data-retry="' + e.id + '">Nova tentativa</button>' : '') +
          '<button class="btn sm' + (m.ativo ? ' danger' : '') + '" data-acesso="' + m.id + '" data-ativo="' + m.ativo + '">' + (m.ativo ? 'Tirar acesso' : 'Devolver acesso') + '</button></div></div>';
      }).join('') : '<div class="empty">' + (cursos.length ? 'Nenhum aluno matriculado ainda.' : 'Crie um curso na aba <strong>Cursos</strong> antes de matricular alunos.') + '</div>') + '</div>';
    const bm = box.querySelector('#matricular'); if (bm) bm.onclick = formMatricula;
    box.querySelectorAll('[data-senha]').forEach((b) => { b.onclick = () => novaSenha(b.dataset.senha, b.dataset.nome, b.dataset.email); });
    box.querySelectorAll('[data-acesso]').forEach((b) => { b.onclick = async () => {
      const ativo = b.dataset.ativo === 'true';
      if (ativo && !confirm('Tirar o acesso deste aluno ao curso? O progresso fica guardado.')) return;
      const { error } = await db.from('matriculas').update({ ativo: !ativo }).eq('id', b.dataset.acesso);
      if (error) return toast(traduz(error.message), true); toast(ativo ? 'Acesso removido.' : 'Acesso devolvido.'); carregarAlunos();
    }; });
    box.querySelectorAll('[data-retry]').forEach((b) => { b.onclick = async () => {
      if (!confirm('Liberar uma nova tentativa? A entrega atual e o certificado deste curso (se houver) serão apagados.')) return;
      const { data: e } = await db.from('entregas').select('curso_id,aluno_id').eq('id', b.dataset.retry).maybeSingle();
      const { error } = await db.from('entregas').delete().eq('id', b.dataset.retry);
      if (error) return toast(traduz(error.message), true);
      if (e) await db.from('certificados').delete().eq('curso_id', e.curso_id).eq('aluno_id', e.aluno_id);
      toast('Nova tentativa liberada.'); carregarAlunos(); contarPendentes();
    }; });
  }

  async function chamarFuncao(body) {
    const { data, error } = await K().db.functions.invoke('alunos', { body });
    if (error) { let msg = error.message; try { const j = await error.context.json(); if (j && j.erro) msg = j.erro; } catch (e) {} throw new Error(msg); }
    if (data && data.erro) throw new Error(data.erro);
    return data;
  }

  function mostrarCredenciais(nome, email, senha, cursoTitulo, existente) {
    const { esc } = K();
    const link = location.origin + '/aluno/';
    const msg = 'Olá, ' + nome.split(' ')[0] + '! Seu acesso ao curso ' + cursoTitulo + ' da Kinesio Therapy está liberado.\n\nEntre em: ' + link + '\nE-mail: ' + email + (senha ? '\nSenha provisória: ' + senha + '\n\nNo primeiro acesso você cria uma senha sua.' : '\n\nUse a mesma senha que você já tem.');
    K().abrirForm(existente ? 'Curso liberado' : 'Aluno cadastrado',
      '<p class="muted" style="margin:0">' + (existente ? esc(nome) + ' já tinha conta. O curso foi adicionado a ela e a senha continua a mesma.' : 'Envie estes dados para ' + esc(nome) + '. Por segurança, a senha provisória não fica salva: copie agora.') + '</p>' +
      '<label>Mensagem para o aluno<textarea name="msg" readonly style="min-height:200px">' + esc(msg) + '</textarea></label>' +
      '<label>WhatsApp do aluno (opcional)<input name="tel" inputmode="tel" placeholder="(85) 99999-9999"></label>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn sm" id="copiar-msg">Copiar mensagem</button><button type="button" class="btn sm primary" id="wa-msg">Enviar pelo WhatsApp</button></div>',
      async () => {},
      (f) => {
        document.getElementById('sheet-save').textContent = 'Concluir';
        document.getElementById('copiar-msg').onclick = async () => { try { await navigator.clipboard.writeText(msg); K().toast('Mensagem copiada.'); } catch (e) { f.msg.select(); } };
        document.getElementById('wa-msg').onclick = () => { let t = f.tel.value.replace(/\D/g, ''); if (t && t.length <= 11) t = '55' + t; window.open('https://wa.me/' + t + '?text=' + encodeURIComponent(msg), '_blank', 'noopener'); };
      });
  }

  function formMatricula() {
    const { esc } = K();
    K().abrirForm('Matricular aluno',
      '<label>Nome completo<input name="nome" required maxlength="120" placeholder="Como vai sair no certificado"></label>' +
      '<label>E-mail<input name="email" type="email" required placeholder="email@exemplo.com"></label>' +
      '<label>Curso<select name="curso">' + cursos.map((c) => '<option value="' + c.id + '">' + esc(c.titulo) + '</option>').join('') + '</select></label>' +
      '<small class="muted">Se o e-mail já tiver conta, o curso é adicionado a ela.</small>',
      async (f) => {
        const nome = f.nome.value.trim(), email = f.email.value.trim();
        if (!nome) throw new Error('Informe o nome do aluno.');
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('E-mail inválido.');
        const r = await chamarFuncao({ acao: 'matricular', nome, email, curso_id: f.curso.value });
        carregarAlunos();
        setTimeout(() => mostrarCredenciais(nome, email.toLowerCase(), r.senha, r.curso, r.conta_existente), 450);
      });
  }

  async function novaSenha(alunoId, nome, email) {
    if (!confirm('Gerar uma nova senha provisória para ' + nome + '? A senha atual deixa de funcionar.')) return;
    try {
      const r = await chamarFuncao({ acao: 'nova_senha', aluno_id: alunoId });
      const { data: m } = await K().db.from('matriculas').select('cursos(titulo)').eq('aluno_id', alunoId).limit(1).maybeSingle();
      mostrarCredenciais(nome, email, r.senha, (m && m.cursos && m.cursos.titulo) || 'de bandagem', false);
    } catch (e) { K().toast(K().traduz(e.message), true); }
  }

  // =================== DÚVIDAS ===================
  async function carregarDuvidas() {
    const { db, esc, toast, traduz } = K(), box = document.getElementById('t-duvidas');
    const [{ data: ds, error }, { data: as }, { data: cs }] = await Promise.all([
      db.from('duvidas').select('*').order('criado_em', { ascending: false }).limit(200),
      db.from('aulas').select('id,titulo'),
      db.from('cursos').select('id,titulo')
    ]);
    if (error) return toast(traduz(error.message), true);
    const aula = (d) => ((as || []).find((a) => a.id === d.aula_id) || {}).titulo || 'Aula';
    const curso = (d) => ((cs || []).find((c) => c.id === d.curso_id) || {}).titulo || 'Curso';
    const pend = (ds || []).filter((d) => !d.resposta), feitas = (ds || []).filter((d) => d.resposta);
    const row = (d) => '<div class="item"><div class="thumb" style="color:' + (d.resposta ? '#5FE0B0' : '#FFC21A') + '"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg></div>' +
      '<div><h3>' + esc(d.aluno_nome || 'Aluno') + (d.resposta ? '<span class="badge on">Respondida</span>' : '<span class="badge on" style="background:rgba(255,194,26,.15);color:#FFC21A">Responder</span>') + '</h3>' +
      '<div class="meta">' + esc(curso(d)) + '. ' + esc(aula(d)) + '. ' + new Date(d.criado_em).toLocaleDateString('pt-BR') + '</div><div style="margin-top:6px;white-space:pre-line">' + esc(d.pergunta) + '</div></div>' +
      '<div class="acts"><button class="btn sm' + (d.resposta ? '' : ' primary') + '" data-resp="' + d.id + '">' + (d.resposta ? 'Editar resposta' : 'Responder') + '</button><button class="btn sm danger" data-del-d="' + d.id + '">Excluir</button></div></div>';
    box.innerHTML = '<div class="head"><div><h1>Dúvidas</h1><p class="muted">Perguntas que os alunos fizeram nas aulas. A resposta aparece para o aluno na aba Dúvidas da aula.</p></div></div>' +
      '<div class="list">' + (pend.length ? pend.map(row).join('') : '<div class="empty">Nenhuma dúvida esperando resposta.</div>') + '</div>' +
      (feitas.length ? '<h2 style="font-size:24px;margin:28px 0 8px;color:#A8A8A8">Já respondidas</h2><div class="list">' + feitas.map(row).join('') + '</div>' : '');
    box.querySelectorAll('[data-resp]').forEach((b) => { b.onclick = () => {
      const d = ds.find((x) => x.id === b.dataset.resp);
      K().abrirForm('Responder ' + (d.aluno_nome || 'aluno'),
        '<p class="muted" style="margin:0">' + esc(curso(d)) + '. ' + esc(aula(d)) + '</p><div class="panel" style="padding:16px;white-space:pre-line">' + esc(d.pergunta) + '</div>' +
        '<label>Sua resposta<textarea name="r" maxlength="4000" style="min-height:180px">' + esc(d.resposta || '') + '</textarea></label>',
        async (f) => { const r = f.r.value.trim(); if (!r) throw new Error('Escreva a resposta.');
          const { error: e } = await db.from('duvidas').update({ resposta: r }).eq('id', d.id); if (e) throw e;
          toast('Resposta enviada ao aluno.'); carregarDuvidas(); contarPendentes(); });
    }; });
    box.querySelectorAll('[data-del-d]').forEach((b) => { b.onclick = async () => { if (!confirm('Excluir esta dúvida?')) return;
      const { error: e } = await db.from('duvidas').delete().eq('id', b.dataset.delD); if (e) return toast(traduz(e.message), true); toast('Dúvida excluída.'); carregarDuvidas(); contarPendentes(); }; });
    contarPendentes();
  }

  // =================== CORREÇÕES ===================
  async function carregarCorrecoes() {
    const { db, esc, toast, traduz } = K(), box = document.getElementById('t-correcoes');
    const [{ data: ents, error }, { data: mats }, { data: cs }, { data: certs }] = await Promise.all([
      db.from('entregas').select('*').order('enviada_em', { ascending: false }),
      db.from('matriculas').select('curso_id,aluno_id,aluno_nome'),
      db.from('cursos').select('id,titulo'),
      db.from('certificados').select('curso_id,aluno_id,codigo')
    ]);
    if (error) return toast(traduz(error.message), true);
    const nome = (e) => ((mats || []).find((m) => m.curso_id === e.curso_id && m.aluno_id === e.aluno_id) || {}).aluno_nome || 'Aluno';
    const curso = (e) => ((cs || []).find((c) => c.id === e.curso_id) || {}).titulo || 'Curso';
    const pend = (ents || []).filter((e) => e.status === 'enviada'), feitas = (ents || []).filter((e) => e.status === 'corrigida');
    const row = (e) => {
      const cert = (certs || []).find((c) => c.curso_id === e.curso_id && c.aluno_id === e.aluno_id);
      return '<div class="item"><div class="date">' + (e.status === 'enviada' ? '…' : fmtNota(e.nota)) + '</div><div><h3>' + esc(nome(e)) +
        (e.status === 'enviada' ? '<span class="badge on" style="background:rgba(255,194,26,.15);color:#FFC21A">Corrigir</span>' : e.aprovado ? '<span class="badge on">Aprovado</span>' : '<span class="badge off">Reprovado</span>') +
        '</h3><div class="meta">' + esc(curso(e)) + '. Enviada em ' + new Date(e.enviada_em).toLocaleDateString('pt-BR') + '</div></div>' +
        '<div class="acts"><button class="btn sm' + (e.status === 'enviada' ? ' primary' : '') + '" data-corrigir="' + e.id + '">' + (e.status === 'enviada' ? 'Corrigir' : 'Rever nota') + '</button>' +
        (cert ? '<a class="btn sm" href="/certificado/?c=' + encodeURIComponent(cert.codigo) + '" target="_blank" rel="noopener">Certificado</a>' : '') + '</div></div>';
    };
    box.innerHTML = '<div class="head"><div><h1>Correções</h1><p class="muted">Dê os pontos das respostas escritas. Se a nota final passar da mínima do curso, o certificado é gerado na hora.</p></div></div>' +
      '<div class="list">' + (pend.length ? pend.map(row).join('') : '<div class="empty">Nenhuma atividade esperando correção.</div>') + '</div>' +
      (feitas.length ? '<h2 style="font-size:24px;margin:28px 0 8px;color:#A8A8A8">Já corrigidas</h2><div class="list">' + feitas.map(row).join('') + '</div>' : '');
    box.querySelectorAll('[data-corrigir]').forEach((b) => { b.onclick = () => formCorrecao((ents || []).find((e) => e.id === b.dataset.corrigir), nome, curso); });
    contarPendentes();
  }

  async function formCorrecao(e, nome, curso) {
    const { db, esc, toast } = K();
    const [{ data: qs }, { data: gab }, { data: c }] = await Promise.all([
      db.from('questoes').select('*').eq('curso_id', e.curso_id).order('ordem').order('criado_em'),
      db.from('gabarito').select('*'),
      db.from('cursos').select('nota_minima').eq('id', e.curso_id).maybeSingle()
    ]);
    const html = (qs || []).map((q, i) => {
      const r = (e.respostas || {})[q.id];
      if (q.tipo === 'multipla') {
        const g = (gab || []).find((x) => x.questao_id === q.id), ok = g && Number(r) === g.correta;
        return '<div class="panel" style="padding:16px;gap:6px"><strong>' + (i + 1) + '. ' + esc(q.enunciado) + '</strong><span class="muted">Resposta: ' + esc((q.opcoes || [])[r] ?? 'sem resposta') + '</span>' +
          '<span style="color:' + (ok ? '#5FE0B0' : '#FF8A96') + ';font-weight:600">' + (ok ? 'Certa' : 'Errada') + ', ' + fmtNota(ok ? q.pontos : 0) + ' de ' + fmtNota(q.pontos) + ' pts (automático)</span></div>';
      }
      const dado = (e.pontos_abertas || {})[q.id];
      return '<div class="panel" style="padding:16px;gap:8px"><strong>' + (i + 1) + '. ' + esc(q.enunciado) + '</strong><div style="white-space:pre-line;background:#0B0B0B;border-radius:10px;padding:12px">' + esc(r || 'Sem resposta') + '</div>' +
        '<label>Pontos (0 a ' + fmtNota(q.pontos) + ')<input name="p_' + q.id + '" inputmode="decimal" data-max="' + q.pontos + '" value="' + (dado != null ? String(dado).replace('.', ',') : '') + '"></label></div>';
    }).join('');
    K().abrirForm('Corrigir: ' + nome(e),
      '<p class="muted" style="margin:0">' + esc(curso(e)) + '. Nota mínima ' + fmtNota(c ? c.nota_minima : 7) + '.</p>' + html +
      '<label>Comentário para o aluno (opcional)<textarea name="comentario" maxlength="2000">' + esc(e.comentario || '') + '</textarea></label>',
      async (f) => {
        const pts = {};
        for (const q of (qs || []).filter((x) => x.tipo === 'aberta')) {
          const v = Number(String(f['p_' + q.id].value).replace(',', '.'));
          if (f['p_' + q.id].value === '' || !(v >= 0 && v <= Number(q.pontos))) throw new Error('Dê os pontos de todas as respostas escritas, de 0 a ' + fmtNota(q.pontos) + '.');
          pts[q.id] = v;
        }
        const { data, error } = await db.rpc('corrigir_atividade', { p_entrega: e.id, p_pontos: pts, p_comentario: f.comentario.value });
        if (error) throw error;
        toast('Nota ' + fmtNota(data.nota) + (data.aprovado ? '. Aprovado, certificado gerado.' : '. Reprovado.'));
        carregarCorrecoes();
      });
  }
})();
