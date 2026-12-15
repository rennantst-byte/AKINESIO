// Ajuste de imagens no painel: o administrador escolhe qualquer foto e ela sai
// no formato do site (4:3, 1200 x 900, leve), com enquadramento por arrastar e zoom.
(() => {
  'use strict';
  const SAIDA_W = 1200, SAIDA_H = 900, MAX_ENTRADA = 30 * 1024 * 1024;

  const css = `
.kti{position:fixed;inset:0;z-index:80;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(0,0,0,.78);backdrop-filter:blur(8px);animation:ktiIn .25s ease-out both}
@keyframes ktiIn{from{opacity:0}}
.kti-box{width:min(760px,100%);max-height:100%;overflow:auto;background:#0E0E0E;border-radius:22px;box-shadow:0 0 0 1px rgba(255,255,255,.1),0 40px 120px rgba(0,0,0,.8);padding:22px;display:flex;flex-direction:column;gap:14px}
.kti-box h2{font-family:'Big Shoulders Display',sans-serif;font-weight:900;font-size:30px;margin:0;line-height:1}
.kti-stage{position:relative;width:100%;aspect-ratio:4/3;border-radius:14px;overflow:hidden;background:#000;cursor:grab;touch-action:none;user-select:none}
.kti-stage:active{cursor:grabbing}
.kti-stage canvas{width:100%;height:100%;display:block}
.kti-grid{position:absolute;inset:0;pointer-events:none;background:linear-gradient(90deg,transparent calc(33.33% - .5px),rgba(255,255,255,.25) 33.33%,transparent calc(33.33% + .5px),transparent calc(66.66% - .5px),rgba(255,255,255,.25) 66.66%,transparent calc(66.66% + .5px)),linear-gradient(0deg,transparent calc(33.33% - .5px),rgba(255,255,255,.25) 33.33%,transparent calc(33.33% + .5px),transparent calc(66.66% - .5px),rgba(255,255,255,.25) 66.66%,transparent calc(66.66% + .5px));opacity:0;transition:opacity .2s}
.kti-stage:active .kti-grid{opacity:1}
.kti-row{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.kti-row input[type=range]{flex:1;min-width:160px;accent-color:#1FC8E6;min-height:0;padding:0;box-shadow:none;background:none}
.kti-info{font-size:13px;color:#A8A8A8;font-variant-numeric:tabular-nums}
.kti-acts{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  const mb = (b) => (b / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' MB';

  async function decodificar(file) {
    if (file.size > MAX_ENTRADA) throw new Error('Esta imagem tem ' + mb(file.size) + '. Use uma de até 30 MB.');
    const heic = /heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
    if (!/^image\//.test(file.type) && !heic) throw new Error('Escolha um arquivo de imagem (JPG, PNG ou WebP).');
    try {
      // createImageBitmap já gira a foto conforme o celular a tirou (EXIF)
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch (e) {
      try {
        const url = URL.createObjectURL(file);
        const img = await new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = url; });
        URL.revokeObjectURL(url); return img;
      } catch (e2) {
        throw new Error(heic ? 'Fotos HEIC do iPhone não abrem neste navegador. No iPhone, vá em Ajustes › Câmera › Formatos e escolha "Mais Compatível", ou envie a foto pelo WhatsApp para você mesmo e use a que baixar.' : 'Não foi possível abrir esta imagem. Tente outra ou salve como JPG.');
      }
    }
  }

  function exportar(src, s) {
    const c = document.createElement('canvas'); c.width = SAIDA_W; c.height = SAIDA_H;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
    g.fillStyle = '#0B0B0B'; g.fillRect(0, 0, SAIDA_W, SAIDA_H);
    desenhar(g, src, s, SAIDA_W, SAIDA_H);
    return new Promise((ok) => c.toBlob((b) => {
      if (b && b.type === 'image/webp') return ok(b);
      c.toBlob((j) => ok(j), 'image/jpeg', 0.86);
    }, 'image/webp', 0.84));
  }

  // s = { zoom, cx, cy }: zoom 1 = cobre o quadro; cx/cy = centro da imagem visível (0..1)
  function desenhar(g, src, s, W, H) {
    const iw = src.width, ih = src.height;
    const base = Math.max(W / iw, H / ih), esc = base * s.zoom;
    const vw = W / esc, vh = H / esc;
    const sx = Math.min(Math.max(s.cx * iw - vw / 2, 0), iw - vw), sy = Math.min(Math.max(s.cy * ih - vh / 2, 0), ih - vh);
    g.drawImage(src, sx, sy, vw, vh, 0, 0, W, H);
  }

  // Abre o editor e devolve um File pronto para enviar (ou null se cancelar)
  window.KTImg = {
    editar(file, titulo) {
      return new Promise(async (resolve, reject) => {
        let src;
        try { src = await decodificar(file); } catch (e) { return reject(e); }
        const s = { zoom: 1, cx: 0.5, cy: 0.5 };
        const box = document.createElement('div'); box.className = 'kti';
        box.innerHTML = '<div class="kti-box" role="dialog" aria-modal="true" aria-labelledby="kti-t">' +
          '<h2 id="kti-t">' + (titulo || 'Ajustar foto') + '</h2>' +
          '<p class="kti-info" style="margin:0">Arraste a foto para enquadrar e use o zoom. Ela vai aparecer assim no site.</p>' +
          '<div class="kti-stage"><canvas></canvas><div class="kti-grid"></div></div>' +
          '<div class="kti-row"><span class="kti-info">Zoom</span><input type="range" min="1" max="3" step="0.01" value="1" aria-label="Zoom"><button type="button" class="btn sm" data-centro>Centralizar</button></div>' +
          '<div class="kti-row" style="justify-content:space-between"><span class="kti-info" data-info></span>' +
          '<div class="kti-acts"><button type="button" class="btn" data-cancel>Cancelar</button><button type="button" class="btn primary" data-ok>Usar foto</button></div></div></div>';
        document.body.appendChild(box);
        const stage = box.querySelector('.kti-stage'), cv = box.querySelector('canvas'), g = cv.getContext('2d'), zoom = box.querySelector('input[type=range]');
        box.querySelector('[data-info]').textContent = 'Original: ' + src.width + ' x ' + src.height + ', ' + mb(file.size) + '. Sai em 1200 x 900.';
        const pintar = () => {
          const r = stage.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
          cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
          g.imageSmoothingQuality = 'high'; desenhar(g, src, s, cv.width, cv.height);
        };
        const limitar = () => {
          const iw = src.width, ih = src.height, base = Math.max(4 / iw, 3 / ih) , vwN = (4 / (base * s.zoom)) / iw, vhN = (3 / (base * s.zoom)) / ih;
          s.cx = Math.min(Math.max(s.cx, vwN / 2), 1 - vwN / 2); s.cy = Math.min(Math.max(s.cy, vhN / 2), 1 - vhN / 2);
        };
        let arrasto = null;
        stage.addEventListener('pointerdown', (e) => { stage.setPointerCapture(e.pointerId); arrasto = { x: e.clientX, y: e.clientY, cx: s.cx, cy: s.cy }; });
        stage.addEventListener('pointermove', (e) => {
          if (!arrasto) return;
          const r = stage.getBoundingClientRect(), base = Math.max(r.width / src.width, r.height / src.height) * s.zoom;
          s.cx = arrasto.cx - (e.clientX - arrasto.x) / base / src.width; s.cy = arrasto.cy - (e.clientY - arrasto.y) / base / src.height;
          limitar(); pintar();
        });
        const soltar = () => { arrasto = null; };
        stage.addEventListener('pointerup', soltar); stage.addEventListener('pointercancel', soltar);
        stage.addEventListener('wheel', (e) => { e.preventDefault(); s.zoom = Math.min(3, Math.max(1, s.zoom * (e.deltaY < 0 ? 1.06 : 1 / 1.06))); zoom.value = s.zoom; limitar(); pintar(); }, { passive: false });
        zoom.addEventListener('input', () => { s.zoom = +zoom.value; limitar(); pintar(); });
        box.querySelector('[data-centro]').onclick = () => { s.zoom = 1; s.cx = s.cy = 0.5; zoom.value = 1; pintar(); };
        const fechar = (v) => { window.removeEventListener('resize', pintar); document.removeEventListener('keydown', esc, true); box.remove(); resolve(v); };
        const esc = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); fechar(null); } };
        document.addEventListener('keydown', esc, true);
        box.querySelector('[data-cancel]').onclick = () => fechar(null);
        box.querySelector('[data-ok]').onclick = async (e) => {
          const b = e.currentTarget; b.disabled = true; b.textContent = 'Preparando…';
          const blob = await exportar(src, s);
          const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
          fechar(new File([blob], (file.name.replace(/\.[^.]+$/, '') || 'foto') + '.' + ext, { type: blob.type }));
        };
        window.addEventListener('resize', pintar);
        requestAnimationFrame(pintar);
        box.querySelector('[data-ok]').focus();
      });
    }
  };
})();
