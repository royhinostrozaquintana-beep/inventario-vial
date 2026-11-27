/* Motor de cálculo, exportación e importación – Inventario Vial Parte IV (formato IVP)
   Replica las fórmulas de las fichas 1.D, 1.E y Niveles de Intervención del Excel modelo. */
(function (G) {
  'use strict';

  /* ---------- catálogos ---------- */
  const DANOS = [
    { c: 1, n: 'Deformación', k: 'DEFORMACION', t: 'area', g: ['Huellas/Hundimientos sensibles al usuario pero < 5 cm', 'Huellas/Hundimientos entre 5 y 10 cm', 'Huellas/Hundimientos ≥ 10 cm'] },
    { c: 2, n: 'Erosión', k: 'EROSION', t: 'area', g: ['Sensible al usuario pero profundidad < 5 cm', 'Profundidad entre 5 y 10 cm', 'Profundidad ≥ 10 cm'] },
    { c: 3, n: 'Baches (huecos)', k: 'BACHES', t: 'num', g: ['Puede repararse por conservación rutinaria', 'Se necesita una capa de material adicional', 'Se necesita una reconstrucción'] },
    { c: 4, n: 'Encalaminado', k: 'ENCALAMINADO', t: 'area', g: ['Sensible al usuario pero profundidad < 5 cm', 'Profundidad entre 5 y 10 cm', 'Profundidad ≥ 10 cm'] },
    { c: 5, n: 'Lodazal', k: 'LODAZAL', t: 'lod', g: ['Transitabilidad baja o intransitable en época de lluvia'] },
    { c: 6, n: 'Cruce de agua', k: 'CRUCE DE AGUA', t: 'lod', g: ['Transitabilidad baja o intransitable en época de lluvia'] }
  ];
  /* filas de resumen (orden de las 14 filas N..R de la 1.D y de la 1.E) */
  const ITEMS = [];
  DANOS.forEach(d => d.g.forEach((_, i) => ITEMS.push({ d, g: i + 1 })));

  const n = v => { const x = typeof v === 'number' ? v : parseFloat(v); return isFinite(x) ? x : 0; };
  const isNum = v => v !== null && v !== '' && v !== undefined && isFinite(typeof v === 'number' ? v : parseFloat(v));

  /* progresiva: "0+358.5", "21+396.00", "0+358..00", 358.5 -> metros */
  function parseProg(v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') return v;
    let s = String(v).trim().replace(/\s/g, '').replace(/,/g, '.').replace(/\.{2,}/g, '.');
    const m = s.match(/^(\d+)\+(\d+(?:\.\d*)?)$/);
    if (m) return parseInt(m[1], 10) * 1000 + parseFloat(m[2]);
    const x = parseFloat(s);
    return isFinite(x) ? x : null;
  }
  function fmtProg(m, dec) {
    if (!isNum(m)) return '';
    m = n(m); const km = Math.floor(m / 1000 + 1e-9); let r = m - km * 1000;
    let rs = r.toFixed(dec === undefined ? 2 : dec); if (parseFloat(rs) >= 1000) { return fmtProg(Math.round(m), dec); }
    const [ip, dp] = rs.split('.');
    return km + '+' + ip.padStart(3, '0') + (dp ? '.' + dp : '');
  }
  const fmtProgCorta = m => fmtProg(m, 0).replace(/^(\d)\+/, '0$1+');

  /* ---------- secciones de 500 m ---------- */
  function longitud(cam) {
    const a = parseProg(cam.a.iniProg) || 0, b = parseProg(cam.a.finProg);
    return isNum(b) && b > a ? { ini: a, fin: b, L: b - a } : { ini: a, fin: a, L: 0 };
  }
  function secciones(cam) {
    const { ini, fin, L } = longitud(cam);
    const k = Math.max(1, Math.ceil(L / 500 - 1e-9));
    const out = [];
    for (let i = 0; i < k; i++) out.push({ i, a: ini + 500 * i, b: L ? Math.min(ini + 500 * (i + 1), fin) : ini + 500 * (i + 1) });
    return out;
  }
  function anchoDe(cam, a, b) {
    const sel = (cam.b || []).filter(r => isNum(r.ancho) && n(r.ancho) > 0 && (parseProg(r.al) ?? parseProg(r.del) ?? 0) >= a && (parseProg(r.del) ?? 0) <= b);
    const all = (cam.b || []).filter(r => isNum(r.ancho) && n(r.ancho) > 0);
    const s = sel.length ? sel : all;
    return s.length ? Math.round(s.reduce((x, r) => x + n(r.ancho), 0) / s.length * 100) / 100 : '';
  }
  /* subtramos de la 1.D que caen en la sección (por progresiva inicial) */
  function filasSeccion(cam, sec, ultima) {
    const rows = (cam.d || []).filter(r => {
      const a = parseProg(r.del); if (!isNum(a)) return false;
      return a >= sec.a - 1e-9 && (a < sec.b - 1e-9 || (ultima && a <= sec.b + 1e-9));
    }).sort((x, y) => parseProg(x.del) - parseProg(y.del));
    if (rows.length) return { rows, auto: false };
    return { rows: [{ del: sec.a, al: sec.b, ancho: anchoDe(cam, sec.a, sec.b), tipo: '', grav: '', baches: '', anchoDet: '', fecha: cam.a.fecha || '' }], auto: true };
  }

  /* ---------- fórmulas (idénticas a la hoja) ---------- */
  function puntaje(t, K) {
    if (t === 'area') return K < 10 ? 2 * K : K <= 30 ? (K >= 30 ? 100 : 4 * K - 20) : 100;
    if (t === 'num') return K < 10 ? 2 * K : K <= 20 ? (K >= 20 ? 100 : 8 * K - 60) : 100;
    return K >= 30 ? 50 : K >= 10 ? 2 * K - 10 : K;
  }
  const estado = c => c > 400 ? 'BUENO' : c > 150 ? 'REGULAR' : 'MALO';
  const recomendacion = c => c >= 500 ? 'VIA EN BUENAS CONDICIONES' : c > 400 ? 'SE RECOMIENDA MANTENIMIENTO RUTINARIO' : c > 150 ? 'SE RECOMIENDA MANTENIMIENTO PERIODICO' : 'SE RECOMIENDA RECONSTRUCCION- REHABILITACION';

  function calcSeccion(cam, sec, ultima) {
    const { rows, auto } = filasSeccion(cam, sec, ultima);
    const D = rows.map(r => ({ a: parseProg(r.del), b: parseProg(r.al), ancho: isNum(r.ancho) ? n(r.ancho) : null, k: r.tipo || '', g: isNum(r.grav) ? n(r.grav) : null, nb: isNum(r.baches) ? n(r.baches) : 0, ad: isNum(r.anchoDet) ? n(r.anchoDet) : 0 }));
    D.forEach(x => { x.len = (isNum(x.b) && isNum(x.a)) ? x.b - x.a : 0; x.area = x.ad * x.len; });
    const anchos = D.filter(x => x.ancho !== null).map(x => x.ancho);
    const avgAll = anchos.length ? anchos.reduce((s, v) => s + v, 0) / anchos.length : NaN;
    const G = sec.b - sec.a;
    const items = ITEMS.map(({ d, g }) => {
      const sel = D.filter(x => x.k === d.k && (d.t === 'lod' || x.g === g));
      const sd = sel.reduce((s, x) => s + (x.ancho || 0), 0);
      const selA = sel.filter(x => x.ancho !== null);
      const Q = sd === 0 ? avgAll : selA.reduce((s, x) => s + x.ancho, 0) / selA.length;
      const R = d.t === 'num' ? sel.reduce((s, x) => s + x.nb, 0) : sel.reduce((s, x) => s + x.area, 0);
      const it = { d, g, Q, R, E: R, F: Q };
      if (d.t !== 'num') { it.G = G; it.H = Q * G; it.I = it.H ? R / it.H * 100 : NaN; it.J = it.I * R; }
      return it;
    });
    const grupos = DANOS.map(d => {
      const its = items.filter(x => x.d === d);
      let K;
      if (d.t === 'num') K = its.reduce((s, x) => s + x.E, 0);
      else { const sE = its.reduce((s, x) => s + x.E, 0); K = sE === 0 ? 0 : its.reduce((s, x) => s + x.J, 0) / sE; }
      return { d, its, K, P: puntaje(d.t, K) };
    });
    const suma = grupos.reduce((s, x) => s + x.P, 0);
    const cal = 500 - suma;
    return { sec, rows, auto, D, items, grupos, suma, cal, estado: isFinite(cal) ? estado(cal) : '—', rec: isFinite(cal) ? recomendacion(cal) : '' , G, error: !isFinite(cal) };
  }
  function calcular(cam) {
    const secs = secciones(cam);
    const res = secs.map((s, i) => calcSeccion(cam, s, i === secs.length - 1));
    const v = res.map(r => r.cal).filter(isFinite);
    const CP = v.length ? v.reduce((s, x) => s + x, 0) / v.length : NaN;
    return { secs: res, CP, estado: isFinite(CP) ? estado(CP) : '—', rec: isFinite(CP) ? recomendacion(CP) : '', L: longitud(cam).L };
  }

  /* ---------- fechas Excel ---------- */
  const EPOCH = Date.UTC(1899, 11, 30);
  const isoToSerial = s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? (Date.UTC(+m[1], +m[2] - 1, +m[3]) - EPOCH) / 864e5 : null; };
  const serialToIso = v => { if (!isNum(v)) return ''; const d = new Date(EPOCH + Math.round(n(v)) * 864e5); return d.toISOString().slice(0, 10); };

  /* ---------- utilidades XML de hoja ---------- */
  const escX = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const colNum = c => { let x = 0; for (const ch of c) x = x * 26 + ch.charCodeAt(0) - 64; return x; };
  const colLet = k => { let s = ''; while (k > 0) { const m = (k - 1) % 26; s = String.fromCharCode(65 + m) + s; k = Math.floor((k - 1) / 26); } return s; };

  function parseSheet(xml) {
    const i0 = xml.indexOf('<sheetData');
    const selfClose = /<sheetData\s*\/>/.exec(xml);
    let head, body, tail;
    if (selfClose && selfClose.index === i0) { head = xml.slice(0, i0) + '<sheetData>'; body = ''; tail = '</sheetData>' + xml.slice(i0 + selfClose[0].length); }
    else { const h = xml.indexOf('>', i0) + 1; const i1 = xml.indexOf('</sheetData>'); head = xml.slice(0, h); body = xml.slice(h, i1); tail = xml.slice(i1); }
    const rows = new Map();
    body.replace(/<row ([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g, (m, attrs, inner) => {
      const r = +attrs.match(/\br="(\d+)"/)[1];
      const a = attrs.replace(/\s*\br="\d+"/, '').replace(/\s*\bspans="[^"]*"/, '').trim();
      const cells = new Map();
      (inner || '').replace(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, (m2, ca, ci) => {
        const col = ca.match(/\br="([A-Z]+)\d+"/)[1];
        const s = (ca.match(/\bs="(\d+)"/) || [])[1];
        const t = (ca.match(/\bt="(\w+)"/) || [])[1];
        cells.set(col, { s, t, inner: ci || '' });
        return '';
      });
      rows.set(r, { a, cells });
      return '';
    });
    const merges = [];
    tail.replace(/<mergeCell ref="([^"]+)"\/>/g, (m, r) => { merges.push(r); return ''; });
    tail = tail.replace(/<mergeCells[^>]*>[\s\S]*?<\/mergeCells>/, '<!--MERGES-->').replace(/<mergeCells[^>]*\/>/, '<!--MERGES-->');
    if (tail.indexOf('<!--MERGES-->') < 0) tail = tail.replace('</sheetData>', '</sheetData><!--MERGES-->');
    return { head, rows, merges, tail };
  }
  function serializeSheet(m) {
    const rs = [...m.rows.keys()].sort((a, b) => a - b);
    let maxR = 1, maxC = 1;
    const body = rs.map(r => {
      const row = m.rows.get(r); maxR = Math.max(maxR, r);
      const cs = [...row.cells.keys()].sort((a, b) => colNum(a) - colNum(b));
      const cx = cs.map(c => {
        const x = row.cells.get(c); maxC = Math.max(maxC, colNum(c));
        const at = ` r="${c}${r}"` + (x.s !== undefined ? ` s="${x.s}"` : '') + (x.t ? ` t="${x.t}"` : '');
        return x.inner ? `<c${at}>${x.inner}</c>` : `<c${at}/>`;
      }).join('');
      return cx ? `<row r="${r}"${row.a ? ' ' + row.a : ''}>${cx}</row>` : `<row r="${r}"${row.a ? ' ' + row.a : ''}/>`;
    }).join('');
    const mg = m.merges.length ? `<mergeCells count="${m.merges.length}">${m.merges.map(x => `<mergeCell ref="${x}"/>`).join('')}</mergeCells>` : '';
    const head = m.head.replace(/<dimension ref="[^"]*"\/>/, `<dimension ref="A1:${colLet(maxC)}${maxR}"/>`);
    return head + body + m.tail.replace('<!--MERGES-->', mg);
  }
  const mergeRow = ref => ref.split(':').map(p => +p.match(/\d+/)[0]);
  const shiftRef = (ref, d) => ref.replace(/([A-Z]+)(\d+)/g, (m, c, r) => c + (+r + d));
  function cloneRow(src, r, dst, nr, keepValues) {
    const row = src.rows.get(r);
    if (!row) { dst.rows.set(nr, { a: '', cells: new Map() }); return; }
    const cells = new Map();
    row.cells.forEach((x, c) => {
      const hasF = /<f[\s>\/]/.test(x.inner);
      if (keepValues && !hasF) cells.set(c, { s: x.s, t: x.t, inner: x.inner });
      else cells.set(c, { s: x.s, t: undefined, inner: '' });
    });
    dst.rows.set(nr, { a: row.a.replace(/\bthickBot="1"\s*/g, m => m), cells });
  }
  function cloneBlock(src, r0, r1, dst, d0, keepValues) {
    for (let r = r0; r <= r1; r++) cloneRow(src, r, dst, d0 + r - r0, keepValues);
    src.merges.forEach(mg => { const [a, b] = mergeRow(mg); if (a >= r0 && (b || a) <= r1) dst.merges.push(shiftRef(mg, d0 - r0)); });
  }
  function copyHeader(src, upto, dst) { for (let r = 1; r < upto; r++) if (src.rows.has(r)) cloneRow(src, r, dst, r, true); src.merges.forEach(mg => { const [a, b] = mergeRow(mg); if ((b || a) < upto) dst.merges.push(mg); }); }
  const newModel = src => ({ head: src.head, tail: src.tail, rows: new Map(), merges: [] });

  /* valores de celda */
  const V = {
    num: v => isNum(v) ? { inner: `<v>${n(v)}</v>` } : { inner: '' },
    str: v => (v === null || v === undefined || v === '') ? { inner: '' } : { t: 'inlineStr', inner: `<is><t xml:space="preserve">${escX(v)}</t></is>` },
    any: v => isNum(v) && typeof v === 'number' ? V.num(v) : V.str(v),
    f: (f, v) => {
      const fx = `<f>${escX(f)}</f>`;
      if (typeof v === 'boolean') return { t: 'b', inner: fx + `<v>${v ? 1 : 0}</v>` };
      if (typeof v === 'string') return { t: 'str', inner: fx + `<v>${escX(v)}</v>` };
      if (typeof v === 'number' && !isFinite(v)) return { t: 'e', inner: fx + '<v>#DIV/0!</v>' };
      if (typeof v === 'number') return { inner: fx + `<v>${v}</v>` };
      return { inner: fx };
    }
  };
  function set(m, r, c, val, sDefault) {
    let row = m.rows.get(r); if (!row) { row = { a: '', cells: new Map() }; m.rows.set(r, row); }
    const old = row.cells.get(c) || {};
    row.cells.set(c, { s: old.s !== undefined ? old.s : sDefault, t: val.t, inner: val.inner });
  }
  const rowBreaks = (ids, max) => ids.length ? `<rowBreaks count="${ids.length}" manualBreakCount="${ids.length}">${ids.map(i => `<brk id="${i}" max="${max}" man="1"/>`).join('')}</rowBreaks>` : '';
  function setBreaks(m, ids, max) {
    m.tail = m.tail.replace(/<rowBreaks[\s\S]*?<\/rowBreaks>/, '');
    const br = rowBreaks(ids, max); if (!br) return;
    const anchor = m.tail.search(/<colBreaks|<customProperties|<cellWatches|<ignoredErrors|<smartTags|<drawing|<legacyDrawing|<picture|<oleObjects|<controls|<webPublishItems|<tableParts|<extLst|<\/worksheet>/);
    m.tail = m.tail.slice(0, anchor) + br + m.tail.slice(anchor);
  }

  /* ---------- localizar hojas ---------- */
  async function abrir(buf, JSZip) {
    const zip = await JSZip.loadAsync(buf);
    const wb = await zip.file('xl/workbook.xml').async('string');
    const rels = await zip.file('xl/_rels/workbook.xml.rels').async('string');
    const rmap = {}; rels.replace(/<Relationship [^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g, (m, id, t) => { rmap[id] = t; return ''; });
    rels.replace(/<Relationship [^>]*Target="([^"]+)"[^>]*Id="([^"]+)"/g, (m, t, id) => { rmap[id] = rmap[id] || t; return ''; });
    const sheets = {};
    wb.replace(/<sheet [^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g, (m, name, id) => { let t = rmap[id]; t = t.replace(/^\/?xl\//, '').replace(/^\//, ''); sheets[name.replace(/&amp;/g, '&')] = 'xl/' + t; return ''; });
    return { zip, wb, sheets };
  }
  const HOJAS = { A: 'FICHA 1A', B: 'FICHA 1B', C: 'FICHA 1C', D: 'FICHA 1.D', E: 'FICHA 1.E', T: 'NIV. DE INTERV. EN TRAMOS', V: 'NIV. DE INTERV. C.V.' };

  /* ---------- EXPORTAR ---------- */
  async function exportar(templateBuf, cam, JSZip) {
    const { zip, sheets } = await abrir(templateBuf, JSZip);
    let wb = await zip.file('xl/workbook.xml').async('string');
    const M = {};
    for (const k in HOJAS) { const p = sheets[HOJAS[k]]; if (!p) throw new Error('La plantilla no tiene la hoja ' + HOJAS[k]); M[k] = { path: p, src: parseSheet(await zip.file(p).async('string')) }; }
    const A = cam.a || {}, calc = calcular(cam);
    const fechaSerial = isoToSerial(A.fecha);

    /* ---- 1A ---- */
    {
      const m = M.A.src;
      const S = (ref, v) => { const [, c, r] = ref.match(/([A-Z]+)(\d+)/); set(m, +r, c, v); };
      S('E7', V.str(A.municipalidad)); S('E9', V.str(A.responsable)); S('K9', V.num(fechaSerial)); S('E11', V.str(A.cargo));
      S('E15', V.str(A.distrito)); S('K15', V.any(isNum(A.ubigeoDist) ? n(A.ubigeoDist) : A.ubigeoDist));
      S('E17', V.str(A.provincia)); S('K17', V.any(isNum(A.ubigeoProv) ? n(A.ubigeoProv) : A.ubigeoProv));
      S('E19', V.str(A.departamento)); S('K19', V.any(isNum(A.ubigeoDep) ? n(A.ubigeoDep) : A.ubigeoDep));
      S('E23', V.str(A.jerarquia)); S('K23', V.str(A.codigo)); S('I25', V.str(A.codigoProv)); S('E27', V.str(A.trayectoria));
      S('E33', V.str(A.iniDesc)); S('E35', V.num(parseProg(A.iniProg))); S('G35', V.num(A.iniCota)); S('K35', V.num(A.iniZona)); S('E37', V.num(A.iniN)); S('H37', V.num(A.iniE));
      S('E40', V.str(A.finDesc)); S('E42', V.num(parseProg(A.finProg))); S('G42', V.num(A.finCota)); S('K42', V.num(A.finZona)); S('E44', V.num(A.finN)); S('H44', V.num(A.finE));
      M.A.out = m;
    }

    /* ---- 1B itinerario ---- */
    {
      const src = M.B.src, m = newModel(src); copyHeader(src, 10, m);
      const B = (cam.b || []).slice();
      const N = Math.max(1, B.length);
      for (let i = 0; i < N; i++) {
        const r = 10 + i; cloneRow(src, i === 0 ? 10 : 11, m, r, false);
        const x = B[i]; if (!x) continue;
        set(m, r, 'A', V.num(parseProg(x.del))); set(m, r, 'B', V.num(parseProg(x.al)));
        set(m, r, 'C', V.str(x.sup)); set(m, r, 'D', V.str(x.est)); set(m, r, 'E', V.num(x.ancho));
        set(m, r, 'F', V.num(x.n)); set(m, r, 'G', V.num(x.e)); set(m, r, 'H', V.num(x.zona)); set(m, r, 'I', V.num(x.alt));
        set(m, r, 'J', V.str(x.elem)); set(m, r, 'K', V.num(x.foto));
      }
      const L0 = 10 + N; cloneBlock(src, 217, 224, m, L0, true);
      setBreaks(m, [], 12); M.B.out = m;
    }

    /* ---- 1C puentes ---- */
    {
      const src = M.C.src, m = newModel(src); copyHeader(src, 9, m);
      const P = (cam.c || []).slice();
      const N = Math.max(22, P.length);
      for (let i = 0; i < N; i++) {
        const r = 9 + i; cloneRow(src, i === 0 ? 9 : 10, m, r, false);
        const x = P[i]; if (!x) continue;
        const a = parseProg(x.del), b = parseProg(x.al);
        set(m, r, 'B', V.num(isNum(x.num) ? x.num : i + 1)); set(m, r, 'C', V.num(a)); set(m, r, 'D', V.num(b));
        set(m, r, 'E', V.num(x.n)); set(m, r, 'F', V.num(x.e)); set(m, r, 'G', V.num(x.zona)); set(m, r, 'H', V.num(x.alt));
        set(m, r, 'I', V.num(x.clase)); set(m, r, 'J', V.num(x.tipo)); set(m, r, 'K', V.num(x.vias)); set(m, r, 'L', V.num(x.tablero));
        set(m, r, 'M', V.f(`D${r}-C${r}`, isNum(a) && isNum(b) ? b - a : 0)); set(m, r, 'N', V.num(x.ancho)); set(m, r, 'O', V.num(x.cond));
        set(m, r, 'P', V.num(isoToSerial(x.fecha) ?? fechaSerial));
      }
      cloneBlock(src, 33, 40, m, 9 + N + 2, true);
      M.C.out = m;
    }

    /* ---- 1.D daños ---- */
    const dInfo = [];
    {
      const src = M.D.src, m = newModel(src); copyHeader(src, 10, m);
      let cur = 10; const breaks = [];
      calc.secs.forEach((cs, k) => {
        if (k > 0) { cloneRow(src, 41, m, cur, true); cur++; }
        const rows = cs.rows, nr = Math.max(14, rows.length), d0 = cur, d1 = cur + nr - 1;
        for (let j = 0; j < nr; j++) cloneRow(src, j < 14 ? 27 + j : 24, m, cur + j, true);
        src.merges.forEach(mg => { const [a, b] = mergeRow(mg); if (a >= 27 && (b || a) <= 40) m.merges.push(shiftRef(mg, d0 - 27)); });
        rows.forEach((x, j) => {
          const r = d0 + j, Dx = cs.D[j];
          set(m, r, 'A', V.num(Dx.a)); set(m, r, 'B', V.num(Dx.b));
          set(m, r, 'C', V.f(`B${r}-A${r}`, Dx.len)); set(m, r, 'D', V.num(Dx.ancho));
          set(m, r, 'E', V.str(Dx.k));
          const code = DANOS.find(d => d.k === Dx.k);
          set(m, r, 'F', V.f(`IF(E${r}="DEFORMACION",1,IF(E${r}="EROSION",2,IF(E${r}="BACHES",3,IF(E${r}="ENCALAMINADO",4,IF(E${r}="LODAZAL",5,IF(E${r}="CRUCE DE AGUA",6))))))`, code ? code.c : false));
          set(m, r, 'G', V.num(Dx.g)); set(m, r, 'H', Dx.nb ? V.num(Dx.nb) : V.num(x.baches)); set(m, r, 'I', V.num(isNum(x.anchoDet) ? n(x.anchoDet) : null));
          set(m, r, 'J', V.f(`B${r}-A${r}`, Dx.len)); set(m, r, 'K', V.f(`I${r}*J${r}`, Dx.area));
          set(m, r, 'L', V.num(isoToSerial(x.fecha) ?? fechaSerial));
        });
        const rg = c => `${c}${d0}:${c}${d1}`;
        cs.items.forEach((it, i) => {
          const r = d0 + i, K = it.d.k;
          const cond = it.d.t === 'lod' ? `${rg('E')},"${K}"` : `${rg('E')},"${K}",${rg('G')},${it.g}`;
          set(m, r, 'Q', V.f(`IF(SUMIFS(${rg('D')},${cond})=0,AVERAGE(${rg('D')}),IF(SUMIFS(${rg('D')},${cond})<>0,AVERAGEIFS(${rg('D')},${cond})))`, it.Q));
          set(m, r, 'R', V.f(`SUMIFS(${rg(it.d.t === 'num' ? 'H' : 'K')},${cond})`, it.R));
        });
        dInfo.push({ d0, d1 }); cur = d1 + 1;
        if (k % 2 === 1) breaks.push(d1);
      });
      setBreaks(m, breaks, 17); M.D.out = m; M.D.last = cur - 1;
    }

    /* ---- 1.E calificación ---- */
    const eInfo = [];
    {
      const src = M.E.src, m = newModel(src); copyHeader(src, 7, m); const breaks = [];
      calc.secs.forEach((cs, k) => {
        const e0 = 7 + 20 * k; cloneBlock(src, 7, 26, m, e0, true);
        set(m, e0, 'E', V.str(fmtProgCorta(cs.sec.a) + ' - ' + fmtProgCorta(cs.sec.b)));
        const d0 = dInfo[k].d0;
        const grpRow = {};
        cs.items.forEach((it, i) => {
          const r = e0 + 4 + i;
          set(m, r, 'E', V.f(`+'FICHA 1.D'!R${d0 + i}`, it.E)); set(m, r, 'F', V.f(`+'FICHA 1.D'!Q${d0 + i}`, it.F));
          if (it.d.t !== 'num') {
            set(m, r, 'G', V.num(it.G)); set(m, r, 'H', V.f(`F${r}*G${r}`, it.H));
            set(m, r, 'I', V.f(`(E${r}/H${r})*100`, it.I)); set(m, r, 'J', V.f(`I${r}*E${r}`, it.J));
          }
          (grpRow[it.d.k] = grpRow[it.d.k] || []).push(r);
        });
        const pRows = [];
        cs.grupos.forEach(gp => {
          const rs = grpRow[gp.d.k], r = rs[rs.length - 1], K = gp.K; pRows.push(r);
          const Lv = K === 0 ? 0 : '0';
          if (gp.d.t === 'area') {
            const [a, b, c] = rs;
            set(m, r, 'K', V.f(`IF(E${a}+E${b}+E${c}=0,0,IF(E${a}+E${b}+E${c}>0,(J${a}+J${b}+J${c})/(E${a}+E${b}+E${c})))`, K));
            set(m, r, 'L', V.f(`IF(K${r}=0,0,IF(K${r}>0,"0"))`, Lv));
            set(m, r, 'M', V.f(`IF(K${r}<10,IF(K${r}>=30,100,IF(K${r}>=10,4*K${r}-20,IF(K${r}>=0,2*K${r}))),IF(K${r}>=10,"0"))`, K < 10 ? 2 * K : '0'));
            set(m, r, 'N', V.f(`IF(K${r}<10,0,IF(K${r}<=30,IF(K${r}>=30,100,IF(K${r}>=10,4*K${r}-20,IF(K${r}>=0,2*K${r}))),IF(K${r}>30,0)))`, K < 10 ? 0 : K <= 30 ? (K >= 30 ? 100 : 4 * K - 20) : 0));
            set(m, r, 'O', V.f(`IF(K${r}>30,100,IF(K${r}<=30,0))`, K > 30 ? 100 : 0));
            set(m, r, 'P', V.f(`SUM(L${r}:O${r})`, gp.P));
          } else if (gp.d.t === 'num') {
            set(m, r, 'K', V.f(`SUM(E${rs[0]}:E${rs[2]})`, K));
            set(m, r, 'L', V.f(`IF(K${r}=0,0,IF(K${r}>0,"0"))`, Lv));
            set(m, r, 'M', V.f(`IF(K${r}<10,IF(K${r}>=20,100,IF(K${r}>=10,8*K${r}-60,IF(K${r}>=0,2*K${r}))),IF(K${r}>=10,0))`, K < 10 ? 2 * K : 0));
            set(m, r, 'N', V.f(`IF(K${r}<10,0,IF(K${r}<=20,IF(K${r}>=20,100,IF(K${r}>=10,8*K${r}-60,IF(K${r}>=0,2*K${r}))),IF(K${r}>20,0)))`, K < 10 ? 0 : K <= 20 ? (K >= 20 ? 100 : 8 * K - 60) : 0));
            set(m, r, 'O', V.f(`IF(K${r}>20,100,IF(K${r}<=20,0))`, K > 20 ? 100 : 0));
            set(m, r, 'P', V.f(`SUM(L${r}:O${r})`, gp.P));
          } else {
            set(m, r, 'K', V.f(`IF(E${r}=0,0,IF(E${r}>0,J${r}/E${r}))`, K));
            set(m, r, 'L', V.f(`IF(K${r}=0,0,IF(K${r}>0,"0"))`, Lv));
            set(m, r, 'P', V.f(`IF(K${r}>=30,50,IF(K${r}>=10,2*K${r}-10,IF(K${r}>=0,K${r})))`, gp.P));
          }
        });
        const sr = e0 + 18;
        set(m, sr, 'P', V.f(`SUM(${pRows.map(r => 'P' + r).join(',')})`, cs.suma));
        eInfo.push({ sr }); if (k < calc.secs.length - 1) breaks.push(e0 + 18);
      });
      setBreaks(m, breaks, 15); m.tail = m.tail.replace(/(<pageSetup[^>]*\bscale=")\d+/, '$146'); M.E.out = m; M.E.last = 7 + 20 * calc.secs.length - 2;
    }

    /* ---- Niveles de intervención por tramo ---- */
    const tInfo = [];
    {
      const src = M.T.src, m = newModel(src); copyHeader(src, 4, m); const breaks = [];
      calc.secs.forEach((cs, k) => {
        const b0 = 4 + 11 * k; cloneBlock(src, 4, 14, m, b0, true);
        set(m, b0, 'A', V.str('TRAMO ' + (k + 1)));
        const dr = b0 + 3, c = cs.cal;
        set(m, dr, 'D', V.f(`500-+'FICHA 1.E'!P${eInfo[k].sr}`, c));
        set(m, b0 + 4, 'G', V.f(`IF(D${dr}>=500,"VIA EN BUENAS CONDICIONES",IF(D${dr}>400,"SE RECOMIENDA MANTENIMIENTO RUTINARIO",IF(D${dr}>150,"SE RECOMIENDA MANTENIMIENTO PERIODICO",IF(D${dr}>=0,"SE RECOMIENDA RECONSTRUCCION- REHABILITACION"))))`, isFinite(c) ? recomendacion(c) : NaN));
        set(m, b0 + 6, 'D', V.f(`IF(D${dr}>400,"BUENO",IF(D${dr}>150,"REGULAR",IF(D${dr}>=0,"MALO")))`, isFinite(c) ? estado(c) : NaN));
        tInfo.push({ dr }); if (k % 5 === 4) breaks.push(b0 + 10);
      });
      setBreaks(m, breaks, 15); M.T.out = m; M.T.last = 4 + 11 * calc.secs.length - 1;
    }

    /* ---- Calificación promedio del camino ---- */
    {
      const src = M.V.src, m = newModel(src); copyHeader(src, 5, m);
      const L = calc.L;
      set(m, 3, 'A', V.str(`CALIFICACION DE CAMINO VECINAL DE ${fmtProg(L, 0).replace(/^(\d)\+/, '$1+')} Km (TRAMOS DE 500m)`));
      const ns = calc.secs.length, G = Math.ceil(ns / 13), refs = [];
      for (let g = 0; g < G; g++) {
        const lr = 5 + 3 * g, vr = lr + 1, sr = lr + 2;
        m.rows.set(lr, { a: src.rows.get(5).a, cells: new Map() }); m.rows.set(vr, { a: src.rows.get(6).a, cells: new Map() });
        for (let j = 0; j < 13; j++) {
          const k = g * 13 + j; if (k >= ns) break; const c = colLet(j + 1);
          set(m, lr, c, V.str('Tramo ' + (k + 1)), '209');
          set(m, vr, c, V.f(`+'NIV. DE INTERV. EN TRAMOS'!D${tInfo[k].dr}`, calc.secs[k].cal), '227');
        }
        refs.push(`A${vr}:${colLet(Math.min(13, ns - g * 13))}${vr}`);
        if (g < G - 1) cloneRow(src, 7, m, sr, true);
      }
      const S = 5 + 3 * G, sh = S - 17;
      cloneBlock(src, 17, 32, m, S, true);
      const cpr = 19 + sh;
      set(m, cpr, 'B', V.f(`AVERAGE(${refs.join(',')})`, calc.CP));
      set(m, 21 + sh, 'D', V.f(`IF(B${cpr}>400,"BUENO",IF(B${cpr}>150,"REGULAR",IF(B${cpr}>=0,"MALO")))`, isFinite(calc.CP) ? estado(calc.CP) : NaN));
      set(m, 27 + sh, 'A', V.f(`IF(B${cpr}>=500,"VIA EN BUENAS CONDICIONES",IF(B${cpr}>400,"SE RECOMIENDA MANTENIMIENTO RUTINARIO",IF(B${cpr}>150,"SE RECOMIENDA MANTENIMIENTO PERIODICO",IF(B${cpr}>=0,"SE RECOMIENDA RECONSTRUCCION- REHABILITACION"))))`, isFinite(calc.CP) ? recomendacion(calc.CP) : NaN));
      M.V.out = m;
    }

    for (const k in M) zip.file(M[k].path, serializeSheet(M[k].out));

    /* áreas de impresión, recálculo y calcChain */
    const idx = {}; let i = 0; wb.replace(/<sheet [^>]*name="([^"]+)"/g, (mm, nm) => { idx[nm] = i++; return ''; });
    const pa = (nm, rng) => { const id = idx[nm]; if (id === undefined) return; const re = new RegExp(`(<definedName name="_xlnm\\.Print_Area" localSheetId="${id}">)[^<]*(</definedName>)`); wb = wb.replace(re, (mm, p1, p2) => `${p1}'${nm}'!${rng}${p2}`); };
    pa(HOJAS.D, `$A$1:$R$${M.D.last}`); pa(HOJAS.E, `$A$1:$P$${M.E.last}`); pa(HOJAS.T, `$A$1:$P$${M.T.last}`);
    wb = wb.replace(/<calcPr([^>]*)\/>/, (mm, at) => `<calcPr${at.replace(/\s*fullCalcOnLoad="[^"]*"/, '')} fullCalcOnLoad="1"/>`);
    zip.file('xl/workbook.xml', wb);
    if (zip.file('xl/calcChain.xml')) {
      zip.remove('xl/calcChain.xml');
      let rels = await zip.file('xl/_rels/workbook.xml.rels').async('string');
      rels = rels.replace(/<Relationship [^>]*calcChain[^>]*\/>/, ''); zip.file('xl/_rels/workbook.xml.rels', rels);
      let ct = await zip.file('[Content_Types].xml').async('string');
      ct = ct.replace(/<Override [^>]*calcChain[^>]*\/>/, ''); zip.file('[Content_Types].xml', ct);
    }
    return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  /* ---------- IMPORTAR un Excel existente del mismo formato ---------- */
  async function importar(buf, JSZip) {
    const { zip, sheets } = await abrir(buf, JSZip);
    const ssx = zip.file('xl/sharedStrings.xml') ? await zip.file('xl/sharedStrings.xml').async('string') : '';
    const ss = []; ssx.replace(/<si>([\s\S]*?)<\/si>/g, (m, x) => { let t = ''; x.replace(/<t[^>]*>([\s\S]*?)<\/t>/g, (mm, y) => { t += y; return ''; }); ss.push(t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')); return ''; });
    async function hoja(nm) {
      const p = sheets[nm]; if (!p || !zip.file(p)) return null;
      const m = parseSheet(await zip.file(p).async('string'));
      return (ref) => {
        const [, c, r] = ref.match(/([A-Z]+)(\d+)/); const row = m.rows.get(+r); if (!row) return null; const x = row.cells.get(c); if (!x) return null;
        const v = (x.inner.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
        if (x.t === 's') return v !== undefined ? ss[+v] : null;
        if (x.t === 'inlineStr') { const t = (x.inner.match(/<t[^>]*>([\s\S]*?)<\/t>/) || [])[1]; return t ?? null; }
        if (x.t === 'str') return v ?? null;
        if (x.t === 'b' || x.t === 'e') return null;
        return v !== undefined && v !== '' ? parseFloat(v) : null;
      };
    }
    const t = v => v === null || v === undefined ? '' : String(v).trim();
    const nv = v => isNum(v) ? Math.round(n(v) * 10000) / 10000 : '';
    const a = await hoja(HOJAS.A); if (!a) throw new Error('El archivo no tiene la hoja FICHA 1A');
    const cam = { id: 'c' + Date.now().toString(36), a: {}, b: [], c: [], d: [] };
    Object.assign(cam.a, {
      municipalidad: t(a('E7')), responsable: t(a('E9')), fecha: serialToIso(a('K9')), cargo: t(a('E11')),
      distrito: t(a('E15')), ubigeoDist: t(a('K15')), provincia: t(a('E17')), ubigeoProv: t(a('K17')), departamento: t(a('E19')), ubigeoDep: t(a('K19')),
      jerarquia: t(a('E23')), codigo: t(a('K23')), codigoProv: t(a('I25')), trayectoria: t(a('E27')),
      iniDesc: t(a('E33')), iniProg: parseProg(a('E35')) ?? 0, iniCota: nv(a('G35')), iniZona: nv(a('K35')), iniN: nv(a('E37')), iniE: nv(a('H37')),
      finDesc: t(a('E40')), finProg: parseProg(a('E42')) ?? '', finCota: nv(a('G42')), finZona: nv(a('K42')), finN: nv(a('E44')), finE: nv(a('H44'))
    });
    const b = await hoja(HOJAS.B);
    if (b) for (let r = 10; r < 2000; r++) {
      const A0 = b('A' + r), B0 = b('B' + r), C0 = b('C' + r);
      if (typeof A0 === 'string' && /tipo de superficie/i.test(A0)) break;
      if (A0 === null && B0 === null && C0 === null && b('J' + r) === null) { if (b('A' + (r + 1)) === null && b('B' + (r + 1)) === null) break; continue; }
      cam.b.push({ del: parseProg(A0) ?? '', al: parseProg(B0) ?? '', sup: t(C0), est: t(b('D' + r)).toUpperCase(), ancho: nv(b('E' + r)), n: nv(b('F' + r)), e: nv(b('G' + r)), zona: nv(b('H' + r)), alt: nv(b('I' + r)), elem: t(b('J' + r)), foto: nv(b('K' + r)) });
    }
    const c = await hoja(HOJAS.C);
    if (c) for (let r = 9; r < 200; r++) {
      const B0 = c('B' + r); if (typeof B0 === 'string' && /clase/i.test(B0)) break;
      if (c('C' + r) === null && c('D' + r) === null) continue;
      cam.c.push({ num: nv(B0), del: parseProg(c('C' + r)) ?? '', al: parseProg(c('D' + r)) ?? '', n: nv(c('E' + r)), e: nv(c('F' + r)), zona: nv(c('G' + r)), alt: nv(c('H' + r)), clase: nv(c('I' + r)), tipo: nv(c('J' + r)), vias: nv(c('K' + r)), tablero: nv(c('L' + r)), ancho: nv(c('N' + r)), cond: nv(c('O' + r)), fecha: serialToIso(c('P' + r)) });
    }
    const d = await hoja(HOJAS.D);
    if (d) {
      let prevB = null;
      for (let r = 10; r < 5000; r++) {
        let A0 = d('A' + r); const B0 = d('B' + r);
        if (B0 === null && A0 === null) { if (r > 10 && [1, 2, 3, 4, 5].every(k => d('B' + (r + k)) === null)) { let any = false; for (let k = 6; k < 40; k++) if (d('B' + (r + k)) !== null) { any = true; break; } if (!any) break; } continue; }
        const a0 = parseProg(A0) ?? prevB, b0 = parseProg(B0);
        if (!isNum(b0)) continue;
        const tipo = t(d('E' + r)).toUpperCase();
        cam.d.push({ del: a0 ?? '', al: b0, ancho: nv(d('D' + r)), tipo: DANOS.some(x => x.k === tipo) ? tipo : '', grav: nv(d('G' + r)), baches: nv(d('H' + r)), anchoDet: nv(d('I' + r)), fecha: serialToIso(d('L' + r)) });
        prevB = b0;
      }
    }
    return cam;
  }

  G.IVPMotor = { DANOS, ITEMS, parseProg, fmtProg, fmtProgCorta, secciones, calcular, calcSeccion, exportar, importar, estado, recomendacion, isoToSerial, serialToIso, longitud };
})(typeof globalThis !== 'undefined' ? globalThis : this);
