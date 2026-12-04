/* =====================================================================
   NEMSU Navigator — UI logic (sidebar, search, cards, routing, tour)
   ===================================================================== */
(function () {
  const D = window.NEMSU, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const eng = new D.Engine($('#map'));
  NEMSU.engine = eng;
  window.NEMSU_ENGINE = eng;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const catOf = id => D.CATEGORIES.find(c => c.id === id);
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem('nemsu.' + k)) ?? d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('nemsu.' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  };
  const isLand = () => window.matchMedia('(orientation:landscape) and (max-height:500px)').matches;   // phone held sideways
  const isMobile = () => window.innerWidth <= 820 && !isLand();
  const state = { filter: 'all', text: '', selected: null, prevCam: null, fav: store.get('fav', []), recent: store.get('recent', []), tourOn: false, walking: false, tourI: 0, from: 'gate1', dirOpen: false, introDone: false };
  const B = id => D.BUILDINGS.find(b => b.id === id);
  let prog = { seg: 0, arrived: false, armed: false, shown: '', rr: 0 }, routeTo = null;   // routeTo = id of the building you are being guided to   // live progress of the active route (walk view)

  /* ---------- helpers ---------- */
  let toastT; function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2400); }
  function manilaNow() {
    const p = new Intl.DateTimeFormat('en-US', { timeZone: D.TIMEZONE, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
    const g = t => p.find(x => x.type === t).value, day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(g('weekday'));
    return { day, min: (parseInt(g('hour'), 10) % 24) * 60 + parseInt(g('minute'), 10) };
  }
  const toMin = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
  function isOpen(b) {
    const h = b.hours, n = manilaNow(); if (!h.days.includes(n.day)) return false;
    const close = n.day === 6 && h.satClose ? toMin(h.satClose) : toMin(h.close);
    return n.min >= toMin(h.open) && n.min < close;
  }
  const badge = b => isOpen(b) ? '<span class="badge open">Open now</span>' : '<span class="badge closed">Closed</span>';
  const numEl = b => `<span class="num" style="--c:${catOf(b.cat).color}">${b.n}</span>`;
  function legendAuto() { const busy = !$('#routeCard').hidden || state.tourOn; $('#legend').style.display = (busy && !isMobile()) ? 'none' : ''; }
  function updateInsets(instant) {
    legendAuto();
    if (state.walking) { const m0 = isMobile(), d0 = !$('#detail').hidden; eng.setInsets({ l: 0, r: 0, t: 0, b: 0 }, instant); return; }
    const m = isMobile(), detailOpen = !$('#detail').hidden;
    if (m) {
      const sheetH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sheet-h')) || innerHeight * 0.46;
      const bottom = detailOpen ? innerHeight * 0.6 : state.tourOn ? 230 : ((document.body.classList.contains('sb-hidden') ? 0 : sheetH) + ($('#routeCard').hidden ? 0 : 130));
      eng.setInsets({ l: 0, r: 0, t: 64, b: bottom }, instant);
    } else {
      eng.setInsets({ l: document.body.classList.contains('sb-hidden') ? 0 : (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sbl')) || 362), r: detailOpen ? (isLand() ? 430 : 460) : (isLand() ? 90 : 76), t: 64, b: (!$('#routeCard').hidden || state.tourOn) ? 150 : 0 }, instant);
    }
  }

  /* ---------- chips, legend, list ---------- */
  function buildChips() {
    const chips = [{ id: 'all', label: 'All', color: '#5f6f7a' }].concat(D.CATEGORIES);
    $('#chips').innerHTML = chips.map(c => `<button class="chip${c.id === state.filter ? ' active' : ''}" data-cat="${c.id}" style="--c:${c.color}"><i></i>${esc(c.label)}</button>`).join('');
    $$('#chips .chip').forEach(el => el.onclick = () => { state.filter = el.dataset.cat; eng.filter = state.filter; eng.dirty = true; buildChips(); renderList(); });
  }
  function buildLegend() {
    $('#legendBody').innerHTML =
      D.CATEGORIES.map(c => `<div class="lg"><i style="--c:${c.color}"></i>${esc(c.label)}</div>`).join('') +
      `<div class="lg-sep">Map symbols</div>` +
      `<div class="lg"><span class="ic">◉</span>Pulsing ring = selected</div>` +
      `<div class="lg"><span class="ic" style="color:#1a73e8">┅</span>Walking route</div>` +
      `<div class="lg"><span class="ic">🌉</span>Overpass over main road</div>` +
      D.FACILITY_TYPES.map(f => `<div class="lg"><span class="ic">${f.icon}</span>${esc(f.label)}</div>`).join('');
    const lg = $('#legend'); if (store.get('legendCollapsed', innerHeight < 900) || (isMobile())) { lg.classList.add('collapsed'); $('#legendToggle').setAttribute('aria-expanded', 'false'); }
    $('#legendToggle').onclick = () => { lg.classList.toggle('collapsed'); const c = lg.classList.contains('collapsed'); $('#legendToggle').setAttribute('aria-expanded', String(!c)); store.set('legendCollapsed', c); };
  }
  function matchesText(b, t) {
    if (!t) return true; t = t.toLowerCase();
    return [b.name, b.short, ...b.aliases, ...b.offices].some(x => x.toLowerCase().includes(t));
  }
  function renderList() {
    const items = D.BUILDINGS.filter(b => (state.filter === 'all' || b.cat === state.filter) && matchesText(b, state.text));
    $('#count').textContent = `${items.length} of ${D.BUILDINGS.length} buildings`;
    $('#list').innerHTML = items.map(b => `<li class="item${state.selected === b.id ? ' active' : ''}" data-id="${b.id}" tabindex="0">${numEl(b)}<div class="meta"><b>${esc(b.name)}</b><small>${esc(catOf(b.cat).label)} · ${b.floors} floor${b.floors > 1 ? 's' : ''}</small>${badge(b)}</div><button class="fav${state.fav.includes(b.id) ? ' on' : ''}" data-fav="${b.id}" aria-label="Favorite">★</button></li>`).join('') || '<li class="sg-empty">No buildings match.</li>';
    $$('#list .item').forEach(el => {
      el.onclick = e => { if (e.target.dataset.fav) { toggleFav(e.target.dataset.fav); return; } selectBuilding(el.dataset.id); if (isMobile()) setSheet(PEEK); };
      el.onkeydown = e => { if (e.key === 'Enter') selectBuilding(el.dataset.id); };
    });
    renderQuick();
  }
  function toggleFav(id) { const i = state.fav.indexOf(id); i < 0 ? state.fav.push(id) : state.fav.splice(i, 1); store.set('fav', state.fav); renderList(); if (state.selected) renderDetail(); }
  function pushRecent(id) { state.recent = [id, ...state.recent.filter(x => x !== id)].slice(0, 6); store.set('recent', state.recent); }
  function renderQuick() {
    const ids = [...state.fav, ...state.recent.filter(x => !state.fav.includes(x))].slice(0, 8);
    $('#quickRow').hidden = !ids.length;
    $('#quickItems').innerHTML = ids.map(id => { const b = B(id); return b ? `<button class="qi" data-id="${id}">${state.fav.includes(id) ? '<span class="star">★</span>' : '🕘'} ${esc(b.short)}</button>` : ''; }).join('');
    $$('#quickItems .qi').forEach(el => el.onclick = () => selectBuilding(el.dataset.id));
  }

  /* ---------- selection / fly-to ---------- */
  function selectBuilding(id, o = {}) {
    const b = B(id); if (!b) return;
    if (state.tourOn && o.card !== false) endTour(true);
    if (!state.selected && !state.prevCam && !state.walking) state.prevCam = Object.assign({}, eng.cam);
    state.selected = id; eng.select(id); eng.focusPoint = o.card === false ? eng.focusPoint : null;
    history.replaceState(null, '', '#b=' + id);
    if (o.card !== false) { pushRecent(id); state.dirOpen = false; renderDetail(); showDetail(true); }
    updateInsets();
    renderList();
    if (o.fly !== false && !state.walking) { const tg = { x: b.x, y: b.y, zoom: o.zoom || eng.zoomFor(b), tilt: Math.max(eng.cam.tilt, 45) }; if (o.yaw !== undefined) tg.yaw = o.yaw; eng.flyTo(tg, o.dur || 1000); }
  }
  function deselect(back = true) {
    if (!state.selected) return;
    state.selected = null; eng.select(null); showDetail(false); history.replaceState(null, '', location.pathname + location.search);
    updateInsets(); renderList();
    if (back && state.prevCam && !state.walking) { eng.flyTo(state.prevCam, 1000); }
    state.prevCam = null;
  }
  function showDetail(on) {
    $('#detail').hidden = !on; document.body.classList.toggle('has-detail', on);
  }
  eng.on('click', (id, hit) => {
    closePop();
    if (hit && hit.facility) { toast(hit.facility.name); return; }
    if (id) selectBuilding(id); else if (state.tourOn) { /* ignore ground clicks during the tour */ } else deselect();
  });
  eng.on('hover', () => { });
  eng.on('camera', () => {
    $('#compassNeedle').style.transform = `rotate(${eng.cam.yaw}deg)`;
    $('#btn3dTxt').textContent = eng.cam.tilt < 10 ? '3D' : '2D';
    if (state.walking) { drawMini(); const onOP = (eng.walk.z || 0) > 8; if (onOP !== state.onOP) { state.onOP = onOP; if (onOP) toast('🌉 You are on the overpass — walk across, then take the stairs down'); } }
    updateProgress();
  });
  let lastScale = 0; eng.on('scale', px => { const w = Math.round(px); if (Math.abs(w - lastScale) > 1) { lastScale = w; $('#scaleLine').style.width = Math.max(30, Math.min(200, w)) + 'px'; } });

  /* ---------- detail card + full page ---------- */
  function photoHTML(b, big) {
    if (!b.photo) return `<div class="nophoto"><div><b>🏢</b>Photo coming soon<br><small>Add it to <code>assets/img/</code> and set <code>photo</code> in data.js</small></div></div>`;
    return `<img src="assets/img/${b.photo}" alt="${esc(b.name)}" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'nophoto',innerHTML:'<div><b>🏢</b>Photo not found</div>'}))">`;
  }
  function fromOptions(b) {
    return '<option value="gps:me"' + (state.from === 'gps' ? ' selected' : '') + '>📍 My live GPS location</option>' + (state.walking ? `<option value="pos:me"${state.from === 'me' ? ' selected' : ''}>📍 My location</option>` : '') + '<optgroup label="Gates">' + D.GATES.map(g => `<option value="gate:${g.id}"${state.from === g.id ? ' selected' : ''}>${esc(g.name)}</option>`).join('') + '</optgroup>' +
      '<optgroup label="Buildings">' + D.BUILDINGS.filter(x => x.id !== b.id).map(x => `<option value="b:${x.id}"${state.from === x.id ? ' selected' : ''}>${x.n}. ${esc(x.name)}</option>`).join('') + '</optgroup>';
  }
  function renderDetail() {
    const b = B(state.selected); if (!b) return; const cat = catOf(b.cat), fav = state.fav.includes(b.id);
    $('#detail').style.setProperty('--c', cat.color);
    $('#detail').innerHTML = `
      <div class="d-photo">${photoHTML(b)}<button class="d-close" id="dClose" aria-label="Close">✕</button><div class="d-num">${numEl(b)}</div></div>
      <div class="d-body">
        <h2>${esc(b.name)}</h2>
        <div class="d-meta"><span class="pill" style="--c:${cat.color}">${esc(cat.label)}</span><span>${b.floors} floor${b.floors > 1 ? 's' : ''}</span>${badge(b)}</div>
        <p>${esc(b.desc)}</p>
        <div class="d-sec">Offices inside</div><div class="tags">${b.offices.map(o => `<span class="tag">${esc(o)}</span>`).join('')}</div>
        <div class="d-sec">Rooms</div><div class="tags">${b.rooms.map(o => `<span class="tag room">${esc(o)}</span>`).join('')}</div>
        <div class="d-hours"><span>🕒 ${esc(b.hours.label)}</span>${badge(b)}</div>
        <div class="d-tip">💡 ${esc(b.tip)}</div>
        ${b.approx ? '<div class="approx">⚠ This building is not on the layout map — its position is approximate.</div>' : ''}
        ${state.dirOpen ? `<div class="d-dir"><label for="fromSel">From</label><select id="fromSel">${fromOptions(b)}</select></div>` : ''}
        <div class="d-actions">
          <button class="primary" id="dDir">🧭 ${state.dirOpen ? 'Update directions' : 'Get directions'}</button>
          <button class="ghost" id="dShare">🔗 Copy share link</button>
          <button class="ghost" id="dFull">📖 Full page</button>
          <button class="ghost" id="dFav">${fav ? '★ Saved' : '☆ Save'}</button>
        </div>
      </div>`;
    $('#dClose').onclick = () => deselect();
    $('#dDir').onclick = async () => { const first = !state.dirOpen; if (first) { if (state.walking) state.from = 'me'; state.dirOpen = true; } const sel = $('#fromSel'); let v = sel ? sel.value : null;
      if (first && !state.walking && await gpsStart()) state.from = 'gps'; if (first) { renderDetail(); v = $('#fromSel').value; } applyRoute(v); };
    if (state.dirOpen) $('#fromSel').onchange = e => applyRoute(e.target.value);
    $('#dShare').onclick = () => copyLink(b);
    $('#dFull').onclick = () => openFull(b);
    $('#dFav').onclick = () => toggleFav(b.id);
  }
  function shareURL(b) { return location.href.split('#')[0] + '#b=' + b.id; }
  function copyLink(b) {
    const url = shareURL(b);
    const done = () => toast('Link copied — it opens the map on ' + b.name);
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(url).then(done, fallback); else fallback();
    function fallback() { const t = document.createElement('textarea'); t.value = url; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); done(); } catch (e) { prompt('Copy this link:', url); } t.remove(); }
  }
  function openFull(b) {
    const cat = catOf(b.cat);
    $('#fullpageInner').innerHTML = `
      <button class="fp-x" id="fpClose" aria-label="Close">✕</button>
      <div class="fp-hero">${photoHTML(b, true)}<div class="shade"></div><div class="fp-title">${numEl(b)}<h2 style="display:inline">${esc(b.name)}</h2><div style="margin-top:8px;font-size:14px;opacity:.95">${esc(cat.label)} · ${b.floors} floor${b.floors > 1 ? 's' : ''} ${badge(b)}</div></div></div>
      <div class="fp-body">
        <div><div class="fp-card" style="border:0;padding:0"><h4>About this building</h4><p>${esc(b.desc)}</p></div>
          <div class="d-tip">💡 <b>Freshman tip:</b> ${esc(b.tip)}</div>
          ${b.photo2 ? `<div class="fp-gallery"><img src="assets/img/${b.photo}" alt=""><img src="assets/img/${b.photo2}" alt=""></div>` : ''}
          <div class="fp-actions" style="margin-top:16px"><button class="primary" id="fpDir">🧭 Get directions</button><button class="ghost" id="fpShare">🔗 Copy share link</button></div></div>
        <div><div class="fp-card"><h4>Offices inside</h4><ul>${b.offices.map(o => `<li>${esc(o)}</li>`).join('')}</ul></div>
          <div class="fp-card"><h4>Rooms</h4><ul>${b.rooms.map(o => `<li>${esc(o)}</li>`).join('')}</ul></div>
          <div class="fp-card"><h4>Office hours</h4><div>${esc(b.hours.label)}</div><div style="margin-top:6px">${badge(b)}</div></div></div>
      </div>`;
    $('#fullpage').hidden = false;
    $('#fpClose').onclick = closeFull; $('#fpShare').onclick = () => copyLink(b);
    $('#fpDir').onclick = () => { closeFull(); if (state.walking) state.from = 'me'; state.dirOpen = true; renderDetail(); applyRoute($('#fromSel').value); };
  }
  function closeFull() { $('#fullpage').hidden = true; }
  $('#fullpage').addEventListener('click', e => { if (e.target.id === 'fullpage') closeFull(); });

  /* ---------- wayfinding ---------- */
  function refOf(v) { const [t, id] = v.split(':'); return t === 'gate' ? { type: 'gate', id } : t === 'pos' ? { type: 'pos', id: 'me' } : t === 'gps' ? { type: 'gps', id: 'gps' } : { type: 'b', id }; }
  function nameOf(ref) { return ref.type === 'pos' ? 'Your location' : ref.type === 'gps' ? '📍 Your live location' : ref.type === 'gate' ? D.GATES.find(g => g.id === ref.id).name.replace(/ \(.*\)/, '') : B(ref.id).name; }
  function fmtTime(meters) {
    const sec = Math.round(meters / D.WALK_SPEED_M_PER_MIN * 60);
    if (sec < 60) return Math.max(1, sec) + ' sec';
    const min = Math.ceil(sec / 60); if (min < 60) return min + ' min';
    const h = Math.floor(min / 60), m = min % 60; return h + ' hr' + (m ? ' ' + m + ' min' : '');
  }
  const fmtDist = m => (m < 100 ? Math.max(1, Math.round(m)) : Math.round(m / 5) * 5) + ' m';
  function applyRoute(v, toId) {
    const b = B(toId || state.selected); if (!b) return;
    const from = refOf(v); state.from = from.id;
    if (from.type === 'gps' && !gps.pos) { toast('Still looking for your GPS location…'); return; }
    const r = eng.computeRoute(from, { type: 'b', id: b.id });
    if (!r) { toast('Sorry, no walking path found.'); return; }
    routeTo = b.id; eng.setRoute(r); hideArrival(); prog = { seg: 0, arrived: false, armed: false, shown: '', rr: performance.now(), steps: buildSteps(r, b) }; renderSteps(); hideTurn();
    $('#routeFrom').textContent = nameOf(from); $('#routeTo').textContent = b.name;
    $('#routeTime').textContent = '🚶 ' + fmtTime(r.meters); $('#routeDist').textContent = fmtDist(r.meters);
    $('#routeNote').textContent = r.usesOverpass ? 'Route crosses the main road using the overpass.' : '';
    $('#routeCard').hidden = false; updateInsets();
    if (!state.walking) eng.frameRoute(r.pts);
  }
  function clearRoute() { routeTo = null; prog.steps = []; eng.setRoute(null); hideArrival(); hideTurn(); $('#routeCard').hidden = true; updateInsets(); if (state.selected && !state.walking) { const b = B(state.selected); eng.flyTo({ x: b.x, y: b.y, zoom: eng.zoomFor(b) }, 900); } }

  /* live countdown while walking: remaining distance + time shrink as you move along the route, and an arrival message at the end */
  function updateProgress() {
    if (!state.walking || !eng.route || $('#routeCard').hidden || !routeTo || prog.arrived) return;
    const r = eng.route, w = eng.walk, b = B(routeTo), P = r.pts;
    let best = null;
    for (let i = Math.max(0, prog.seg - 1); i < P.length - 1; i++) {
      const a = P[i], c = P[i + 1], dx = c[0] - a[0], dy = c[1] - a[1], L2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((w.x - a[0]) * dx + (w.y - a[1]) * dy) / L2)), d = Math.hypot(w.x - (a[0] + dx * t), w.y - (a[1] + dy * t));
      if (!best || d < best.d) best = { i, t, d };
    }
    if (!best) return;
    // arrived? (close to the building's walls)
    const end = P[P.length - 1], dist = eng.rectDist(B_eng(b.id));
    if (dist > 25) prog.armed = true;                 // you have been away from the building, so reaching it now counts as arriving
    // wandered far off the path -> recompute from where you are
    const now = performance.now();
    if (best.d > 30 && now - prog.rr > 1500) { prog.rr = now; toast('Rerouting from your location…'); applyRoute('pos:me', routeTo); return; }
    prog.seg = best.i;
    const along = (r.cum ? r.cum[best.i] : 0) + best.t * Math.hypot(P[best.i + 1][0] - P[best.i][0], P[best.i + 1][1] - P[best.i][1]);
    updateTurn(along, b.name);
    let rem = 0; for (let i = best.i; i < P.length - 1; i++) { const l = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); rem += i === best.i ? l * (1 - best.t) : l; }
    rem += best.d;                                   // distance back onto the path
    if (prog.armed && (Math.hypot(w.x - end[0], w.y - end[1]) < 24 || (dist < 18 && rem * D.METERS_PER_UNIT < 16) || rem * D.METERS_PER_UNIT < 7)) { showArrival(b); return; }
    const meters = rem * D.METERS_PER_UNIT, txt = '🚶 ' + fmtTime(meters) + '|' + fmtDist(meters);
    if (txt !== prog.shown) { prog.shown = txt; const [t1, t2] = txt.split('|'); $('#routeTime').textContent = t1; $('#routeDist').textContent = t2 + ' left'; $('#routeNote').textContent = 'Follow the blue line to ' + b.name + '.'; }
  }

  /* ---------- turn-by-turn steps ---------- */
  function nearName(x, y) {                        // name of a building close to a point ("at the Library")
    let best = null, bd = 34;
    D.BUILDINGS.forEach(rb => { const e = eng.byId[rb.id]; if (!e) return; const dx = x - e.x, dy = y - e.y, u = dx * e.cs + dy * e.sn, v = -dx * e.sn + dy * e.cs, d = Math.hypot(Math.max(Math.abs(u) - e.w / 2, 0), Math.max(Math.abs(v) - e.h / 2, 0)); if (d < bd) { bd = d; best = rb; } });
    return best ? best.short : '';
  }
  function buildSteps(r, dest) {
    const P = r.pts, cum = [0]; for (let i = 1; i < P.length; i++) cum[i] = cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
    r.cum = cum;
    const steps = [], idx = [0]; for (let i = 1; i < P.length; i++) if (cum[i] - cum[idx[idx.length - 1]] > 0.8) idx.push(i);
    for (let k = 1; k < idx.length - 1; k++) {
      const i0 = idx[k - 1], i1 = idx[k], i2 = idx[k + 1], A = P[i0], Bp = P[i1], C = P[i2];
      const up = (Bp[2] || 0) > 0.5 && (A[2] || 0) < 0.5, down = (Bp[2] || 0) < 0.5 && (A[2] || 0) > 0.5;
      const near = nearName(Bp[0], Bp[1]);
      if ((C[2] || 0) > 0.5 && (Bp[2] || 0) < 0.5) { steps.push({ at: cum[i1], ico: '🪜', text: 'Take the stairs up to the overpass', sub: near ? 'near the ' + near : '' }); continue; }
      if (up) { steps.push({ at: cum[i1], ico: '🌉', text: 'Cross the main road using the overpass', sub: near ? 'near the ' + near : '' }); continue; }
      if (down) { steps.push({ at: cum[i1], ico: '⬇', text: 'Come down from the overpass', sub: near ? 'near the ' + near : '' }); continue; }
      if ((Bp[2] || 0) > 0.5 || Bp[3]) continue;     // on the deck / helper points around the stairs: no turn prompts
      const ax = Bp[0] - A[0], ay = Bp[1] - A[1], bx = C[0] - Bp[0], by = C[1] - Bp[1];
      const ang = Math.atan2(ax * by - ay * bx, ax * bx + ay * by) * 180 / Math.PI;   // + = right (map y points south)
      if (Math.abs(ang) < 28) continue;
      const side = ang > 0 ? 'right' : 'left', sharp = Math.abs(ang) > 110;
      steps.push({ at: cum[i1], ico: ang > 0 ? '↱' : '↰', text: (sharp ? 'Turn sharp ' : 'Turn ') + side, sub: near ? 'at the ' + near : '' });
    }
    const total = cum[P.length - 1], M = D.METERS_PER_UNIT;
    for (let k = steps.length - 1; k >= 0; k--) if (steps[k].at * M < 8 || (total - steps[k].at) * M < 8) steps.splice(k, 1);   // no tiny turns right after the start or right before the door
    steps.push({ at: cum[P.length - 1], ico: '🏁', text: 'Arrive at ' + dest.name, sub: '', last: true });
    return steps;
  }
  function renderSteps() {
    const el = $('#routeSteps'); if (!el) return; let prev = 0;
    el.innerHTML = prog.steps.map(st => { const d = (st.at - prev) * D.METERS_PER_UNIT; prev = st.at; return `<li><b>${esc(st.text)}</b>${st.sub ? ' ' + esc(st.sub) : ''} · ${fmtDist(d)}</li>`; }).join('');
  }
  function hideTurn() { const t = $('#turnBar'); if (t) t.hidden = true; }
  function updateTurn(along, destName) {
    const bar = $('#turnBar'), st = (prog.steps || []).find(x => x.at > along - 1);
    if (!st) { bar.hidden = true; return; }
    const m = Math.max(0, (st.at - along) * D.METERS_PER_UNIT), now = m <= 6 && !st.last;
    bar.hidden = false; bar.classList.toggle('now', now);
    $('#turnIco').textContent = st.ico;
    $('#turnText').textContent = st.last ? 'Your destination is ahead' : (now ? st.text + ' now' : st.text);
    $('#turnSub').textContent = st.last ? destName + ' · ' + fmtDist(m) : (now ? (st.sub || '') : 'in ' + fmtDist(m) + (st.sub ? ' · ' + st.sub : ''));
  }

  /* ---------- mini map (walk view) ---------- */
  function drawMini() {
    const cv = $('#miniMap'); if (!cv) return;
    if ($('#miniWrap').classList.contains('big')) { drawMiniFull(); return; }
    const ctx = cv.getContext('2d'), W = cv.width, w = eng.walk, big = false, R = 150, sc = W / 2 / R, night = document.body.classList.contains('night');
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = night ? '#232b44' : '#e9e3d0'; ctx.fillRect(0, 0, W, W);
    const hr = w.heading * Math.PI / 180;
    ctx.save(); ctx.translate(W / 2, W / 2); ctx.rotate(-hr); ctx.scale(sc, sc); ctx.translate(-w.x, -w.y);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const path = pts => { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); };
    D.ROADS.forEach(r => { ctx.strokeStyle = night ? '#4a5470' : '#8f979f'; ctx.lineWidth = r.w; path(r.pts); });
    D.WALKS.forEach(k => { ctx.strokeStyle = night ? '#6a7392' : '#f7f1da'; ctx.lineWidth = k.over ? 9 : 6; path(k.pts); });
    const dest = routeTo && eng.byId[routeTo];
    eng.buildings.forEach(b => { if (Math.abs(b.x - w.x) > R * 1.6 || Math.abs(b.y - w.y) > R * 1.6) return; const rb = B(b.id), isD = dest && b.id === dest.id;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.atan2(b.sn, b.cs)); ctx.fillStyle = rb ? catOf(rb.cat).color : '#a9a496'; ctx.globalAlpha = rb ? 0.85 : 0.6; ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
      if (isD) { ctx.globalAlpha = 1; ctx.strokeStyle = '#e53935'; ctx.lineWidth = 4 / sc * 1.4; ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h); } ctx.restore(); });
    D.GATES.forEach(g => { ctx.fillStyle = '#1b3f9b'; ctx.beginPath(); ctx.arc(g.x, g.y, 5, 0, 6.283); ctx.fill(); });
    if (eng.route) { ctx.strokeStyle = '#1a73e8'; ctx.lineWidth = 5; ctx.setLineDash([9, 6]); path(eng.route.pts); ctx.setLineDash([]); const e = eng.route.pts[eng.route.pts.length - 1]; ctx.fillStyle = '#e53935'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(e[0], e[1], 7, 0, 6.283); ctx.fill(); ctx.stroke(); }
    ctx.restore();
    // building numbers (kept upright)
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '700 ' + Math.round(W * 0.05) + 'px Inter,system-ui,sans-serif';
    D.BUILDINGS.forEach(b => { const dx = b.x - w.x, dy = b.y - w.y, x = W / 2 + sc * (dx * Math.cos(hr) + dy * Math.sin(hr)), y = W / 2 + sc * (-dx * Math.sin(hr) + dy * Math.cos(hr)); if (Math.hypot(x - W / 2, y - W / 2) > W / 2 - 14) return; ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 3; ctx.strokeText(b.n, x, y); ctx.fillText(b.n, x, y); });
    // you: arrow pointing up (the map turns with you)
    ctx.save(); ctx.translate(W / 2, W / 2); ctx.fillStyle = '#f5b800'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, -W * 0.055); ctx.lineTo(W * 0.04, W * 0.04); ctx.lineTo(0, W * 0.02); ctx.lineTo(-W * 0.04, W * 0.04); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  /* tap the mini map -> the WHOLE campus map appears at once (north up, every building number, gates, fence, your arrow); tap again to go back */
  const miniBox = { b: null };
  function miniBounds() {
    if (miniBox.b) return miniBox.b;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    (D.WALLS || []).forEach(w => w.forEach(p => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }));
    eng.buildings.forEach(b => { x0 = Math.min(x0, b.x - b.w / 2); x1 = Math.max(x1, b.x + b.w / 2); y0 = Math.min(y0, b.y - b.h / 2); y1 = Math.max(y1, b.y + b.h / 2); });
    const m = 26; return (miniBox.b = { x0: x0 - m, y0: y0 - m, x1: x1 + m, y1: y1 + m });
  }
  const miniView = { x: 0, y: 0, z: 1, fx: 0, fy: 0 };       // pan (map units) + zoom of the whole-map circle
  function layoutMini() {
    const wrap = $('#miniWrap'), cv = $('#miniMap'), st = wrap.style;
    if (!wrap.classList.contains('big')) { st.left = st.top = st.width = st.height = ''; cv.width = cv.height = 360; return; }
    const vw = innerWidth, vh = innerHeight, small = vw <= 820, D2 = small ? Math.round(Math.max(200, Math.min(vw - 20, 0.5 * vh, 340))) : Math.round(Math.max(250, Math.min(0.25 * vw, 0.5 * vh, 400)));
    st.left = (small ? 10 : 14) + 'px'; st.top = Math.round(Math.max(isLand() ? 56 : small ? 112 : 120, Math.min((vh - D2) / 2, vh - D2 - 14))) + 'px'; st.width = st.height = D2 + 'px';   // docked on the LEFT side, sized to fit phones
    const dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = cv.height = Math.round(D2 * dpr);
  }
  function drawMiniFull() {
    const cv = $('#miniMap'), ctx = cv.getContext('2d'), W = cv.width, H = cv.height, w = eng.walk, night = document.body.classList.contains('night'), b = miniBounds();
    const sc = Math.min(W / (b.x1 - b.x0), H / (b.y1 - b.y0)) * miniView.z, cx = (b.x0 + b.x1) / 2 - miniView.x, cy = (b.y0 + b.y1) / 2 - miniView.y;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = night ? '#232b44' : '#e9e3d0'; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(sc, sc); ctx.translate(-cx, -cy); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const path = pts => { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); };
    D.FIELDS.forEach(f => { ctx.beginPath(); f.pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fillStyle = night ? '#3a3f55' : '#d3c9b0'; ctx.fill(); });
    D.ROADS.forEach(r => { ctx.strokeStyle = night ? '#4a5470' : '#8f979f'; ctx.lineWidth = r.w; path(r.pts); });
    D.WALKS.forEach(k => { ctx.strokeStyle = night ? '#6a7392' : '#f7f1da'; ctx.lineWidth = k.over ? 9 : 6; path(k.pts); });
    const dest = routeTo && eng.byId[routeTo];
    eng.buildings.forEach(bd => { const rb = B(bd.id), isD = dest && bd.id === dest.id;
      ctx.save(); ctx.translate(bd.x, bd.y); ctx.rotate(Math.atan2(bd.sn, bd.cs)); ctx.fillStyle = rb ? catOf(rb.cat).color : '#a9a496'; ctx.globalAlpha = rb ? 0.9 : 0.6; ctx.fillRect(-bd.w / 2, -bd.h / 2, bd.w, bd.h);
      ctx.globalAlpha = 1; ctx.strokeStyle = isD ? '#e53935' : 'rgba(0,0,0,.35)'; ctx.lineWidth = (isD ? 3 : 1) / sc; ctx.strokeRect(-bd.w / 2, -bd.h / 2, bd.w, bd.h); ctx.restore(); });
    ctx.strokeStyle = '#c23a34'; ctx.lineWidth = 1.6 / sc; (D.WALLS || []).forEach(path);                                  // boundary fence
    D.GATES.forEach(g => { ctx.fillStyle = '#1b3f9b'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 / sc; ctx.beginPath(); ctx.arc(g.x, g.y, 7 / sc, 0, 6.283); ctx.fill(); ctx.stroke(); });
    if (eng.route) { ctx.strokeStyle = '#1a73e8'; ctx.lineWidth = 4 / sc; ctx.setLineDash([9 / sc, 6 / sc]); path(eng.route.pts); ctx.setLineDash([]); const e = eng.route.pts[eng.route.pts.length - 1]; ctx.fillStyle = '#e53935'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5 / sc; ctx.beginPath(); ctx.arc(e[0], e[1], 7 / sc, 0, 6.283); ctx.fill(); ctx.stroke(); }
    ctx.restore();
    const S = (x, y) => [W / 2 + (x - cx) * sc, H / 2 + (y - cy) * sc], fs = Math.max(9, Math.min(18, Math.round(W * 0.034 * Math.min(1.6, Math.max(0.8, miniView.z)))));
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '700 ' + fs + 'px Inter,system-ui,sans-serif';
    eng.buildings.forEach(bd => { const rb = B(bd.id); if (!rb || /_wing$/.test(bd.id)) return; const q = S(bd.x, bd.y); ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 3; ctx.strokeText(rb.n, q[0], q[1]); ctx.fillText(rb.n, q[0], q[1]); });
    ctx.font = '800 ' + Math.round(fs * 0.85) + 'px Inter,system-ui,sans-serif';
    D.GATES.forEach(g => { const q = S(g.x, g.y), t = g.name.split(' (')[0].toUpperCase(), off = g.y < 1000 * D.K ? 21 : -21; ctx.fillStyle = '#1b3f9b'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.strokeText(t, q[0], q[1] + off * fs / 14); ctx.fillText(t, q[0], q[1] + off * fs / 14); });
    const me = S(w.x, w.y), hr = w.heading * Math.PI / 180, u = fs * 1.15;                                                 // you: arrow pointing the way you face
    ctx.save(); ctx.translate(me[0], me[1]); ctx.rotate(hr); ctx.fillStyle = '#f5b800'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, -u); ctx.lineTo(u * 0.75, u * 0.8); ctx.lineTo(0, u * 0.4); ctx.lineTo(-u * 0.75, u * 0.8); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  function setMiniBig(on) { if (on) { miniView.x = miniView.y = 0; miniView.z = 1; } $('#miniWrap').classList.toggle('big', on); layoutMini(); drawMini(); }
  { const wrap = $('#miniWrap'); let drag = null, moved = false, ptrs = new Map(), pin = null;
    wrap.style.touchAction = 'none';
    wrap.addEventListener('pointerdown', e => {
      if (!wrap.classList.contains('big')) return; wrap.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      if (ptrs.size === 1) { drag = { x: e.clientX, y: e.clientY }; moved = false; } else if (ptrs.size === 2) { const [a, c] = [...ptrs.values()]; pin = { d: Math.hypot(a[0] - c[0], a[1] - c[1]), z: miniView.z }; moved = true; }
    });
    wrap.addEventListener('pointermove', e => {
      if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      if (ptrs.size === 2 && pin) { const [a, c] = [...ptrs.values()]; miniView.z = Math.max(1, Math.min(6, pin.z * Math.hypot(a[0] - c[0], a[1] - c[1]) / pin.d)); drawMini(); return; }
      if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!moved && Math.hypot(dx, dy) < 5) return; moved = true;
      const b = miniBounds(), css = wrap.clientWidth, sc = Math.min(css / (b.x1 - b.x0), css / (b.y1 - b.y0)) * miniView.z;       // CSS px per map unit
      miniView.x += dx / sc; miniView.y += dy / sc; drag = { x: e.clientX, y: e.clientY }; drawMini();
    });
    const up = e => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pin = null; if (!ptrs.size) drag = null; };
    wrap.addEventListener('pointerup', up); wrap.addEventListener('pointercancel', up);
    wrap.addEventListener('wheel', e => { if (!wrap.classList.contains('big')) return; e.preventDefault(); miniView.z = Math.max(1, Math.min(6, miniView.z * Math.exp(-e.deltaY * 0.0015))); drawMini(); }, { passive: false });
    wrap.onclick = () => { if (moved) { moved = false; return; } setMiniBig(!wrap.classList.contains('big')); };
  }
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#avatarMenu').hidden) $('#avatarMenu').hidden = true; if (e.key === 'Escape' && $('#miniWrap').classList.contains('big')) setMiniBig(false); });
  window.addEventListener('resize', () => { if ($('#miniWrap').classList.contains('big')) { layoutMini(); drawMini(); } });

  /* ---------- avatar picker ---------- */
  const SKINS = ['#fbe0c8', '#f2c9a0', '#dcaa7e', '#a8744b', '#6b4429'], SHIRTS = ['#22305c', '#1b3f9b', '#c62828', '#2e9e5b', '#f59e0b', '#8a4fd6', '#e85d9a', '#222b3a'];
  const HAIRS = { boy: [['short', 'Short'], ['quiff', 'Quiff'], ['curly', 'Curly']], girl: [['long', 'Long'], ['braids', 'Braids'], ['bun', 'Bun']] }, HAIRC = ['#2b1d14', '#5a3a1a', '#a0642a', '#d8b25a', '#7a3a1a', '#222222'];
  Object.assign(eng.avatar, store.get('avatar', {}), { faceImg: null });
  function useFacePic(url, save) { const im = new Image(); im.onload = () => { if (save) store.set('facePic', url); setAvatar({ faceImg: im }); }; im.src = url; }
  function loadFacePhoto(file) {
    const fr = new FileReader(); fr.onload = () => { const im = new Image(); im.onload = () => {
      const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), m = Math.min(im.width, im.height);
      x.drawImage(im, (im.width - m) / 2, (im.height - m) / 2, m, m, 0, 0, S, S); useFacePic(c.toDataURL('image/jpeg', 0.85), true); toast('Face photo added to your avatar'); }; im.src = fr.result; };
    fr.readAsDataURL(file);
  }
  { const fp = store.get('facePic', null); if (fp) useFacePic(fp, false); }
  function buildAvatarMenu() {
    const a = eng.avatar;
    const outs = (NEMSU.OUTFITS || []).map(([v, ic, l]) => `<button class="av-opt${(a.outfit || 'casual') === v ? ' on' : ''}" data-outfit="${v}">${ic} ${l}</button>`).join('');
    const isC = (a.outfit || 'casual') === 'casual';
    $('#avatarMenu').innerHTML = '<div class="av-head"><b>Avatar</b><button class="av-x" id="avExit" aria-label="Close avatar menu">✕ Exit</button></div>' + '<h5>Outfit / uniform</h5><div class="av-row">' + outs + '</div>' + (a.outfit === 'crim' ? `<div class="av-row"><button class="av-opt${a.cap !== false ? ' on' : ''}" data-cap="1">🧢 Cap ${a.cap !== false ? 'on' : 'off'}</button></div>` : '') + '<h5>Character</h5><div class="av-row">' + [['boy', '👦 Boy'], ['girl', '👧 Girl']].map(([v, l]) => `<button class="av-opt${a.gender === v ? ' on' : ''}" data-g="${v}">${l}</button>`).join('') + '</div>' +
      '<h5>Skin tone</h5><div class="av-row">' + SKINS.map(c => `<button class="av-sw${a.skin === c ? ' on' : ''}" data-skin="${c}" style="background:${c}" aria-label="Skin ${c}"></button>`).join('') + '</div>' +
      '<h5>Hair style</h5><div class="av-row">' + (HAIRS[a.gender] || HAIRS.boy).map(([v, l]) => `<button class="av-opt${a.hair === v ? ' on' : ''}" data-hair="${v}">${l}</button>`).join('') + '</div>' +
      '<h5>Hair color</h5><div class="av-row">' + HAIRC.map(c => `<button class="av-sw${a.hairColor === c ? ' on' : ''}" data-hc="${c}" style="background:${c}" aria-label="Hair ${c}"></button>`).join('') + '</div>' +
      (isC ? '<h5>Shirt color</h5><div class="av-row">' + SHIRTS.map(c => `<button class="av-sw${a.shirt === c ? ' on' : ''}" data-shirt="${c}" style="background:${c}" aria-label="Shirt ${c}"></button>`).join('') + '</div>' : '') +
      `<h5>Extras</h5><div class="av-row"><button class="av-opt${a.glasses ? ' on' : ''}" data-glasses="1">👓 Glasses</button><button class="av-opt${a.faceImg ? ' on' : ''}" id="avPhoto">📷 ${a.faceImg ? 'Change' : 'Use my'} face photo</button>${a.faceImg ? '<button class="av-opt" id="avPhotoX">✕ Remove photo</button>' : ''}</div><input type="file" id="avFile" accept="image/*" hidden>`;
    $('#avExit').onclick = () => { $('#avatarMenu').hidden = true; };
    $$('#avatarMenu [data-outfit]').forEach(el => el.onclick = () => setAvatar({ outfit: el.dataset.outfit }));
    $$('#avatarMenu [data-cap]').forEach(el => el.onclick = () => setAvatar({ cap: eng.avatar.cap === false }));
    $$('#avatarMenu [data-g]').forEach(el => el.onclick = () => setAvatar({ gender: el.dataset.g, hair: el.dataset.g === 'girl' ? 'long' : 'short' }));
    $$('#avatarMenu [data-hair]').forEach(el => el.onclick = () => setAvatar({ hair: el.dataset.hair }));
    $$('#avatarMenu [data-hc]').forEach(el => el.onclick = () => setAvatar({ hairColor: el.dataset.hc }));
    $$('#avatarMenu [data-glasses]').forEach(el => el.onclick = () => setAvatar({ glasses: !eng.avatar.glasses }));
    $('#avPhoto').onclick = () => $('#avFile').click();
    $('#avFile').onchange = e => { const f = e.target.files[0]; if (f) loadFacePhoto(f); };
    if ($('#avPhotoX')) $('#avPhotoX').onclick = () => { store.set('facePic', null); setAvatar({ faceImg: null }); };
    $$('#avatarMenu [data-skin]').forEach(el => el.onclick = () => setAvatar({ skin: el.dataset.skin }));
    $$('#avatarMenu [data-shirt]').forEach(el => el.onclick = () => setAvatar({ shirt: el.dataset.shirt }));
  }
  function setAvatar(o) { Object.assign(eng.avatar, o); store.set('avatar', Object.assign({}, eng.avatar, { faceImg: null })); buildAvatarMenu(); eng.walk.show = true; eng.dirty = true; if (!eng.walk.third) { setWalkCam(true); toast('Switched to 3rd person so you can see your avatar'); } }
  $('#avatarBtn').onclick = () => { const m = $('#avatarMenu'); m.hidden = !m.hidden; if (!m.hidden) buildAvatarMenu(); };
  eng.on('needThird', () => { setWalkCam(true); eng.walk.dist = 1.6; eng.dirty = true; toast('3rd person — keep zooming out to see more of the map'); });
  $('#imHere').onclick = () => { const b = B(routeTo); if (b) showArrival(b); };
  const B_eng = id => eng.byId[id];
  function hideArrival() { const el = $('#arriveCard'); if (el) el.hidden = true; }
  function showArrival(b) {
    prog.arrived = true; hideTurn();
    $('#routeTime').textContent = '🎉 Arrived'; $('#routeDist').textContent = ''; $('#routeNote').textContent = '';
    let el = $('#arriveCard');
    if (!el) { el = document.createElement('div'); el.id = 'arriveCard'; el.className = 'card arrive-card'; $('#stage').appendChild(el); }
    el.innerHTML = `<div class="arr-emoji">🎉</div><h3>Congratulations!</h3><p>You have arrived at<br><b>${esc(b.name)}</b></p><div class="arr-btns"><button class="primary" id="arrInfo">📖 About this building</button><button class="ghost" id="arrDone">✓ Done</button></div>`;
    el.hidden = false;
    $('#arrInfo').onclick = () => { hideArrival(); openFull(b); };
    $('#arrDone').onclick = () => { hideArrival(); clearRoute(); };
  }
  $('#clearRoute').onclick = clearRoute;

  /* ---------- guided tour ---------- */
  function resolveStep(s) {
    let t = s.target;
    if (s.type === 'department') t = store.get('dept', s.target);
    const g = D.GATES.find(g => g.id === t); if (g) return { gate: g };
    return { b: B(t) };
  }
  function buildTourList() {
    $('#tourList').innerHTML = D.TOUR.map((s, i) => `<li data-i="${i}"><span class="st">${i + 1}</span><div><b>${esc(s.title)}</b><small>${esc(s.tip)}</small></div></li>`).join('');
    $$('#tourList li').forEach(li => li.onclick = () => { startTour(+li.dataset.i); if (isMobile()) setSheet(PEEK); });
  }
  function startTour(i = 0) {
    if (state.walking) stopWalk(true);
    state.tourOn = true; document.body.classList.add('touring');
    if (state.selected) deselect(false);
    if (!state.prevCam) state.prevCam = Object.assign({}, eng.cam);
    showDetail(false); $('#routeCard').hidden = true; eng.setRoute(null);
    $('#tourCard').hidden = false; showStep(i);
  }
  function showStep(i) {
    state.tourI = i; const s = D.TOUR[i], n = D.TOUR.length, r = resolveStep(s);
    $('#tourStep').textContent = `Step ${i + 1} of ${n}`; $('#tourProg').style.width = ((i + 1) / n * 100) + '%';
    $('#tourTitle').textContent = s.title; $('#tourTip').textContent = s.tip;
    $('#tourBack').disabled = i === 0; $('#tourNext').textContent = i === n - 1 ? 'Finish ✓' : 'Next ›';
    const dep = s.type === 'department'; $('#tourDept').hidden = !dep;
    if (dep) {
      const cur = store.get('dept', s.target);
      $('#deptSelect').innerHTML = D.BUILDINGS.filter(b => b.cat === 'classes').map(b => `<option value="${b.id}"${b.id === cur ? ' selected' : ''}>${esc(b.name)}</option>`).join('');
      $('#deptSelect').onchange = e => { store.set('dept', e.target.value); showStep(i); };
    }
    updateInsets();
    if (r.gate) { state.selected = null; eng.select(null); eng.focusPoint = { x: r.gate.x, y: r.gate.y }; eng.flyTo({ x: r.gate.x, y: r.gate.y, zoom: s.zoom || 2.4, tilt: 50 }, 1000); renderList(); }
    else if (r.b) { eng.focusPoint = null; state.selected = r.b.id; eng.select(r.b.id); renderList(); eng.flyTo({ x: r.b.x, y: r.b.y, zoom: s.zoom || eng.zoomFor(r.b), tilt: 50 }, 1000); }
  }
  function endTour(silent) {
    state.tourOn = false; document.body.classList.remove('touring'); $('#tourCard').hidden = true; eng.focusPoint = null;
    state.selected = null; eng.select(null); updateInsets(); renderList();
    if (!silent && state.prevCam) eng.flyTo(state.prevCam, 1000); state.prevCam = null;
  }
  $('#tourNext').onclick = () => { if (state.tourI >= D.TOUR.length - 1) { endTour(); toast('Tour complete — welcome to NEMSU! 🎉'); } else showStep(state.tourI + 1); };
  $('#tourBack').onclick = () => state.tourI > 0 && showStep(state.tourI - 1);
  $('#tourSkip').onclick = () => endTour();
  $('#tourBtn').onclick = () => startTour(0);
  $('#startTour').onclick = () => { startTour(0); if (isMobile()) setSheet(PEEK); };

  /* ---------- search with aliases + live suggestions ---------- */
  const FAC_WORDS = { restroom: ['restroom', 'restrooms', 'cr', 'comfort room', 'toilet', 'bathroom'], canteen: ['canteen', 'cafeteria', 'food', 'eat', 'snack'], ramp: ['ramp', 'ramps', 'pwd', 'wheelchair', 'accessible'], waiting: ['waiting', 'waiting area', 'bench', 'sit', 'rest'] };
  function search(q) {
    q = q.trim().toLowerCase(); if (!q) return [];
    const out = [];
    D.BUILDINGS.forEach(b => {
      let best = 0, why = '';
      [[b.name, 60], [b.short, 70], ...b.aliases.map(a => [a, 90]), ...b.offices.map(o => [o, 55]), ...b.rooms.map(r => [r, 40])].forEach(([t, w]) => {
        const tl = t.toLowerCase(); let s = 0;
        if (tl === q) s = w + 30; else if (q.length <= 2) s = 0;
        else if (tl.startsWith(q)) s = w + 15; else if (tl.split(/[\s\-–/&(),]+/).some(x => x.startsWith(q))) s = w + 8; else if (tl.includes(q)) s = w;
        if (s > best) { best = s; why = t; }
      });
      if (best) out.push({ b, score: best, why });
    });
    out.sort((a, c) => c.score - a.score);
    if (!out.length && q.length >= 3) {          // typo-tolerant fallback ("libary", "regestrar", "admn")
      const lev = (a, b) => { const m = []; for (let i = 0; i <= a.length; i++) { m[i] = [i]; } for (let j = 1; j <= b.length; j++) m[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return m[a.length][b.length]; };
      const tol = q.length >= 6 ? 2 : 1;
      D.BUILDINGS.forEach(b => {
        let best = 99, why = '';
        [b.name, b.short, ...b.aliases, ...b.offices].forEach(t => { const tl = t.toLowerCase(); [tl, ...tl.split(/[\s\-–/&(),]+/)].forEach(wd => { if (Math.abs(wd.length - q.length) <= 2) { const d = lev(wd, q); if (d < best) { best = d; why = t; } } }); });
        if (best <= tol) out.push({ b, score: 50 - best * 10, why });
      });
      out.sort((a, c) => c.score - a.score);
    }
    const fac = D.FACILITY_TYPES.filter(f => (FAC_WORDS[f.id] || []).some(w => w === q || (q.length > 2 && w.startsWith(q)))).map(f => ({ fac: f, score: 200 }));
    return fac.concat(out).slice(0, 7);
  }
  let sgItems = [], sgActive = -1;
  function renderSuggest() {
    const q = $('#search').value; $('#searchClear').hidden = !q;
    sgItems = search(q); sgActive = sgItems.length ? 0 : -1;
    const box = $('#suggest'); if (!q.trim()) { box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = sgItems.map((r, i) => r.fac
      ? `<div class="sg${i === 0 ? ' active' : ''}" data-i="${i}" role="option"><span class="num" style="--c:${r.fac.color}">${r.fac.icon}</span><div><b>Show ${esc(r.fac.label)} on the map</b><small>Facility layer</small></div></div>`
      : `<div class="sg${i === 0 ? ' active' : ''}" data-i="${i}" role="option">${numEl(r.b)}<div><b>${esc(r.b.name)}</b><small>${r.why.toLowerCase() !== r.b.name.toLowerCase() ? `matches “${esc(r.why)}” · ` : ''}${esc(catOf(r.b.cat).label)}</small></div></div>`).join('') || '<div class="sg-empty">No match — try “registrar”, “library”, “gym”…</div>';
    $$('#suggest .sg').forEach(el => el.onmousedown = e => { e.preventDefault(); pickSuggest(+el.dataset.i); });
  }
  async function startDirections() {                       // after a search: open directions right away (from your location if walking, else from the last gate)
    if (!state.selected) return;
    state.from = state.walking ? 'me' : (state.from === 'me' || state.from === 'gps' ? 'gate1' : state.from);
    state.dirOpen = true;
    if (!state.walking && await gpsStart()) state.from = 'gps';
    if (state.walking) { applyRoute('pos:me'); if (isMobile()) { showDetail(false); updateInsets(); } return; }
    renderDetail(); const sel = $('#fromSel'); if (sel) applyRoute(sel.value);
  }
  function pickSuggest(i) {
    const r = sgItems[i]; if (!r) { if ($('#search').value.trim()) toast('No match for “' + $('#search').value.trim() + '” — try “registrar”, “library”, “gym”…'); return; }
    $('#suggest').hidden = true; $('#search').blur();
    if (r.fac) { setLayer(r.fac.id, true); const f = D.FACILITIES.find(f => f.type === r.fac.id); if (f) eng.flyToPoint(f.x, f.y, 2.2); toast(r.fac.label + ' shown on the map'); $('#search').value = ''; $('#searchClear').hidden = true; }
    else { selectBuilding(r.b.id); startDirections(); $('#search').value = r.b.name; $('#searchClear').hidden = false; }
    state.text = ''; renderList();
  }
  $('#search').addEventListener('input', () => { renderSuggest(); state.text = $('#search').value; renderList(); });
  $('#search').addEventListener('focus', renderSuggest);
  $('#search').addEventListener('blur', () => setTimeout(() => ($('#suggest').hidden = true), 120));
  $('#search').addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!sgItems.length) return; sgActive = (sgActive + (e.key === 'ArrowDown' ? 1 : -1) + sgItems.length) % sgItems.length; $$('#suggest .sg').forEach((el, i) => el.classList.toggle('active', i === sgActive)); }
    else if (e.key === 'Enter') { e.preventDefault(); pickSuggest(Math.max(0, sgActive)); }
    else if (e.key === 'Escape') { $('#suggest').hidden = true; $('#search').blur(); e.stopPropagation(); }
  });
  $('#searchClear').onclick = () => {           // X = clear the text, close suggestions, drop the search selection
    $('#search').value = ''; state.text = ''; $('#suggest').hidden = true; $('#searchClear').hidden = true;
    if (state.selected && !state.walking && !state.tourOn) deselect();
    renderList(); $('#search').blur();
  };
  $('#searchClear').addEventListener('mousedown', e => e.preventDefault());

  /* ---------- controls ---------- */
  $('#btnZoomIn').onclick = () => state.walking ? eng.walkZoom(1.3) : eng.flyTo({ zoom: eng.cam.zoom * 1.4 }, 350);
  $('#btnZoomOut').onclick = () => state.walking ? eng.walkZoom(1 / 1.3) : eng.flyTo({ zoom: eng.cam.zoom / 1.4 }, 350);
  $('#btnRotate').onclick = () => eng.flyTo({ yaw: eng.cam.yaw + 45 }, 600);
  $('#btnCompass').onclick = () => eng.flyTo({ yaw: 0 }, 600);
  $('#btn3d').onclick = () => state.walking ? toast('Exit walk view to switch to 2D') : eng.cam.tilt > 10 ? eng.flyTo({ tilt: 0, yaw: 0 }, 800) : eng.flyTo({ tilt: 52 }, 800);
  $('#btnReset').onclick = () => { if (state.walking) { eng.flyTo({ yaw: 0, tilt: 66 }, 600); return; } if (state.selected) { const b = B(state.selected); eng.flyTo({ x: b.x, y: b.y, zoom: eng.zoomFor(b), yaw: 0, tilt: 52 }, 900); } else eng.flyTo(D.DEFAULT_CAM, 1000); };
  $('#btnHome').onclick = () => { if (state.walking) stopWalk(false); if (state.tourOn) endTour(true); state.prevCam = null; if (state.selected) deselect(false); eng.flyTo(D.DEFAULT_CAM, 1100); };
  $('#btnNight').onclick = () => { const n = eng.nightT < 0.5; eng.nightT = n ? 1 : 0; document.body.classList.toggle('night', n); $('#btnNightIco').textContent = n ? '☀️' : '🌙'; store.set('night', n); eng.dirty = true; };
  function setLayer(id, on) { eng.layers[id] = on; eng.dirty = true; buildLayerMenu(); }
  function buildLayerMenu() {
    $('#layerMenu').innerHTML = '<h5>Facilities</h5>' + D.FACILITY_TYPES.map(f => `<label><input type="checkbox" data-l="${f.id}"${eng.layers[f.id] ? ' checked' : ''}> <span>${f.icon}</span> ${esc(f.label)}</label>`).join('');
    $$('#layerMenu input').forEach(i => i.onchange = () => { eng.layers[i.dataset.l] = i.checked; eng.dirty = true; });
  }
  $('#btnLayers').onclick = e => { e.stopPropagation(); const m = $('#layerMenu'); m.hidden = !m.hidden; $('#btnLayers').classList.toggle('on', !m.hidden); };
  function closePop() { $('#layerMenu').hidden = true; $('#btnLayers').classList.remove('on'); if (window.closeLoc) closeLoc(); }
  $('#layerMenu').onclick = e => e.stopPropagation();
  document.addEventListener('click', e => { if (!e.target.closest('.ctl-wrap')) closePop(); });
  $$('.tab').forEach(t => t.onclick = () => { $$('.tab').forEach(x => x.classList.toggle('active', x === t)); $$('.tabpanel').forEach(p => p.classList.toggle('active', p.id === 'tab-' + t.dataset.tab)); });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (!$('#fullpage').hidden) closeFull(); else if (state.tourOn) endTour(); else if (state.selected) deselect(); else if (state.walking) stopWalk(); }
    else if (document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'SELECT') {
      if (e.key === '+' || e.key === '=') $('#btnZoomIn').click(); else if (e.key === '-') $('#btnZoomOut').click();
      else if (state.walking) { /* keys used for walking */ } else if (e.key === 'ArrowRight' && state.tourOn) $('#tourNext').click(); else if (e.key === 'ArrowLeft' && state.tourOn) $('#tourBack').click();
    }
  });

  /* ---------- WALK VIEW (joystick) ---------- */
  function startWalk() {
    if (state.walking) return;
    if (state.tourOn) endTour(true); closeFull(); closePop();
    const g = D.GATES.find(g => g.id === 'gate1'); let sp;
    if (state.selected) { const b = B(state.selected); sp = eng.snap(b.x, b.y); } else sp = eng.snap(g.x, g.y + 12);   // just inside the main gate
    if (!state.prevCam) state.prevCam = Object.assign({}, eng.cam);
    if (isMobile()) showDetail(false);               // phones: the big building sheet would cover the whole walk view
    prog.arrived = false; prog.armed = false; prog.seg = 0; state.onOP = false; hideArrival(); state.walking = true; document.body.classList.add('walking'); $('#walkHud').hidden = false; $('#walkNear').hidden = true;
    let heading = state.selected ? 0 : 180; if (state.selected) { const b0 = B(state.selected); heading = Math.atan2(b0.x - sp.px, -(b0.y - sp.py)) * 180 / Math.PI; }
    if (eng.route && routeTo) {                      // active route: begin where the route begins, facing along it
      const P = eng.route.pts, p0 = P[0], p1 = P.find(q => Math.hypot(q[0] - p0[0], q[1] - p0[1]) > 3) || P[P.length - 1];
      sp = { px: p0[0], py: p0[1] }; heading = Math.atan2(p1[0] - p0[0], -(p1[1] - p0[1])) * 180 / Math.PI;
    }
    updateInsets(true); eng.startWalk(sp.px, sp.py, heading);
    setWalkCam(false);
    setTimeout(autoGps, 600);
    toast(isMobile() ? 'Use the joystick to walk · drag the screen to look around' : 'Walk view: W A S D to move · drag to look · click a building · V = camera');
  }
  function stopWalk(silent) {
    if (!state.walking) return;
    hideTurn(); $('#avatarMenu').hidden = true; setGpsWalk(false); eng.stopWalk(); state.walking = false; if ($('#miniWrap').classList.contains('big')) setMiniBig(false); eng.walk.third = false; document.body.classList.remove('walking', 'walk-third'); $('#walkHud').hidden = true;
    updateInsets();
    if (!silent) { if (state.selected) { const b = B(state.selected); eng.flyTo({ x: b.x, y: b.y, zoom: eng.zoomFor(b), tilt: 50 }, 1000); } else eng.flyTo(D.DEFAULT_CAM, 1100); state.prevCam = null; }
  }
  /* first person <-> third person camera */
  function setWalkCam(third) {
    if (third && !eng.walk.third) eng.walk.face = eng.walk.heading;
    eng.walk.third = !!third; document.body.classList.toggle('walk-third', !!third); eng.dirty = true;
    $('#walkView span').textContent = third ? '1st person' : '3rd person';
    $('#walkHint').textContent = third ? 'Joystick or W A S D = walk (camera-relative: S turns to face you) · Q E = rotate camera · drag = look · V = camera' : 'W A S D / arrows = move · Q E = turn · drag = look around · click a building to read about it · V = camera';
  }
  $('#walkView').onclick = () => setWalkCam(!eng.walk.third);
  $('#walkBtn').onclick = startWalk; $('#btnWalk').onclick = () => (state.walking ? stopWalk() : startWalk()); $('#walkExit').onclick = () => stopWalk();
  eng.on('near', id => { const b = id && B(id), el = $('#walkNear'); el.hidden = !b; if (b) { el.textContent = '📍 ' + b.name; el.dataset.id = id; } });
  $('#walkNear').onclick = e => selectBuilding(e.currentTarget.dataset.id);
  (function joystick() {
    const base = $('#joy'), th = $('#joyThumb'); let pid = null; let R = 54;
    const set = (x, y) => { th.style.transform = `translate(${x}px,${y}px)`; eng.walk.joy = { x: x / R, y: -y / R }; };
    const move = e => { const r = base.getBoundingClientRect(); R = Math.max(20, (r.width - th.offsetWidth) / 2); let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2); const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; } set(dx, dy); };
    base.addEventListener('pointerdown', e => { if (pid !== null) return; pid = e.pointerId; base.setPointerCapture(pid); move(e); e.preventDefault(); });
    base.addEventListener('pointermove', e => { if (e.pointerId === pid) move(e); });
    const end = e => { if (e.pointerId === pid) { pid = null; set(0, 0); } };
    base.addEventListener('pointerup', end); base.addEventListener('pointercancel', end);
  })();
  const KEYS = { w: 'up', arrowup: 'up', s: 'down', arrowdown: 'down', a: 'left', arrowleft: 'left', d: 'right', arrowright: 'right', q: 'tl', e: 'tr' };
  const keyHandler = v => e => { if (!state.walking || ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) return; const k = KEYS[e.key.toLowerCase()]; if (k) { eng.walk.keys[k] = v; e.preventDefault(); } else if (e.key.toLowerCase() === 'v' && v) setWalkCam(!eng.walk.third); };
  document.addEventListener('keydown', keyHandler(1)); document.addEventListener('keyup', keyHandler(0));


  /* ---------- live GPS ---------- */
  const gps = { pos: null, watch: null, cal: store.get('geo', []), at: 0 };
  const GEO = D.GEO || {}, MPU = 0.41;
  function localEN(lat, lng, o) { const kx = 111320 * Math.cos(o.lat * Math.PI / 180); return [(lng - o.lng) * kx / MPU, -(lat - o.lat) * 110574 / MPU]; }   // map-unit offset (east, south) from a reference point
  function gpsToMap(lat, lng) {
    const pts = gps.cal.slice(); if (!pts.length && GEO.anchor) pts.push(GEO.anchor); if (!pts.length) return null;
    const a = pts[0], z = localEN(lat, lng, a);
    if (pts.length >= 2) { const b = pts[1], zb = localEN(b.lat, b.lng, a), dz = [zb[0], zb[1]], dp = [b.x - a.x, b.y - a.y], d2 = dz[0] * dz[0] + dz[1] * dz[1];
      if (d2 > 25) { const re = (dp[0] * dz[0] + dp[1] * dz[1]) / d2, im = (dp[1] * dz[0] - dp[0] * dz[1]) / d2; return [a.x + z[0] * re - z[1] * im, a.y + z[0] * im + z[1] * re]; } }
    const r = (GEO.rot || 0) * Math.PI / 180; return [a.x + z[0] * Math.cos(r) - z[1] * Math.sin(r), a.y + z[0] * Math.sin(r) + z[1] * Math.cos(r)];
  }
  const onCampus = (x, y) => x > -250 && x < 2050 && y > -250 && y < 1050;
  function applyFix(p) {
    gps.raw = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }; gps.at = Date.now();
    const m = gpsToMap(gps.raw.lat, gps.raw.lng); if (!m) { gps.pos = null; eng.userPos = null; refreshLoc(); return; }
    gps.pos = { x: m[0], y: m[1], acc: Math.max(4, gps.raw.acc / MPU), on: onCampus(m[0], m[1]) }; eng.userPos = gps.pos; eng.dirty = true; syncGpsWalk(); refreshLoc();
  }
  function startWatch() { if (gps.watch != null || !navigator.geolocation) return; gps.watch = navigator.geolocation.watchPosition(applyFix, e => { gps.err = e; refreshLoc(); }, { enableHighAccuracy: true, maximumAge: 4000, timeout: 20000 }); }
  function ensureFix(ms) {
    return new Promise(res => {
      if (!navigator.geolocation) return res(false); startWatch();
      if (gps.raw && Date.now() - gps.at < 20000) return res(true);
      let done = false; const fin = ok => { if (!done) { done = true; res(ok); } };
      navigator.geolocation.getCurrentPosition(p => { applyFix(p); fin(true); }, e => { gps.err = e; fin(false); }, { enableHighAccuracy: true, timeout: ms, maximumAge: 10000 }); setTimeout(() => fin(!!gps.raw), ms + 500);
    });
  }
  async function gpsStart() {                                   // true = route can start from the live location
    if (!navigator.geolocation) { toast('This browser can’t share location — starting from the gate'); return false; }
    toast('📍 Finding your live location…');
    if (!await ensureFix(9000)) { toast(gps.err && gps.err.code === 1 ? 'Location is blocked — allow it in the browser to use GPS. Starting from the gate.' : 'Couldn’t get a GPS fix — starting from the gate.'); return false; }
    if (!gps.pos) { toast('Got your location — pick where you’re standing once so I can place you on the map'); openLoc(); return false; }
    if (!gps.pos.on) { toast('You’re not on campus yet — starting from the gate. Your blue dot is shown when you arrive.'); return false; }
    toast('📍 Starting from where you are'); return true;
  }
  function refreshLoc() {
    const m = $('#locMenu'); if (!m || m.hidden) return;
    const st = !gps.raw ? (gps.err ? '⚠️ ' + (gps.err.code === 1 ? 'Permission denied' : 'No signal yet') : '⏳ Waiting for GPS…') : !gps.pos ? '📡 GPS ok (±' + Math.round(gps.raw.acc) + ' m) — needs calibration' : gps.pos.on ? '✅ On campus (±' + Math.round(gps.raw.acc) + ' m)' : '🌍 You’re outside the campus';
    const opts = '<optgroup label="Gates">' + D.GATES.map(g => `<option value="g:${g.id}">${esc(g.name)}</option>`).join('') + '</optgroup><optgroup label="Buildings">' + D.BUILDINGS.map(b => `<option value="b:${b.id}">${b.n}. ${esc(b.name)}</option>`).join('') + '</optgroup>';
    m.innerHTML = `<h5>My location</h5><div class="loc-st">${st}</div><div class="loc-sub">Calibrate: I’m standing at…</div><select id="locAt">${opts}</select><div class="av-row" style="margin-top:8px"><button class="av-opt on" id="locSet">Set</button><button class="av-opt" id="locReset">Reset</button><button class="av-opt" id="locGo">Show me</button></div><div class="loc-sub">${gps.cal.length} calibration point${gps.cal.length === 1 ? '' : 's'} (2 gives best accuracy and orientation)</div>`;
    $('#locSet').onclick = () => { if (!gps.raw) { toast('No GPS fix yet'); return; } const v = $('#locAt').value.split(':'), o = v[0] === 'g' ? D.GATES.find(g => g.id === v[1]) : B(v[1]);
      gps.cal.push({ lat: gps.raw.lat, lng: gps.raw.lng, x: o.x, y: o.y }); gps.cal = gps.cal.slice(-2); store.set('geo', gps.cal); applyFix({ coords: { latitude: gps.raw.lat, longitude: gps.raw.lng, accuracy: gps.raw.acc } }); toast('Calibrated'); if (routeTo && state.dirOpen) { state.from = 'gps'; applyRoute('gps:me', routeTo); } };
    $('#locReset').onclick = () => { gps.cal = []; store.set('geo', []); gps.pos = null; eng.userPos = null; eng.dirty = true; refreshLoc(); };
    $('#locGo').onclick = () => { if (gps.pos) eng.flyToPoint(gps.pos.x, gps.pos.y, 2.4); else toast('No position on the map yet'); };
  }
  async function autoGps() {                    // entering Walk view: go straight to your real position when we can place you on the map
    if (!state.walking || gpsWalkOn || !navigator.geolocation) return;
    if (!await ensureFix(8000) || !state.walking) { if (state.walking) toast('📡 No GPS signal yet — tap 📡 to try again'); return; }
    if (!gps.pos) { toast('📍 Got your GPS — tell me where you’re standing once so I can place you'); openLoc(); return; }
    if (!gps.pos.on) { toast('📡 You’re not on campus, so GPS walk stays off. Tap 📡 when you arrive.'); return; }
    setGpsWalk(true); eng.walk.x = gps.pos.x; eng.walk.y = gps.pos.y; syncGpsWalk(); toast('📡 Located you — your avatar follows your real position');
  }
  let gpsWalkOn = false;
  function syncGpsWalk() { if (gpsWalkOn && state.walking && gps.pos && gps.pos.on) { eng.walk.gps = { x: gps.pos.x, y: gps.pos.y }; eng.dirty = true; } }
  function setGpsWalk(on) { gpsWalkOn = on; if (!on) eng.walk.gps = null; $('#gpsWalk span').textContent = on ? 'GPS walk: ON' : 'GPS walk: off'; $('#gpsWalk').classList.toggle('on', on); }
  $('#gpsWalk').onclick = async () => {
    if (gpsWalkOn) { setGpsWalk(false); toast('GPS walk off — use the joystick / WASD again'); return; }
    toast('📡 Looking for your GPS position…');
    if (!await ensureFix(9000)) { toast('No GPS signal — allow location and try outside'); return; }
    if (!gps.pos) { toast('Calibrate first: tap 📍 and pick where you’re standing'); openLoc(); return; }
    if (!gps.pos.on) { toast('You’re not on campus, so your avatar stays here'); return; }
    setGpsWalk(true); eng.walk.x = gps.pos.x; eng.walk.y = gps.pos.y; syncGpsWalk(); toast('📡 Your avatar now follows your real position. Walk to move it.');
  };
  function openLoc() { const m = $('#locMenu'); m.hidden = false; $('#btnLocate').classList.add('on'); refreshLoc(); ensureFix(9000).then(refreshLoc); }
  window.closeLoc = () => { const m = $('#locMenu'); if (m) m.hidden = true; $('#btnLocate') && $('#btnLocate').classList.remove('on'); };
  $('#btnLocate').onclick = e => { e.stopPropagation(); $('#locMenu').hidden ? openLoc() : closeLoc(); };
  $('#locMenu').onclick = e => e.stopPropagation();
  if (store.get('geo', []).length || GEO.anchor) { if (navigator.permissions && navigator.permissions.query) navigator.permissions.query({ name: 'geolocation' }).then(r => { if (r.state === 'granted') startWatch(); }).catch(() => {}); }

  /* ---------- mobile bottom sheet (draggable) ---------- */
  const PEEK = 96; let HALF = Math.round(innerHeight * 0.46), FULL = Math.round(innerHeight * 0.86);
  function setSheet(h) { document.documentElement.style.setProperty('--sheet-h', Math.round(h) + 'px'); updateInsets(); }
  (function sheet() {
    const sb = $('#sidebar'); let drag = null;
    const start = e => { if (!isMobile()) return; if (e.target.closest('.tabpanel') && e.currentTarget !== $('#sheetHandle')) return; drag = { y: e.clientY, h: sb.getBoundingClientRect().height, t: performance.now(), y0: e.clientY }; sb.classList.add('dragging'); e.currentTarget.setPointerCapture(e.pointerId); };
    const move = e => { if (!drag) return; const h = Math.max(PEEK, Math.min(FULL, drag.h + (drag.y - e.clientY))); setSheet(h); };
    const end = e => { if (!drag) return; sb.classList.remove('dragging'); const h = sb.getBoundingClientRect().height, v = (drag.y0 - e.clientY) / (performance.now() - drag.t); const pts = [PEEK, HALF, FULL]; let t = pts.reduce((a, b) => Math.abs(b - h) < Math.abs(a - h) ? b : a); if (Math.abs(v) > 0.5) t = v > 0 ? pts.find(p => p > h + 10) || FULL : [...pts].reverse().find(p => p < h - 10) || PEEK; setSheet(t); drag = null; };
    [$('#sheetHandle'), document.querySelector('.tabs')].forEach(el => { el.addEventListener('pointerdown', start); el.addEventListener('pointermove', move); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.style.touchAction = 'none'; });
    $('#searchWrap').addEventListener('focusin', () => { if (isMobile() && parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sheet-h')) > HALF) setSheet(HALF); });
    window.addEventListener('orientationchange', () => setTimeout(() => updateInsets(true), 250));
    window.addEventListener('resize', () => { HALF = Math.round(innerHeight * 0.46); FULL = Math.round(innerHeight * 0.86); updateInsets(true); });
    setSheet(isMobile() ? Math.round(innerHeight * 0.4) : HALF);
  })();

  /* ---------- welcome flash + intro drop ---------- */
  function buildWelcome() {
    const h = $('#welcomeText'), txt = 'WELCOME IN NEMSU CANTILAN CAMPUS';
    let i = 0;
    h.innerHTML = txt.split(' ').map(w => '<span class="w">' + w.split('').map(c => `<span style="animation-delay:${0.25 + (i++) * 0.045}s">${c}</span>`).join('') + '</span>').join(' ');
  }  function buildAsk() {   // the question types in letter by letter after the WELCOME title, then the Yes / No buttons pop in
    const a = $('#welcomeAsk'), txt = a.textContent; let i = 0; a.setAttribute('aria-label', txt);
    a.innerHTML = txt.split(' ').map(w => '<span class="w">' + w.split('').map(c => `<span style="animation-delay:${1.6 + (i++) * 0.035}s">${c}</span>`).join('') + '</span>').join(' ');
    $('.welcome-btns').style.animationDelay = (1.6 + i * 0.035 + 0.2) + 's';
  }

  let welcomeClosed = false;
  function closeWelcome() {
    if (welcomeClosed) return; welcomeClosed = true; $('#welcome').classList.add('hide');
    const hashB = (location.hash.match(/#b=([\w-]+)/) || [])[1];
    const t = hashB && B(hashB);
    if (t) {
      selectBuilding(hashB, { dur: 3000, yaw: 0 });
    } else eng.flyTo(D.DEFAULT_CAM, 3200, u => 1 - Math.pow(1 - u, 3)).then(() => { state.introDone = true; });
  }
  $('#welcomeYes').onclick = closeWelcome;
  $('#welcomeNo').onclick = () => {   // No = the site closes (browsers only let a script close a tab it opened itself, so a goodbye screen is shown as well)
    $('#welcome').classList.add('hide'); $('#bye').hidden = false; welcomeClosed = true;
    try { window.close(); } catch (e) {}
  };
  $('#byeBack').onclick = () => location.reload();
  document.addEventListener('keydown', e => { if (!welcomeClosed && e.key === 'Enter') closeWelcome(); });
  window.addEventListener('hashchange', () => { const m = location.hash.match(/#b=([\w-]+)/); if (m && B(m[1]) && state.selected !== m[1]) selectBuilding(m[1]); });

  /* ---------- hide / show the buildings list and the search bar ---------- */
  function setSidebar(hidden) { document.body.classList.toggle('sb-hidden', hidden); store.set('sbHidden', hidden); updateInsets(); }
  $('#sbToggle').onclick = () => setSidebar(!document.body.classList.contains('sb-hidden'));
  $('#searchToggle').onclick = () => { const h = document.body.classList.toggle('search-hidden'); store.set('searchHidden', h); if (!h) setTimeout(() => $('#search').focus(), 50); else $('#suggest').hidden = true; };
  if (store.get('sbHidden', false)) document.body.classList.add('sb-hidden');
  if (store.get('searchHidden', false)) document.body.classList.add('search-hidden');

  /* ---------- init ---------- */
  if (isMobile()) D.DEFAULT_CAM.zoom = 0.66;
  buildWelcome(); buildAsk(); buildChips(); buildLegend(); buildLayerMenu(); buildTourList(); renderList(); updateInsets(true);
  // start high above the campus, then "drop" in after the welcome box
  Object.assign(eng.cam, { x: 870, y: 335, yaw: -40, tilt: 8, zoom: 0.3 });
  if (store.get('night', false)) { eng.nightT = eng.night = 1; document.body.classList.add('night'); $('#btnNightIco').textContent = '☀️'; }
  eng.emit('camera');
  window.NEMSU_APP = { eng, selectBuilding, startTour, applyRoute };
})();
