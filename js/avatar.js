/* ============================================================================
   NEMSU avatar — realistic human figure (7.5-head proportions, soft shading, real clothes)
   Outfits: 'casual' · 'nemsu' (white uniform, plaid skirt/tie for girls, black slacks for boys) · 'crim' (Criminology blue uniform)
   The figure turns with its facing: back view, front view or side profile. Drawn by Engine.drawPlayer().
   ============================================================================ */
(function () {
  'use strict';
  const NEMSU = window.NEMSU = window.NEMSU || {};
  const TAU = Math.PI * 2, RAD = Math.PI / 180;

  function rgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 4 - 2), 16), parseInt(h.substr(4, 2), 16)]; }
  /* a > 0 lightens, a < 0 darkens (always give it a #hex colour) */
  function mix(h, a) { const c = rgb(h), t = a > 0 ? 255 : 0, k = Math.abs(a); return 'rgb(' + c.map(v => Math.round(v + (t - v) * k)).join(',') + ')'; }

  NEMSU.OUTFITS = [['casual', '👕', 'Casual'], ['nemsu', '🎓', 'NEMSU uniform'], ['crim', '👮', 'Criminology uniform']];

  function outfitOf(A, girl) {
    const o = A.outfit || 'casual';
    if (o === 'nemsu') return { id: o, top: '#f6f7fb', collar: true, skirt: girl, skirtPlaid: true, pants: girl ? null : '#17181c', shoe: '#101014', tie: girl ? 'plaid' : null, belt: girl ? null : '#111214', lanyard: '#2c6bd1', card: true };
    if (o === 'crim') return { id: o, top: '#2d62e2', collar: true, tie: 'black', pants: '#17181d', shoe: '#0d0d10', belt: '#0f1013', buckle: '#d6ab2a', epaulette: true, pockets: true, chestCard: true, cap: A.cap !== false };
    return { id: 'casual', top: A.shirt || '#1b3f9b', collar: false, skirt: girl, skirtCol: '#3e5b8c', pants: girl ? null : '#36517f', shoe: '#f2f2f2' };
  }

  NEMSU.drawAvatar = function (ctx) {
    const w = this.walk, A = this.avatar, girl = A.gender === 'girl', Z = w.z || 0, g = this.proj(w.x, w.y, Z), head = this.proj(w.x, w.y, Z + 7);
    const u = Math.max(2.5, (g[1] - head[1]) / 7) * 0.92;
    const sw = w.moving ? Math.sin(w.phase) : 0, bob = w.moving ? Math.abs(Math.cos(w.phase)) * 0.2 * u : 0;
    const phi = (w.face - w.heading) * RAD, cs = Math.cos(phi), sn = Math.sin(phi);          // cs > 0 facing away · cs < 0 facing the camera · sn > 0 facing screen-right
    const acs = Math.abs(cs), side = 1 - acs, d = sn >= 0 ? 1 : -1, back = cs >= 0.3, profile = !back && acs < 0.55;
    const O = outfitOf(A, girl), skin = A.skin || '#f2c9a0', hair = A.hairColor || '#2b1d14', style = A.hair || (girl ? 'long' : 'short');
    const olw = Math.max(0.8, 0.065 * u), EDGE = 'rgba(18,14,24,0.5)';
    const X = g[0] + (w.moving ? sw * 0.08 * u : 0), Y = g[1] - bob, yy = k => Y - k * u;
    const lg = (x1, y1, x2, y2, st) => { const gr = ctx.createLinearGradient(x1, y1, x2, y2); st.forEach(s => gr.addColorStop(s[0], s[1])); return gr; };
    const edge = () => { ctx.strokeStyle = EDGE; ctx.lineWidth = olw; ctx.lineJoin = 'round'; ctx.stroke(); };
    const poly = (pts, fill, st) => { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); if (st !== false) edge(); };
    const ell = (x, y, rx, ry, fill, st, rot) => { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot || 0, 0, TAU); ctx.fillStyle = fill; ctx.fill(); if (st) edge(); };
    const limb = (x1, y1, x2, y2, w1, w2, col) => {
      const dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, a = Math.atan2(ny, nx);
      ctx.beginPath(); ctx.moveTo(x1 + nx * w1 / 2, y1 + ny * w1 / 2); ctx.lineTo(x2 + nx * w2 / 2, y2 + ny * w2 / 2); ctx.arc(x2, y2, w2 / 2, a, a - Math.PI, true);
      ctx.lineTo(x1 - nx * w1 / 2, y1 - ny * w1 / 2); ctx.arc(x1, y1, w1 / 2, a + Math.PI, a, true); ctx.closePath();
      ctx.fillStyle = lg(x1 - nx * w1 / 2, y1 - ny * w1 / 2, x1 + nx * w1 / 2, y1 + ny * w1 / 2, [[0, mix(col, 0.14)], [0.5, col], [1, mix(col, -0.26)]]); ctx.fill(); edge();
    };
    const plaid = (x0, y0, x1, y1, base, dark, light, step) => {
      ctx.fillStyle = base; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      for (let x = x0; x < x1; x += step) { ctx.fillStyle = dark; ctx.globalAlpha = 0.5; ctx.fillRect(x, y0, step * 0.28, y1 - y0); ctx.fillStyle = light; ctx.globalAlpha = 0.45; ctx.fillRect(x + step * 0.55, y0, Math.max(0.5, step * 0.07), y1 - y0); }
      for (let y = y0; y < y1; y += step) { ctx.fillStyle = dark; ctx.globalAlpha = 0.5; ctx.fillRect(x0, y, x1 - x0, step * 0.28); ctx.fillStyle = light; ctx.globalAlpha = 0.45; ctx.fillRect(x0, y + step * 0.55, x1 - x0, Math.max(0.5, step * 0.07)); }
      ctx.globalAlpha = 1;
    };

    ctx.save(); ctx.lineCap = 'round';
    // facing marker + ground shadow
    const f = w.face * RAD, fa = this.proj(w.x + Math.sin(f) * 8, w.y - Math.cos(f) * 8, Z);
    ctx.fillStyle = 'rgba(245,184,0,0.9)'; ctx.beginPath(); ctx.arc(fa[0], fa[1], 3, 0, TAU); ctx.fill();
    const sh = ctx.createRadialGradient(g[0], g[1], 0, g[0], g[1], 2.4 * u); sh.addColorStop(0, 'rgba(0,0,0,0.38)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sh; ctx.beginPath(); ctx.ellipse(g[0], g[1], 2.4 * u, 0.9 * u, 0, 0, TAU); ctx.fill();

    // ---- body measures (in u): shoulder 6.75 · waist 5.0 · hip 4.15 · knee 2.2 · ankle 0.35 · head centre 7.7
    const gk = girl ? 0.9 : 1, shW = u * (0.5 + 0.55 * acs) * (girl ? 0.93 : 1), wW = u * (0.4 + 0.38 * acs) * gk, hW = u * (0.42 + 0.42 * acs) * (girl ? 1.04 : 1);
    const sY = yy(6.75), wY = yy(5.0), hY = yy(4.15);
    const hx0 = X + sn * 0.1 * u * (back ? 0 : 1), hy0 = yy(7.7), R = 0.5 * u * (0.92 + 0.12 * side), RY = 0.62 * u;
    const legCol = O.pants || skin;

    // ---- long / braided hair that hangs behind the shoulders
    const hairG = (x1, y1, x2, y2) => lg(x1, y1, x2, y2, [[0, mix(hair, 0.28)], [0.45, hair], [1, mix(hair, -0.25)]]);
    if ((style === 'long') && (back || profile)) { const bx = hx0 - (profile ? d * R * 0.55 : 0); ctx.beginPath(); ctx.moveTo(bx - R * 1.05, hy0); ctx.bezierCurveTo(bx - R * 1.3, yy(6.2), bx - shW * 0.8, yy(5.7), bx - shW * 0.55, yy(5.55)); ctx.lineTo(bx + shW * 0.55, yy(5.55)); ctx.bezierCurveTo(bx + shW * 0.8, yy(5.7), bx + R * 1.3, yy(6.2), bx + R * 1.05, hy0); ctx.closePath(); ctx.fillStyle = hairG(bx - R, hy0, bx + R, yy(5.5)); ctx.fill(); edge(); }

    // ---- legs
    const legs = [-1, 1].map(k => {
      const s2 = k < 0 ? sw : -sw, lift = Math.max(0, s2) * 0.5 * u, lx = X + k * hW * 0.52 * (0.35 + 0.65 * acs), kx = lx + s2 * 0.5 * u * sn, ky = yy(2.2) - lift * 0.55, fx = lx + s2 * 1.1 * u * sn, fy = yy(0.38) - lift;
      return { k, lx, kx, ky, fx, fy, lift, s2 };
    });
    const shoeAt = L => { const sx = L.fx + d * 0.3 * u * side, rx = u * (0.34 + 0.46 * side), sy = Y - 0.2 * u - L.lift;
      ctx.beginPath(); ctx.ellipse(sx, sy, rx, 0.27 * u, 0, 0, TAU); ctx.fillStyle = lg(sx, sy - 0.27 * u, sx, sy + 0.27 * u, [[0, mix(O.shoe, 0.28)], [0.55, O.shoe], [1, mix(O.shoe, -0.2)]]); ctx.fill(); edge();
      ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = Math.max(1, 0.1 * u); ctx.beginPath(); ctx.ellipse(sx, sy + 0.02 * u, rx * 0.98, 0.25 * u, 0, 0.25, Math.PI - 0.25); ctx.stroke(); };
    const skirtLen = O.skirt ? (O.skirtPlaid ? 2.65 : 3.1) : 0;
    legs.forEach(L => {
      const top = [L.lx, hY - 0.1 * u];
      if (O.pants) { limb(top[0], top[1], L.kx, L.ky, 0.86 * u, 0.62 * u, O.pants); limb(L.kx, L.ky, L.fx, L.fy + 0.1 * u, 0.62 * u, 0.5 * u, O.pants); }
      else { limb(top[0], top[1], L.kx, L.ky, 0.74 * u, 0.5 * u, skin); limb(L.kx, L.ky, L.fx, L.fy + 0.1 * u, 0.5 * u, 0.34 * u, skin); }
      shoeAt(L);
    });
    if (O.pants) poly([[X - hW, hY - 0.55 * u], [X + hW, hY - 0.55 * u], [X + hW * 0.97, hY + 0.45 * u], [X - hW * 0.97, hY + 0.45 * u]], lg(X - hW, 0, X + hW, 0, [[0, mix(O.pants, 0.1)], [0.5, O.pants], [1, mix(O.pants, -0.25)]]));

    // ---- far arm first when seen from the side
    const arm = k => {
      const s2 = k < 0 ? -sw : sw, ax = X + k * (shW - 0.2 * u), ay = yy(6.55);
      const ex = ax + k * 0.16 * u * acs + s2 * 0.5 * u * sn, ey = yy(5.25) - Math.max(0, -s2) * 0.15 * u;
      const wx = ex + k * 0.08 * u * acs + s2 * 0.8 * u * sn, wy = yy(4.0) - Math.max(0, -s2) * 0.45 * u;
      limb(ax, ay, ex, ey, 0.5 * u, 0.42 * u, skin); limb(ex, ey, wx, wy, 0.42 * u, 0.32 * u, skin);
      ell(wx, wy + 0.24 * u, 0.2 * u, 0.3 * u, lg(wx - 0.2 * u, 0, wx + 0.2 * u, 0, [[0, mix(skin, 0.1)], [1, mix(skin, -0.2)]]), true);
      const t = 0.58, sx2 = ax + (ex - ax) * t, sy2 = ay + (ey - ay) * t;                         // short sleeve
      limb(ax, ay, sx2, sy2, 0.6 * u, 0.54 * u, O.top);
      if (O.epaulette && false) return;
    };
    if (side > 0.6) arm(-1);

    // ---- torso (shirt / blouse)
    ctx.beginPath(); ctx.moveTo(X - shW, sY + 0.2 * u); ctx.quadraticCurveTo(X - shW, sY - 0.1 * u, X - shW * 0.78, sY - 0.12 * u); ctx.lineTo(X + shW * 0.78, sY - 0.12 * u); ctx.quadraticCurveTo(X + shW, sY - 0.1 * u, X + shW, sY + 0.2 * u);
    ctx.quadraticCurveTo(X + shW * 0.96, (sY + wY) / 2, X + wW, wY); ctx.lineTo(X + hW, hY + 0.12 * u); ctx.lineTo(X - hW, hY + 0.12 * u); ctx.lineTo(X - wW, wY); ctx.quadraticCurveTo(X - shW * 0.96, (sY + wY) / 2, X - shW, sY + 0.2 * u); ctx.closePath();
    ctx.fillStyle = lg(X - shW, 0, X + shW, 0, [[0, mix(O.top, -0.04)], [0.38, mix(O.top, 0.07)], [1, mix(O.top, -0.22)]]); ctx.fill(); edge();
    const front = !back && acs > 0.45;
    // skirt (over the blouse, under the belt line)
    if (O.skirt) {
      const hemY = yy(skirtLen), hemW = u * (0.55 + 0.6 * acs) * (O.skirtPlaid ? 1.05 : 0.95), sway = sw * 0.1 * u, wy2 = yy(5.1);
      ctx.save(); ctx.beginPath(); ctx.moveTo(X - wW * 1.02, wy2); ctx.lineTo(X + wW * 1.02, wy2); ctx.lineTo(X + hemW + sway, hemY); ctx.quadraticCurveTo(X + sway, hemY + 0.12 * u, X - hemW + sway, hemY); ctx.closePath(); ctx.clip();
      if (O.skirtPlaid) { plaid(X - hemW - 2, wy2, X + hemW + 2, hemY + 0.3 * u, '#6c768c', '#262f4d', '#cfd4df', Math.max(2, 0.42 * u)); } else { ctx.fillStyle = O.skirtCol; ctx.fillRect(X - hemW - 2, wy2, 2 * hemW + 4, hemY - wy2 + 0.3 * u); }
      for (let i = -3; i <= 3; i++) { ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = Math.max(0.7, 0.05 * u); ctx.beginPath(); ctx.moveTo(X + i * wW * 0.3, wy2); ctx.lineTo(X + i * hemW * 0.34 + sway, hemY); ctx.stroke(); }
      const sg = ctx.createLinearGradient(X - hemW, 0, X + hemW, 0); sg.addColorStop(0, 'rgba(255,255,255,0.12)'); sg.addColorStop(0.5, 'rgba(255,255,255,0)'); sg.addColorStop(1, 'rgba(0,0,0,0.3)'); ctx.fillStyle = sg; ctx.fillRect(X - hemW - 2, wy2, 2 * hemW + 4, hemY - wy2 + 0.3 * u);
      ctx.restore();
      ctx.beginPath(); ctx.moveTo(X - wW * 1.02, wy2); ctx.lineTo(X + wW * 1.02, wy2); ctx.lineTo(X + hemW + sway, hemY); ctx.quadraticCurveTo(X + sway, hemY + 0.12 * u, X - hemW + sway, hemY); ctx.closePath(); edge();
    }
    // belt
    if (O.belt) { ctx.fillStyle = O.belt; ctx.fillRect(X - wW * 1.02, wY - 0.05 * u, wW * 2.04, 0.26 * u); if (front) { ctx.fillStyle = O.buckle || '#9a9a9a'; ctx.fillRect(X - 0.2 * u, wY - 0.06 * u, 0.4 * u, 0.28 * u); ctx.fillStyle = O.belt; ctx.fillRect(X - 0.12 * u, wY + 0.02 * u, 0.24 * u, 0.12 * u); } }
    // collar + tie / back collar
    const nY = sY - 0.12 * u;
    if (front) {
      if (O.tie) {
        const tw = 0.3 * u, ty1 = sY + 0.18 * u, ty2 = wY - 0.35 * u;
        ctx.beginPath(); ctx.moveTo(X - tw * 0.4, nY + 0.12 * u); ctx.lineTo(X + tw * 0.4, nY + 0.12 * u); ctx.lineTo(X + tw * 0.62, ty1); ctx.lineTo(X + tw * 0.8, ty2); ctx.lineTo(X, ty2 + 0.28 * u); ctx.lineTo(X - tw * 0.8, ty2); ctx.lineTo(X - tw * 0.62, ty1); ctx.closePath();
        if (O.tie === 'plaid') { ctx.save(); ctx.clip(); plaid(X - tw, nY, X + tw, ty2 + 0.4 * u, '#5d6884', '#232b4a', '#d4d8e2', Math.max(1.6, 0.26 * u)); ctx.restore(); } else { ctx.fillStyle = lg(X - tw, 0, X + tw, 0, [[0, '#2b2c33'], [0.5, '#15151a'], [1, '#08080a']]); ctx.fill(); }
        edge();
      } else if (O.collar) { poly([[X - 0.1 * u, nY + 0.05 * u], [X, sY + 0.55 * u], [X + 0.1 * u, nY + 0.05 * u]], mix(skin, -0.1), false); }
      if (O.collar) { [-1, 1].forEach(k => poly([[X + k * 0.1 * u, nY], [X + k * 0.52 * u, nY - 0.08 * u], [X + k * 0.5 * u, sY + 0.42 * u], [X + k * 0.06 * u, sY + 0.22 * u]], mix(O.top, 0.1), true)); }
      if (O.collar) { ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = Math.max(0.7, 0.05 * u); ctx.beginPath(); ctx.moveTo(X, sY + 0.25 * u); ctx.lineTo(X, wY); ctx.stroke(); }   // button placket
      if (O.pockets) [-1, 1].forEach(k => { const px = X + k * 0.58 * u, py = yy(6.15); ctx.fillStyle = mix(O.top, -0.12); ctx.fillRect(px - 0.24 * u, py, 0.48 * u, 0.52 * u); ctx.strokeStyle = EDGE; ctx.lineWidth = olw; ctx.strokeRect(px - 0.24 * u, py, 0.48 * u, 0.52 * u); ctx.fillStyle = mix(O.top, -0.28); ctx.fillRect(px - 0.24 * u, py, 0.48 * u, 0.16 * u); if (k > 0 && O.chestCard) { const cw = 0.34 * u, ch2 = 0.52 * u, cx2 = px - cw / 2, cy2 = py - 0.06 * u; ctx.fillStyle = '#f7f9fc'; ctx.fillRect(cx2, cy2, cw, ch2); ctx.strokeStyle = EDGE; ctx.lineWidth = olw; ctx.strokeRect(cx2, cy2, cw, ch2); ctx.fillStyle = '#2c6bd1'; ctx.fillRect(cx2, cy2, cw, 0.1 * u); ctx.fillStyle = '#9fb3d6'; ctx.fillRect(cx2 + cw * 0.22, cy2 + 0.16 * u, cw * 0.56, 0.2 * u); ctx.fillStyle = '#9aa0aa'; ctx.fillRect(px - 0.06 * u, cy2 - 0.05 * u, 0.12 * u, 0.09 * u); } else if (k < 0) { ctx.fillStyle = '#f2f2f2'; ctx.fillRect(px - 0.15 * u, py + 0.24 * u, 0.3 * u, 0.1 * u); } });
    } else if (O.collar) { ctx.fillStyle = mix(O.top, 0.1); ctx.fillRect(X - 0.36 * u, nY - 0.05 * u, 0.72 * u, 0.2 * u); }
    if (O.epaulette && acs > 0.3) [-1, 1].forEach(k => { const ex0 = X + k * (shW - 0.34 * u); ctx.save(); ctx.translate(ex0, sY - 0.02 * u); ctx.rotate(k * 0.16); ctx.fillStyle = '#1b2a55'; ctx.fillRect(-0.3 * u, -0.1 * u, 0.6 * u, 0.28 * u); ctx.strokeStyle = EDGE; ctx.lineWidth = olw; ctx.strokeRect(-0.3 * u, -0.1 * u, 0.6 * u, 0.28 * u); ctx.fillStyle = '#f1f1f1'; ctx.fillRect(-0.18 * u, -0.04 * u, 0.36 * u, 0.04 * u); ctx.fillRect(-0.18 * u, 0.06 * u, 0.36 * u, 0.04 * u); ctx.restore(); });
    // ID lace + card
    if (O.card) {
      ctx.strokeStyle = O.lanyard; ctx.lineWidth = Math.max(1, 0.07 * u); const cy0 = yy(5.2);
      ctx.beginPath(); ctx.moveTo(X - 0.3 * u, nY + 0.05 * u); ctx.lineTo(X + 0.05 * u * (front ? 1 : 0), front ? cy0 : sY + 0.6 * u); ctx.moveTo(X + 0.3 * u, nY + 0.05 * u); ctx.lineTo(X + 0.05 * u, front ? cy0 : sY + 0.6 * u); ctx.stroke();
      if (front) { const cx0 = X + 0.05 * u, cw = 0.5 * u * (0.5 + 0.5 * acs), chh = 0.78 * u; ctx.fillStyle = '#f7f9fc'; ctx.fillRect(cx0 - cw / 2, cy0, cw, chh); ctx.strokeStyle = EDGE; ctx.lineWidth = olw; ctx.strokeRect(cx0 - cw / 2, cy0, cw, chh); ctx.fillStyle = '#2c6bd1'; ctx.fillRect(cx0 - cw / 2, cy0, cw, 0.16 * u); ctx.fillStyle = '#9fb3d6'; ctx.fillRect(cx0 - cw * 0.3, cy0 + 0.24 * u, cw * 0.6, 0.3 * u); }
    }
    // soft body shading (chest highlight, bust for girls)
    if (front) { ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.beginPath(); ctx.ellipse(X - shW * 0.35, yy(6.0), shW * 0.3, 0.45 * u, -0.3, 0, TAU); ctx.fill(); }
    if (side <= 0.6) { arm(-1); }
    arm(1);

    // ---- neck
    const nk = lg(X - 0.25 * u, 0, X + 0.25 * u, 0, [[0, mix(skin, 0.05)], [1, mix(skin, -0.22)]]);
    if (!back || true) { ctx.fillStyle = nk; ctx.fillRect(X - 0.24 * u, yy(7.2), 0.48 * u, 0.55 * u); }
    if (front && !profile) { ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(X, yy(6.98), 0.28 * u, 0.16 * u, 0, 0, TAU); ctx.fill(); }
    // re-draw collar flaps over the neck so they sit on top of it
    if (front && O.collar) [-1, 1].forEach(k => poly([[X + k * 0.12 * u, nY + 0.02 * u], [X + k * 0.5 * u, nY - 0.05 * u], [X + k * 0.48 * u, sY + 0.4 * u], [X + k * 0.08 * u, sY + 0.2 * u]], mix(O.top, 0.1), true));
    if (O.tie && front) { ctx.fillStyle = O.tie === 'plaid' ? '#4a5470' : '#111'; ctx.beginPath(); ctx.moveTo(X - 0.15 * u, sY + 0.02 * u); ctx.lineTo(X + 0.15 * u, sY + 0.02 * u); ctx.lineTo(X + 0.11 * u, sY + 0.28 * u); ctx.lineTo(X - 0.11 * u, sY + 0.28 * u); ctx.closePath(); ctx.fill(); edge(); }

    // ---- head
    const headPath = (cx, cy, rx, ry) => { ctx.beginPath(); ctx.moveTo(cx - rx, cy - 0.04 * u); ctx.ellipse(cx, cy - 0.04 * u, rx, ry * 0.98, 0, Math.PI, TAU); ctx.bezierCurveTo(cx + rx, cy + ry * 0.5, cx + rx * 0.58, cy + ry * 1.0, cx, cy + ry * 1.04); ctx.bezierCurveTo(cx - rx * 0.58, cy + ry * 1.0, cx - rx, cy + ry * 0.5, cx - rx, cy - 0.04 * u); ctx.closePath(); };
    const skinG = (cx, cy, rx, ry) => { const gr = ctx.createRadialGradient(cx - rx * 0.35, cy - ry * 0.35, rx * 0.1, cx, cy, ry * 1.2); gr.addColorStop(0, mix(skin, 0.16)); gr.addColorStop(0.6, skin); gr.addColorStop(1, mix(skin, -0.22)); return gr; };
    const capDraw = (hcx, hcy, rx, ry, face) => {                                       // Criminology cap
      const boy = !girl, crown = boy ? '#2a3860' : '#14161d', band = boy ? '#c23a32' : '#0b0c10', cw = rx * (1.12 + 0.12 * acs), ct = hcy - ry * 1.3, cb = hcy - ry * 0.52;
      ctx.beginPath(); ctx.moveTo(hcx - cw, cb); ctx.bezierCurveTo(hcx - cw * 1.08, ct + ry * 0.3, hcx - cw * 0.7, ct - 0.1 * u, hcx, ct - (boy ? 0.12 : 0.02) * u); ctx.bezierCurveTo(hcx + cw * 0.7, ct - 0.1 * u, hcx + cw * 1.08, ct + ry * 0.3, hcx + cw, cb); ctx.closePath();
      ctx.fillStyle = lg(hcx - cw, 0, hcx + cw, 0, [[0, mix(crown, 0.18)], [0.5, crown], [1, mix(crown, -0.3)]]); ctx.fill(); edge();
      ctx.fillStyle = band; ctx.fillRect(hcx - cw * 1.02, cb - 0.2 * u, cw * 2.04, 0.22 * u); ctx.strokeStyle = EDGE; ctx.lineWidth = olw; ctx.strokeRect(hcx - cw * 1.02, cb - 0.2 * u, cw * 2.04, 0.22 * u);
      if (!back) { const vx = profile ? hcx + d * rx * 0.85 : hcx, vw = profile ? rx * 0.75 : cw * 0.95; ctx.beginPath(); ctx.ellipse(vx, cb + 0.02 * u, vw, 0.13 * u, 0, 0, TAU); ctx.fillStyle = lg(0, cb - 0.1 * u, 0, cb + 0.15 * u, [[0, '#3a3b44'], [1, '#07070a']]); ctx.fill(); edge();
        if (!profile) { ell(hcx, cb - 0.1 * u, 0.13 * u, 0.13 * u, '#d6ab2a', true); } else { ell(hcx + d * rx * 0.2, cb - 0.1 * u, 0.1 * u, 0.1 * u, '#d6ab2a', true); } }
    };
    const strands = (clipFn, cx, cy, rx, ry) => { ctx.save(); clipFn(); ctx.clip(); ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = Math.max(0.6, 0.035 * u);
      for (let i = -4; i <= 4; i++) { ctx.beginPath(); ctx.moveTo(cx + i * rx * 0.1, cy - ry * 1.25); ctx.quadraticCurveTo(cx + i * rx * 0.26 + d * rx * 0.1, cy - ry * 0.5, cx + i * rx * 0.34, cy + ry * 0.1); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(0,0,0,0.18)'; for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(cx + i * rx * 0.14 + rx * 0.05, cy - ry * 1.2); ctx.quadraticCurveTo(cx + i * rx * 0.3, cy - ry * 0.55, cx + i * rx * 0.4, cy); ctx.stroke(); } ctx.restore(); };
    const braidsOrBun = (hcx, hcy, front0) => {
      if (style === 'bun') { const bx = hcx - (profile ? d * R * 0.45 : 0), by = hcy - RY * 1.2; ell(bx, by, 0.32 * u, 0.28 * u, hairG(bx - 0.3 * u, by - 0.3 * u, bx + 0.3 * u, by + 0.3 * u), true); }
      if (style === 'braids') [-1, 1].forEach(k => { if (profile && k !== -d) return; const bx = hcx + k * (profile ? R * 0.7 : (front0 ? R * 1.05 + 0.05 * u : R * 1.0)), y0 = front0 && !profile ? yy(7.0) : yy(7.0); for (let i = 0; i < 6; i++) ell(bx + (profile ? -d * 0.05 * u * i : k * 0.04 * u * i), y0 + i * 0.36 * u, 0.2 * u - i * 0.012 * u, 0.2 * u, i % 2 ? mix(hair, 0.1) : hair, true); ell(bx, y0 + 6 * 0.36 * u, 0.13 * u, 0.12 * u, '#ff7eb3', true); });
    };

    if (back) {                                                                           // ===== BACK VIEW: all hair
      const hp = () => headPath(hx0, hy0, R * 1.06, RY * 1.07);
      hp(); ctx.fillStyle = skinG(hx0, hy0, R, RY); ctx.fill();
      hp(); ctx.fillStyle = hairG(hx0 - R, hy0 - RY, hx0 + R, hy0 + RY); ctx.fill(); edge(); strands(hp, hx0, hy0, R, RY);
      if (style === 'curly') for (let a = 0; a < 9; a++) { const an = Math.PI * (1 + a / 8); ell(hx0 + Math.cos(an) * R * 1.0, hy0 - 0.04 * u + Math.sin(an) * RY * 0.98, 0.2 * u, 0.2 * u, hair, true); }
      braidsOrBun(hx0, hy0, false);
      if (O.cap) capDraw(hx0, hy0, R, RY);
    } else if (profile) {                                                                 // ===== SIDE PROFILE (drawn facing right, mirrored when facing left)
      ctx.save(); ctx.translate(hx0, hy0); ctx.scale(d, 1);
      const rx = R * 1.02;
      ell(rx * 0.98, 0.12 * u, 0.12 * u, 0.15 * u, mix(skin, -0.02), true);               // nose
      headPath(0, 0, rx, RY); ctx.fillStyle = skinG(0, 0, rx, RY); ctx.fill(); edge();
      ell(-rx * 0.12, 0.12 * u, 0.1 * u, 0.17 * u, mix(skin, -0.08), true);               // ear
      const ex = rx * 0.5, ey = 0.02 * u;
      ell(ex, ey, 0.11 * u, 0.06 * u, '#f6f6f6'); ell(ex + 0.03 * u, ey, 0.052 * u, 0.052 * u, '#3a2518'); ell(ex + 0.03 * u, ey, 0.022 * u, 0.022 * u, '#050505');
      ctx.strokeStyle = girl ? '#171216' : mix(hair, -0.2); ctx.lineWidth = Math.max(0.9, (girl ? 0.06 : 0.045) * u); ctx.beginPath(); ctx.arc(ex, ey, 0.12 * u, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
      ctx.strokeStyle = mix(hair, -0.1); ctx.lineWidth = Math.max(1, 0.06 * u); ctx.beginPath(); ctx.moveTo(ex - 0.13 * u, ey - 0.17 * u); ctx.lineTo(ex + 0.16 * u, ey - 0.15 * u); ctx.stroke();
      ctx.strokeStyle = girl ? '#b24f66' : '#a8594f'; ctx.lineWidth = Math.max(1, 0.06 * u); ctx.beginPath(); ctx.moveTo(rx * 0.78, 0.4 * u); ctx.lineTo(rx * 0.52, 0.42 * u); ctx.stroke();
      const hp = () => { ctx.beginPath(); ctx.ellipse(-rx * 0.1, -0.06 * u, rx * 1.06, RY * 1.04, 0, Math.PI * 0.92, TAU * 1.03); ctx.lineTo(rx * 0.86, -RY * 0.45); ctx.quadraticCurveTo(rx * 0.35, -RY * 0.72, -rx * 0.1, -RY * 0.18); ctx.lineTo(-rx * 0.5, RY * 0.35); ctx.closePath(); };
      hp(); ctx.fillStyle = hairG(-rx, -RY, rx, RY); ctx.fill(); edge(); strands(hp, -rx * 0.1, 0, rx, RY);
      if (style === 'quiff') ell(rx * 0.35, -RY * 0.98, 0.46 * u, 0.2 * u, hairG(0, -RY * 1.2, 0, -RY * 0.8), true, -0.2);
      if (style === 'curly') for (let a = 0; a < 7; a++) { const an = -0.25 - a * 0.45; ell(Math.cos(an) * rx * 1.0, Math.sin(an) * RY * 0.98, 0.2 * u, 0.2 * u, hair, true); }
      if (A.glasses) { ctx.strokeStyle = 'rgba(30,30,40,0.9)'; ctx.lineWidth = Math.max(0.9, 0.05 * u); ctx.fillStyle = 'rgba(190,225,255,0.2)'; ctx.beginPath(); ctx.arc(ex + 0.03 * u, ey, 0.17 * u, 0, TAU); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(ex - 0.14 * u, ey); ctx.lineTo(-rx * 0.1, ey - 0.02 * u); ctx.stroke(); }
      ctx.restore();
      braidsOrBun(hx0, hy0, false);
      if (O.cap) capDraw(hx0, hy0, R, RY);
    } else {                                                                              // ===== FRONT VIEW
      [-1, 1].forEach(k => { ell(hx0 + k * R * 0.99, hy0 + 0.1 * u, 0.1 * u, 0.17 * u, mix(skin, -0.06), true); ell(hx0 + k * R * 0.99, hy0 + 0.1 * u, 0.05 * u, 0.1 * u, mix(skin, -0.2)); });
      if (style === 'long') [-1, 1].forEach(k => { const lx0 = hx0 + k * R * 1.02; ctx.beginPath(); ctx.moveTo(lx0 - k * 0.15 * u, hy0 - 0.2 * u); ctx.bezierCurveTo(lx0 + k * 0.28 * u, hy0 + 0.2 * u, lx0 + k * 0.3 * u, yy(6.3), lx0 + k * 0.1 * u, yy(5.75)); ctx.lineTo(lx0 - k * 0.28 * u, yy(5.8)); ctx.bezierCurveTo(lx0 - k * 0.22 * u, yy(6.6), lx0 - k * 0.3 * u, hy0 + 0.3 * u, lx0 - k * 0.15 * u, hy0 - 0.2 * u); ctx.closePath(); ctx.fillStyle = hairG(lx0 - 0.3 * u, hy0, lx0 + 0.3 * u, yy(5.8)); ctx.fill(); edge(); });
      headPath(hx0, hy0, R, RY); ctx.fillStyle = skinG(hx0, hy0, R, RY); ctx.fill(); edge();
      if (A.faceImg && A.faceImg.complete && A.faceImg.naturalWidth) {                    // your own face picture
        ctx.save(); headPath(hx0, hy0, R, RY); ctx.clip(); const im = A.faceImg, m = Math.min(im.naturalWidth, im.naturalHeight); ctx.drawImage(im, (im.naturalWidth - m) / 2, (im.naturalHeight - m) / 2, m, m, hx0 - R, hy0 - RY, 2 * R, 2 * RY); ctx.restore(); headPath(hx0, hy0, R, RY); edge();
      } else {
        const ex0 = hx0 + sn * 0.12 * u, ey = hy0 + 0.04 * u, es = 0.22 * u;
        [-1, 1].forEach(k => {
          const x = ex0 + k * es;
          ctx.strokeStyle = mix(hair, -0.25); ctx.lineWidth = Math.max(1, (girl ? 0.055 : 0.07) * u); ctx.beginPath(); ctx.moveTo(x - 0.12 * u, ey - 0.15 * u + k * 0.01 * u); ctx.quadraticCurveTo(x, ey - 0.23 * u, x + 0.12 * u, ey - 0.13 * u - k * 0.01 * u); ctx.stroke();   // eyebrow
          ell(x, ey, 0.115 * u, 0.062 * u, '#f7f7f7'); ell(x + sn * 0.02 * u, ey, 0.055 * u, 0.055 * u, '#3a2518'); ell(x + sn * 0.02 * u, ey, 0.024 * u, 0.024 * u, '#050505'); ell(x + 0.02 * u, ey - 0.02 * u, 0.012 * u, 0.012 * u, '#fff');
          ctx.strokeStyle = girl ? '#171216' : '#2a1d1a'; ctx.lineWidth = Math.max(0.9, (girl ? 0.06 : 0.045) * u); ctx.beginPath(); ctx.arc(x, ey, 0.125 * u, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
          if (girl) ell(x, ey + 0.2 * u * 1.5, 0.11 * u, 0.06 * u, 'rgba(255,110,130,0.14)');
        });
        ctx.strokeStyle = 'rgba(120,70,50,0.35)'; ctx.lineWidth = Math.max(0.8, 0.05 * u); ctx.beginPath(); ctx.moveTo(ex0 + 0.03 * u, ey + 0.05 * u); ctx.quadraticCurveTo(ex0 + 0.07 * u, ey + 0.22 * u, ex0 - 0.02 * u, ey + 0.26 * u); ctx.stroke();   // nose
        ell(ex0 - 0.07 * u, ey + 0.27 * u, 0.04 * u, 0.025 * u, 'rgba(70,35,25,0.45)'); ell(ex0 + 0.05 * u, ey + 0.27 * u, 0.04 * u, 0.025 * u, 'rgba(70,35,25,0.45)');
        const my = ey + 0.46 * u; ell(ex0, my, 0.17 * u, 0.045 * u, girl ? '#c0566e' : '#b0645c'); ell(ex0, my + 0.05 * u, 0.13 * u, 0.04 * u, girl ? '#d46a82' : '#bf7468'); ctx.strokeStyle = 'rgba(60,20,20,0.5)'; ctx.lineWidth = Math.max(0.7, 0.03 * u); ctx.beginPath(); ctx.moveTo(ex0 - 0.16 * u, my); ctx.lineTo(ex0 + 0.16 * u, my); ctx.stroke();
        ell(ex0 - 0.3 * u, my - 0.15 * u, 0.12 * u, 0.07 * u, 'rgba(235,110,110,0.13)'); ell(ex0 + 0.3 * u, my - 0.15 * u, 0.12 * u, 0.07 * u, 'rgba(235,110,110,0.13)');
        if (A.glasses) { ctx.strokeStyle = 'rgba(30,30,40,0.92)'; ctx.lineWidth = Math.max(0.9, 0.05 * u); ctx.fillStyle = 'rgba(190,225,255,0.2)'; [-1, 1].forEach(k => { ctx.beginPath(); ctx.ellipse(ex0 + k * es, ey, 0.17 * u, 0.15 * u, 0, 0, TAU); ctx.fill(); ctx.stroke(); }); ctx.beginPath(); ctx.moveTo(ex0 - es + 0.17 * u, ey - 0.02 * u); ctx.lineTo(ex0 + es - 0.17 * u, ey - 0.02 * u); ctx.stroke(); }
      }
      // hair on top: cap + fringe
      const L = hx0 - R * 1.06, Rr = hx0 + R * 1.06, hl = hy0 - RY * (style === 'curly' ? 0.52 : 0.46);
      const hp = () => { ctx.beginPath(); ctx.ellipse(hx0, hy0 - 0.04 * u, R * 1.06, RY * 1.04, 0, Math.PI, TAU); ctx.lineTo(Rr, hy0 - 0.1 * u);
        if (style === 'short' || style === 'quiff') { ctx.quadraticCurveTo(hx0 + R * 0.75, hl + 0.06 * u, hx0 + R * 0.15 + sn * 0.1 * u, hl - 0.02 * u); ctx.quadraticCurveTo(hx0 - R * 0.5, hl + 0.05 * u, L, hy0 - 0.1 * u); }
        else if (style === 'curly') { ctx.lineTo(Rr - 0.05 * u, hl); ctx.lineTo(L + 0.05 * u, hl); }
        else { ctx.quadraticCurveTo(hx0 + R * 0.8, hl - 0.02 * u, hx0 + sn * 0.1 * u, hl - 0.08 * u); ctx.quadraticCurveTo(hx0 - R * 0.8, hl - 0.02 * u, L, hy0 - 0.1 * u); }
        ctx.closePath(); };
      hp(); ctx.fillStyle = hairG(hx0 - R, hy0 - RY, hx0 + R, hy0); ctx.fill(); edge(); strands(hp, hx0, hy0, R, RY);
      if (style === 'quiff') ell(hx0 + 0.05 * u, hy0 - RY * 1.05, R * 0.95, 0.24 * u, hairG(0, hy0 - RY * 1.3, 0, hy0 - RY * 0.9), true, -0.1);
      if (style === 'curly') for (let a = 0; a < 9; a++) { const an = Math.PI * (1.02 + a * 0.12); ell(hx0 + Math.cos(an) * R * 1.02, hy0 - 0.04 * u + Math.sin(an) * RY * 1.0, 0.2 * u, 0.2 * u, hair, true); }
      braidsOrBun(hx0, hy0, true);
      if (O.cap) capDraw(hx0, hy0, R, RY);
    }
    ctx.restore();
  };
})();
