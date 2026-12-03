// Raportul nou: replay 2D, fazele serii, analiza individuala din telemetrie, soldat 3D, coeziune in Team Verdict.
// Apelat de aplicatie dupa ce raportul e afisat: MX.render(elementRaport, {team, matches}, {reportType, focus}).
window.MX = {render: function(report, D, opts){
opts = opts || {};
const PAL = ['#e0bd63','#e2813f','#a3c46c','#64aed1','#b993d6','#ece6d3','#e07a9a','#7fd1c1'];
const OPS = [...new Set([].concat(D.team || [], ...(D.matches || []).map(m => m.squad)))];
const COL = {}; OPS.forEach((n, i) => { COL[n] = PAL[i % PAL.length]; });
const FOCUS = opts.focus && opts.focus.length ? new Set(opts.focus) : null;
let onOpen = () => {};
const NRW = (n, one, many) => { const r = n % 100; return n === 1 ? `1 ${one}` : `${n} ${n >= 20 && (r === 0 || r >= 20) ? 'de ' : ''}${many}`; };
const MAPN = {Tiger_Main:'Taego',Desert_Main:'Miramar',Baltic_Main:'Erangel',Erangel_Main:'Erangel',Savage_Main:'Sanhok',DihorOtok_Main:'Vikendi',Neon_Main:'Rondo',Kiki_Main:'Deston',Summerland_Main:'Karakin',Chimera_Main:'Paramo',Heaven_Main:'Haven'};
const HD = {Taego:1, Miramar:1, Erangel:1};
const C = {gold:'#d6a64e',green:'#95b166',red:'#cf5a4b',blue:'#6f9fc6',safe:'#ece6d3',text:'#dcd8c8',text2:'#a6a894',text3:'#737764',bg:'#0f110e'};
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const mmss = s => { s = Math.max(0, Math.round(s)); return String(Math.floor(s/60)).padStart(2,'0') + ':' + String(s%60).padStart(2,'0'); };
const local = ms => new Date(ms).toLocaleTimeString('ro-RO', {timeZone:'Europe/Bucharest', hour:'2-digit', minute:'2-digit'});
const sum = a => a.reduce((x, y) => x + y, 0);
const median = a => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h-1] + s[h]) / 2; };
const ws = m => ({Savage_Main:4080, Summerland_Main:2040, Chimera_Main:3060, Heaven_Main:1020}[m.map] || 8160);
const grid = (m, x, y) => { const g = ws(m) / 8, c = i => Math.min(7, Math.max(0, Math.floor(i))); return 'ABCDEFGH'[c(x/g)] + 'IJKLMNOP'[c(y/g)]; };
const hb = (k, n, of, c) => `<div class="mx-hb"><span class="k">${esc(k)}</span><span class="tr"><i style="width:${of ? 100*n/of : 0}%;--c:${c}"></i></span><span class="n">${n}</span></div>`;
const M = (D.matches || []).slice().sort((a, b) => a.at - b.at).map((m, i) => { const fW = m.fights.filter(f => f.result === 'W').length; return Object.assign(m, {no:i+1, fW, fL:m.fights.length - fW}); });
const label = m => `Meci ${m.no} · ${local(m.at)} · ${MAPN[m.map] || m.map} · loc #${m.rank}`;

/* ---------- 4. SOLDAT 3D in locul tintelor ---------- */
// fiecare zona are culoarea ei (ca in card: cap rosu, piept portocaliu, picioare albastru); intensitatea = cate lovituri
const ZC = typeof THREE === 'undefined' ? {} : {head:new THREE.Color('#e0533f'), body:new THREE.Color('#e3923a'), legs:new THREE.Color('#4f9be0')};
const DIM = typeof THREE === 'undefined' ? null : new THREE.Color('#2b3025');
let zoneKey = 'body';
function heat(f){ return DIM.clone().lerp(ZC[zoneKey], .3 + .7 * Math.max(0, Math.min(1, f))); }
function nameTex(name, col){
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = col; x.fillRect(0, 0, 512, 256);
  x.fillStyle = 'rgba(0,0,0,.18)'; for (let i = 0; i < 512; i += 16) x.fillRect(i, 0, 1, 256);
  let fs = 150; x.font = `700 ${fs}px "Arial Narrow",Arial,sans-serif`;
  while (x.measureText(name).width > 490 && fs > 30) { fs -= 4; x.font = `700 ${fs}px "Arial Narrow",Arial,sans-serif`; }
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 8; x.strokeStyle = 'rgba(15,17,14,.85)'; x.strokeText(name, 256, 132); x.fillStyle = '#f3eedd'; x.fillText(name, 256, 132);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}
// Soldatul "caricatura": fiecare zona e mai mare sau mai mica dupa cum a tras jucatorul fata de media echipei.
// share = procentul zonei din (cap + piept + picioare); raport = share / media echipei; marime = raport^1.4 (exagerat, ca sa fie amuzant), intre 0.35 si 2.2.
// Asa picioarele nu ies mereu mici: daca tragi in picioare cat media echipei, ai picioare normale.
const SCALE = r => Math.max(.35, Math.min(2.2, Math.pow(r || 0, 1.4)));
function soldier(box, z, name, s){
  const W = box.clientWidth || 300, H = 360; /* restul (60px) ramane pentru textul de sub soldat */
  const r = new THREE.WebGLRenderer({antialias:true, alpha:true}); r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); r.setSize(W, H); box.prepend(r.domElement);
  const sh = s.head, sb = s.body, sl = s.legs;
  const tb = .6 + .4 * sb, tl = .55 + .45 * sl;
  const hip = .08 + .82 * sl, y0 = hip + .24, top = y0 + .6 * sb, hc = top + .1 + .14 * sh, total = hc + .2 * sh;
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, W/H, .1, 50);
  const dist = Math.max(3.2, 3.7 * total / 1.96 + .2 * Math.max(0, tb - 1));
  cam.position.set(0, total * .56, dist); cam.lookAt(0, total * .5, 0);
  sc.add(new THREE.HemisphereLight(0xece4cc, 0x1d2118, .95)); const dl = new THREE.DirectionalLight(0xffffff, .75); dl.position.set(2.5, 4, 3); sc.add(dl); const rl = new THREE.DirectionalLight(0xd6a64e, .25); rl.position.set(-3, 2, -2); sc.add(rl);
  const max = Math.max(z.head, z.body, z.legs, 1);
  const mat = k => { zoneKey = k; return new THREE.MeshStandardMaterial({color:heat(z[k] / max), roughness:.85, metalness:.05, flatShading:true}); };
  const gear = new THREE.MeshStandardMaterial({color:0x22261d, roughness:.9, flatShading:true});
  const G = new THREE.Group(); sc.add(G);
  const add = (geo, m, x, y, zz, rz) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, zz || 0); if (rz) o.rotation.z = rz; G.add(o); return o; };
  const mh = mat('head'), mb = mat('body'), ml = mat('legs');
  // cap
  add(new THREE.SphereGeometry(.14 * sh, 12, 10), mh, 0, hc);
  add(new THREE.SphereGeometry(.165 * sh, 12, 8, 0, Math.PI*2, 0, Math.PI/2), mh, 0, hc + .03 * sh);
  add(new THREE.CylinderGeometry(.2 * sh, .2 * sh, .025, 14), gear, 0, hc + .03 * sh);
  add(new THREE.CylinderGeometry(.055, .06, .12, 8), mb, 0, top + .05);
  // trunchi
  add(new THREE.BoxGeometry(.48 * tb, .6 * sb, .26 * tb), mb, 0, y0 + .3 * sb);
  add(new THREE.BoxGeometry(.5 * tb, .38 * sb, .3 * tb), mb, 0, y0 + .36 * sb);
  const chestHex = '#' + mb.color.getHexString(), tex = nameTex(name || '', chestHex);
  for (const k of [1, -1]) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(.5 * tb, .25 * tb), new THREE.MeshStandardMaterial({map:tex, roughness:.9})); pl.position.set(0, y0 + .36 * sb, k * (.15 * tb + .003)); if (k < 0) pl.rotation.y = Math.PI; G.add(pl); }
  add(new THREE.BoxGeometry(.4 * tb, .07, .3 * tb), gear, 0, hip + .235);
  add(new THREE.BoxGeometry(.42 * tb, .2, .25 * tb), mb, 0, hip + .1);
  for (const k of [-1, 1]) {
    const sx = .24 * tb + .06;
    add(new THREE.SphereGeometry(.08 * tb, 8, 6), mb, k * sx, top - .05);
    add(new THREE.CylinderGeometry(.065 * tb, .058 * tb, .34 * sb, 8), mb, k * (sx + .03), top - .24 * sb, 0, k * .1);
    add(new THREE.CylinderGeometry(.056 * tb, .05 * tb, .32 * sb, 8), mb, k * (sx + .06), top - .56 * sb, .02, k * .04);
    add(new THREE.SphereGeometry(.052 * tb, 8, 6), mb, k * (sx + .07), top - .74 * sb, .02);
    // picioare
    add(new THREE.CylinderGeometry(.095 * tl, .08 * tl, .42 * sl, 8), ml, k * .11 * Math.max(1, tb * .9), .08 + .4 * sl + .21 * sl);
    add(new THREE.CylinderGeometry(.075 * tl, .065 * tl, .4 * sl, 8), ml, k * .11 * Math.max(1, tb * .9), .08 + .2 * sl);
    add(new THREE.BoxGeometry(.13, .08, .25), gear, k * .11 * Math.max(1, tb * .9), .04, .04);
  }
  const ring = new THREE.Mesh(new THREE.RingGeometry(.42, .44, 48), new THREE.MeshBasicMaterial({color:0xd6a64e, side:THREE.DoubleSide, transparent:true, opacity:.6})); ring.rotation.x = -Math.PI/2; sc.add(ring);
  const f = v => (v >= 1 ? '×' : '×') + v.toFixed(1);
  const lbs = [['head', 'HEAD', hc, sh], ['body', 'CHEST', y0 + .3 * sb, sb], ['legs', 'LEGS', .08 + .4 * sl, sl]].map(([k, l, y, v]) => { const el = document.createElement('div'); el.className = 'lb'; el.style.setProperty('--c', '#' + ZC[k].getHexString()); el.textContent = l; box.appendChild(el); return {el, v:new THREE.Vector3(0, y, 0)}; });
  const fun = [], rr = z.rr || {}, P = z.pct, A = z.avg || {};
  const vs = k => `${P[k]}% din lovituri, echipa ${Math.round(100 * (A[k] || 0))}%`;
  if (rr.head < .8) fun.push(`Cap mic: țintești în cap mai rar decât media echipei (${vs('head')}).`);
  if (rr.head > 1.25) fun.push(`Cap mare: țintești în cap mai des decât media echipei (${vs('head')}).`);
  if (rr.body > 1.15) fun.push(`Piept de culturist: lovești mai des în piept decât media echipei (${vs('body')}).`);
  if (rr.body < .85) fun.push(`Piept firav: lovești mai rar în piept decât media echipei (${vs('body')}).`);
  if (rr.legs > 1.25) fun.push(`Picioare lungi: tragi des în picioare (${vs('legs')}).`);
  if (rr.legs < .8) fun.push(`Picioare scurte: tragi rar în picioare (${vs('legs')}).`);
  if (!fun.length) fun.push('Proporții normale: tragi ca media echipei.');
  if (z.few) { fun.length = 0; fun.push('Prea puține lovituri ca să-l comparăm cu echipa.'); }
  if (z.solo) { fun.length = 0; fun.push(`Cap ${P.head}% · piept ${P.body}% · picioare ${P.legs}% din lovituri.`); }
  box.insertAdjacentHTML('beforeend', `<div class="hint">trage ca să rotești</div>`);
  box.insertAdjacentHTML('beforeend', `<div class="mx-fun">${fun.map(x => `<span>${esc(x)}</span>`).join('')}</div>`);
  let rot = .5, auto = true, d = null, visible = false;
  box.addEventListener('pointerdown', e => { d = e.clientX; auto = false; box.setPointerCapture(e.pointerId); });
  box.addEventListener('pointermove', e => { if (d == null) return; rot += (e.clientX - d) * .012; d = e.clientX; });
  box.addEventListener('pointerup', () => { d = null; });
  new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(box);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  (function loop(){
    requestAnimationFrame(loop); if (!visible) return;
    if (auto && !reduce) rot += .006; G.rotation.y = rot; ring.rotation.z = -rot;
    r.render(sc, cam);
    for (const l of lbs) { const p = l.v.clone().project(cam); l.el.style.left = Math.min(W - 130, (p.x * .5 + .5) * W + 62) + 'px'; l.el.style.top = ((-p.y * .5 + .5) * H) + 'px'; }
  })();
}
const SOLD = typeof THREE === 'undefined' ? [] : [...report.querySelectorAll('.targets-section svg[viewBox="0 0 340 520"]')].map(svg => {
  const txt = svg.textContent.replace(/\s+/g, ' ');
  const g = re => +(txt.match(re) || [0, 0])[1];
  const pct = {head:g(/(\d+)% HEAD/), body:g(/(\d+)% CHEST/), legs:g(/(\d+)% LEGS/)};
  const t = pct.head + pct.body + pct.legs || 1;
  let card = svg.parentElement, name = '';
  while (card && card !== report) { const tx = card.textContent; const hit = OPS.map(n => [n, tx.indexOf(n)]).filter(x => x[1] >= 0).sort((a, b) => a[1] - b[1])[0]; if (hit) { name = hit[0]; break; } card = card.parentElement; }
  const tot = card ? +((card.textContent.match(/([\d.,]+)\s*TOTAL LOVITURI/) || [0, '0'])[1].replace(/[.,]/g, '')) : 0;
  return {svg, pct, name, n:tot || 1, share:{head:pct.head / 100, body:pct.body / 100, legs:pct.legs / 100}}; // exact procentele afisate pe card
});
// media echipei ponderata cu numarul de lovituri (un jucator cu 20 de lovituri nu trage media cat unul cu 200)
const AVG = {}; ['head', 'body', 'legs'].forEach(k => AVG[k] = sum(SOLD.map(x => x.share[k] * x.n)) / Math.max(1, sum(SOLD.map(x => x.n))));
SOLD.forEach(({svg, pct, name, share, n}) => {
  const rr = {head:share.head / AVG.head, body:share.body / AVG.body, legs:share.legs / AVG.legs};
  const box = document.createElement('div'); box.className = 'mx-3d';
  svg.replaceWith(box);
  const s = {head:SCALE(share.head / AVG.head), body:SCALE(share.body / AVG.body), legs:SCALE(share.legs / AVG.legs)};
  soldier(box, {head:pct.head, body:pct.body, legs:pct.legs, pct, rr, avg:AVG, solo:SOLD.length < 2, few:n < 15}, name, s);
});



/* ---------- 5. sectiuni care se pot minimiza (inchise la inceput) ---------- */
function collapsible(title, nodes, closed){
  title.classList.add('mx-coll'); title.setAttribute('role', 'button'); title.tabIndex = 0;
  const set = c => { title.classList.toggle('closed', c); title.setAttribute('aria-expanded', !c); nodes.forEach(n => n.hidden = c); if (!c) onOpen(); };
  set(closed);
  const go = () => set(!title.classList.contains('closed'));
  title.addEventListener('click', e => { if (e.target.closest('button,a,.info-tip')) return; go(); });
  title.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
}
const kids = sec => [...sec.children].filter(c => !c.classList.contains('section-title'));
const aiT = [...report.querySelectorAll('.section-title')].find(t => /AI Analysis/i.test(t.textContent));
if (aiT && aiT.nextElementSibling) collapsible(aiT, [aiT.nextElementSibling], true);
if (!M.length || !report.querySelector('.table-wrap')) return;

/* ---------- 2. REPLAY TACTIC (dupa tabel) ---------- */
const replay = document.createElement('div');
replay.className = 'mx-sec';
replay.id = 'mxReplay';
replay.innerHTML = `
<div class="section-title">🗺️ Replay tactic</div>
<p class="mx-note">Meciul pe hartă, ca la replay-ul 2D: toți jucătorii, focurile, grenadele, vehiculele, zona. Alege meciul, apasă Play sau sari direct la o luptă.</p>
<div class="mx-replay">
  <div class="mx-stage">
    <canvas id="mxMap" aria-label="Harta meciului"></canvas>
    <div class="mx-hud"><span id="mxHudM"></span><b id="mxHudT">00:00</b><span id="mxHudZ"></span></div>
    <div class="mx-mapbtns"><button class="mx-btn" id="mxFit" type="button">Urmărește echipa</button><button class="mx-btn" id="mxFull" type="button">Toată harta</button></div>
    <div class="mx-feed" id="mxFeed"></div>
    <div class="mx-call" id="mxCall" hidden></div>
  </div>
  <div class="mx-side">
    <section><p class="mx-k">Meci</p><select class="mx-sel" id="mxSel" aria-label="Alege meciul"></select></section>
    <section>
      <p class="mx-k">Control</p>
      <div class="mx-transport">
        <button class="mx-btn" id="mxPrev" type="button" title="Lupta anterioară">⏮ Luptă</button>
        <button class="mx-btn" id="mxBack" type="button">−10s</button>
        <button class="mx-btn on mx-play" id="mxPlay" type="button">▶ Play</button>
        <button class="mx-btn" id="mxFwd" type="button">+10s</button>
        <button class="mx-btn" id="mxNext" type="button" title="Lupta următoare">Luptă ⏭</button>
      </div>
      <div class="mx-speeds" id="mxSpeeds"></div>
    </section>
    <section>
      <p class="mx-k">Ce se vede</p>
      <div class="mx-opts">
        <label><input type="checkbox" id="oPause" checked> Pauză la fazele cheie</label>
        <label><input type="checkbox" id="oNames" checked> Nume</label>
        <label><input type="checkbox" id="oTrack" checked> Trasee</label>
        <label><input type="checkbox" id="oShort"> Doar ultimul minut</label>
        <label><input type="checkbox" id="oZone" checked> Zona</label>
        <label><input type="checkbox" id="oLinks" checked> Distanța între noi</label>
        <label><input type="checkbox" id="oEnemy" checked> Inamici</label>
        <label><input type="checkbox" id="oFire" checked> Focuri, grenade, heal</label>
        <label><input type="checkbox" id="oAll" checked> Toți jucătorii</label>
        <label><input type="checkbox" id="oVeh" checked> Vehicule</label>
        <label><input type="checkbox" id="oCare" checked> Airdrop și avion</label>
        <label><input type="checkbox" id="oFeed" checked> Kill feed</label>
        <label><input type="checkbox" id="oRings"> Cercuri 25/50/100 m</label>
        <label><input type="checkbox" id="oFights" checked> Zone de luptă</label>
      </div>
    </section>
    <section><p class="mx-k">Echipa acum · click = urmărește</p><div class="mx-roster" id="mxRoster"></div></section>
    <section class="mx-log"><div class="mx-ah"><p class="mx-k">Analiza meciului</p></div><div id="mxAna"></div></section>
  </div>
  <div class="mx-scrub">
    <div class="mx-ribbon" id="mxRibbon" title="Click ca să sari la acel moment"></div>
    <input type="range" id="mxScrub" min="0" max="1800" value="0" step="1" aria-label="Timp în meci">
    <div class="mx-scale" id="mxScale"></div>
  </div>
</div>`;
report.querySelector('.table-wrap').after(replay);

let cur = M.reduce((b, m) => (m.kd.length + m.kt.length > b.kd.length + b.kt.length ? m : b), M[0]);
let zf = 1, T = 0, playing = false, speed = 5, follow = null, view = {x0:0, y0:0, size:8160};
const O = {};
['oPause','oNames','oTrack','oShort','oZone','oLinks','oEnemy','oFire','oAll','oVeh','oCare','oFeed','oRings','oFights'].forEach(id => { O[id] = $('#' + id).checked; $('#' + id).addEventListener('change', e => { O[id] = e.target.checked; draw(); }); });
const imgs = {};
function mapImg(m){ const k = MAPN[m.map]; if (!k) return null; if (!imgs[k]) { const im = new Image(); const low = `https://raw.githubusercontent.com/pubg/api-assets/master/Assets/Maps/${k}_Main_No_Text_Low_Res.png`; im.src = HD[k] ? `/assets/maps/${k}.jpg` : low; im.onerror = () => { im.onerror = null; if (im.src.indexOf('githubusercontent') < 0) im.src = low; }; im.onload = draw; imgs[k] = im; } return imgs[k].complete && imgs[k].naturalWidth ? imgs[k] : null; }
const landT = (m, n) => { const l = m.landings.find(x => x.n === n); return l ? l.t : Infinity; };
const ptsCache = new Map();
function pts(m, n){ const k = m.no + n; if (!ptsCache.has(k)) { const lt = landT(m, n); ptsCache.set(k, (m.track[n] || []).filter(p => p[2] >= lt - 1)); } return ptsCache.get(k); }
function sample(m, n, t){
  const p = pts(m, n); if (!p.length || t < p[0][2]) return null;
  let i = p.length - 1; while (i > 0 && p[i][2] > t) i--;
  const a = p[i], b = p[i+1];
  if (b && b[2] - a[2] <= 30) { const f = (t - a[2]) / (b[2] - a[2]); return [a[0] + (b[0]-a[0])*f, a[1] + (b[1]-a[1])*f, a[3] + (b[3]-a[3])*f]; }
  return [a[0], a[1], a[3]];
}
function status(m, n, t){
  const d = m.deaths.find(x => x.victim === n);
  if (d && d.t <= t) return 'KIA';
  if (t < landT(m, n)) return 'AIR';
  const k = m.kt.filter(x => x.v === n && x.t <= t).pop();
  if (k && !m.revives.some(r => r.victim === n && r.t > k.t && r.t <= t)) return 'DBNO';
  return 'OK';
}
const zoneAt = (m, t) => { let z = null; for (const q of m.zones) { if (q[0] <= t) z = q; else break; } return z; };
function nextShrink(m, t){ const z = zoneAt(m, t); if (!z) return null; for (const q of m.zones) if (q[0] > t && q[3] < z[3] - 5) return q[0]; return null; }
function events(m){
  const E = [];
  m.landings.forEach(l => E.push({t:l.t, k:'LAND', who:[l.n], x:l.x, y:l.y, txt:`${l.n} a aterizat · ${grid(m, l.x, l.y)}`}));
  m.kd.forEach(k => E.push({t:k.t, k:'KNOCK', who:[k.a], x:k.vx, y:k.vy, txt:`${k.a} l-a doborât pe ${k.v} · ${k.w} · ${k.d} m`}));
  m.killPos.forEach(k => E.push({t:k.t, k:'KILL', who:[k.a], x:k.vx, y:k.vy, txt:`${k.a} l-a omorât pe ${k.v}`}));
  m.kt.forEach(k => E.push({t:k.t, k:'WIA', who:[k.v], x:k.vx, y:k.vy, txt:`${k.v} doborât de ${k.a} · ${k.w}${k.d ? ' · ' + k.d + ' m' : ''}${k.mate != null ? ' · cel mai aproape coechipier: ' + k.mate + ' m' : ''}${k.traded ? ' · RĂZBUNAT' : ''}`}));
  m.deaths.forEach(d => E.push({t:d.t, k:'KIA', who:[d.victim], x:d.x, y:d.y, txt:`${d.victim} omorât de ${d.killer}${d.weapon ? ' · ' + d.weapon : ''}`}));
  m.revives.forEach(r => E.push({t:r.t, k:'REVIVE', who:[r.reviver, r.victim], txt:`${r.reviver} l-a ridicat pe ${r.victim}`}));
  return E.sort((a, b) => a.t - b.t);
}
const BIG = new Set(['KNOCK','KILL','WIA','KIA','REVIVE']);
let EV = [];
const kc = k => k === 'KNOCK' || k === 'KILL' ? C.green : k === 'REVIVE' ? C.gold : k === 'LAND' ? C.text3 : C.red;
/* ---- analiza: cea mai proasta si cea mai buna faza din meci, cate un singur om ---- */
const dist2 = (a, b) => Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]));
const WN = {ProjGrenade:'Grenadă', ProjMolotov:'Molotov', ProjStickyGrenade:'Sticky bomb', ProjC4:'C4', PanzerFaust100M:'Panzerfaust'};
const wn = w => WN[w] || w;
const fightOf = (m, t) => m.fights.find(f => t >= f.start - 2 && t <= f.end + 5);
const dealtIn = (m, n, a, b) => sum(m.dmgEv.filter(e => e[1] === n && e[2] === 1 && e[0] >= a && e[0] <= b).map(e => e[3]));
function nearestMate(m, n, t, x, y){
  const ps = m.squad.filter(o => o !== n && status(m, o, t) === 'OK').map(o => sample(m, o, t)).filter(Boolean);
  return ps.length ? Math.min(...ps.map(p => dist2(p, [x, y]))) : null;
}
const fres = f => f ? ` Lupta s-a ${f.result === 'W' ? 'câștigat' : 'pierdut'} (knock-uri ${f.knocksDealt}–${f.knocksTaken}).` : '';
function analyze(m){
  const bad = [], good = [];
  // GRESEALA 1: doborat (izolat / fara sa traga / primul / lupta pierduta)
  for (const k of m.kt) {
    const n = k.v, f = fightOf(m, k.t), from = f ? f.start - 5 : k.t - 30;
    const dealt = dealtIn(m, n, from, k.t), near = nearestMate(m, n, k.t, k.vx, k.vy);
    const first = f && !m.kt.some(x => x !== k && x.t >= f.start - 2 && x.t < k.t) && !m.kd.some(x => x.t >= f.start - 2 && x.t < k.t);
    const died = m.deaths.find(d => d.victim === n && d.t >= k.t && d.t - k.t <= 150 && !m.revives.some(r => r.victim === n && r.t > k.t && r.t < d.t));
    let sev = 1; const why = [`${k.a} l-a doborât cu ${wn(k.w) || 'o armă necunoscută'}${k.d ? ' de la ' + k.d + ' m' : ''}.`];
    if (dealt < 50) { sev += 2; why.push(dealt ? `Până atunci dăduse doar ${dealt} damage în faza asta.` : 'Nu dăduse niciun damage în faza asta.'); }
    else why.push(`Dăduse ${dealt} damage înainte să cadă.`);
    if (near != null && near > 50) { sev += 1 + Math.min(2, near / 100); why.push(`Cel mai apropiat coechipier era la ${near} m, prea departe ca să-l acopere sau să-l ridice.`); }
    else if (near != null) why.push(`Coechipierul cel mai apropiat era la ${near} m.`);
    if (first) { sev += 1; why.push('A fost primul doborât, așa că echipa a continuat lupta cu un om mai puțin.'); }
    if (f && f.result === 'L') sev += 1;
    if (died) why.push(`Nu a mai fost ridicat și a murit la ${mmss(died.t)}.`);
    const title = near != null && near > 50 ? 'doborât izolat de echipă' : dealt === 0 ? 'doborât fără să apuce să tragă' : dealt < 50 ? 'doborât după foarte puțin damage dat' : 'doborât în luptă';
    bad.push({type:'down', k, near, dealt, died, t:k.t, n, sev, title, why:why.concat(fres(f) ? [fres(f).trim()] : [])});
  }
  // GRESEALA 2: n-a raspuns cand a cazut un coechipier langa el
  for (const k of m.kt) for (const n of m.squad) {
    if (n === k.v || status(m, n, k.t) !== 'OK') continue;
    const p = sample(m, n, k.t); if (!p) continue;
    const d = dist2(p, [k.vx, k.vy]);
    if (d > 60 || dealtIn(m, n, k.t, k.t + 15) > 0) continue;
    const f = fightOf(m, k.t);
    bad.push({type:'noresp', k, d, t:k.t, n, sev:3.5 + (f && f.result === 'L' ? 1 : 0), title:`n-a răspuns când a căzut ${k.v}`, why:[`Era la ${d} m de ${k.v} când ${k.a} l-a doborât.`, 'În următoarele 15 s n-a dat niciun damage.', k.traded ? 'Alt coechipier a răzbunat knock-ul.' : 'Nimeni nu l-a răzbunat.'].concat(fres(f) ? [fres(f).trim()] : [])});
  }
  // GRESEALA 3: zona
  const zs = {}; m.zoneEv.forEach(([t, n, v]) => { (zs[n] ??= {d:0, a:t, b:t}); zs[n].d += v; zs[n].b = t; });
  for (const [n, z] of Object.entries(zs)) {
    if (z.d < 60) continue;
    const zd = m.deaths.find(d => d.victim === n && /zone|bluezone/i.test((d.killer || '') + (d.cat || '')));
    bad.push({type:'zone', z, t:z.a, n, sev:2 + z.d / 60 + (zd ? 3 : 0), title:zd ? 'a murit în zonă' : 'a stat prea mult în zonă', why:[`A luat ${Math.round(z.d)} damage de la zonă între ${mmss(z.a)} și ${mmss(z.b + 10)}.`].concat(zd ? ['Zona l-a omorât.'] : [])});
  }
  // FAZA BUNA 1: knock-uri intr-o lupta
  const byFight = {};
  for (const k of m.kd) { const f = fightOf(m, k.t), key = k.a + '|' + (f ? f.start : 'k' + k.t); (byFight[key] ??= {n:k.a, f, ks:[]}).ks.push(k); }
  for (const {n, f, ks} of Object.values(byFight)) {
    const a = f ? f.start - 2 : ks[0].t - 5, b = f ? f.end + 5 : ks[0].t + 5, dealt = dealtIn(m, n, a, b);
    const far = Math.max(...ks.map(k => k.d || 0));
    const score = ks.length * 3 + dealt / 100 + (f && f.result === 'W' ? 1 : 0) + (far >= 150 ? 1.5 : 0);
    const why = [`${ks.length === 1 ? 'L-a doborât' : `I-a doborât pe ${ks.length}`}: ${ks.map(k => `${k.v} (${wn(k.w)}, ${k.d} m)`).join(', ')}.`, `A dat ${dealt} damage în faza asta.`];
    if (far >= 150) why.push(`Knock de la ${far} m.`);
    if (f) why.push(fres(f).trim());
    good.push({type:'knocks', ks, t:ks[0].t, n, score, title:ks.length > 1 ? `${NRW(ks.length, 'knock', 'knock-uri')} într-o singură luptă` : far >= 150 ? `knock de la ${far} m` : 'a deschis lupta cu un knock', why});
  }
  // FAZA BUNA 2: razbunare rapida
  for (const k of m.kt) {
    const av = m.kd.find(d => d.v === k.a && d.t >= k.t && d.t - k.t <= 15); if (!av) continue;
    good.push({type:'trade', k, av, t:av.t, n:av.a, score:4.5 + (av.d >= 100 ? 1 : 0), title:`l-a răzbunat pe ${k.v}`, why:[`${k.a} l-a doborât pe ${k.v} la ${mmss(k.t)}.`, `După ${av.t - k.t} s, ${av.a} l-a doborât pe ${k.a} cu ${wn(av.w)} de la ${av.d} m.`].concat(fres(fightOf(m, av.t)) ? [fres(fightOf(m, av.t)).trim()] : [])});
  }
  // FAZA BUNA 3: revive sub foc
  for (const r of m.revives) {
    const shots = m.dmgEv.filter(e => e[2] === 0 && e[0] >= r.t - 20 && e[0] <= r.t).length;
    if (!shots) continue;
    good.push({type:'revive', r, shots, t:r.t, n:r.reviver, score:3.5 + Math.min(2, shots / 4), title:`l-a ridicat pe ${r.victim} sub foc`, why:[`Inamicii ne-au lovit de ${shots === 1 ? 'o dată' : shots + (shots >= 20 && (shots % 100 === 0 || shots % 100 >= 20) ? ' de' : '') + ' ori'} în ultimele 20 s, iar el tot a făcut revive.`, `${r.victim} a putut continua meciul.`]});
  }
  // date noi din telemetrie: cine a tras primul, precizie, vehicul, grenade, fum
  for (const x of bad) if (x.type === 'down') {
    const tk = takenOf(m, x.n, x.k.t - 40, x.k.t), fr = fireOf(m, x.n, x.k.t - 40, x.k.t);
    if (tk.first && (!fr.first || fr.first[0] > tk.first[0])) { x.sev += 1; x.why.splice(1, 0, fr.first ? `Inamicul a tras primul; el a răspuns abia după ${Math.round(fr.first[0] - tk.first[0])} s.` : 'Inamicul a tras primul și el n-a apucat să răspundă.'); }
    const vx = tk.first && m.veh.find(v => v[2] === IX(m, x.n) && v[1] <= tk.first[0] && tk.first[0] - v[1] <= 15);
    if (vx) { x.sev += 1.5; x.title = 'doborât imediat după ce a coborât din mașină'; x.why.splice(1, 0, `Coborâse din ${vx[3]} cu ${Math.round(tk.first[0] - vx[1])} s înainte să fie lovit.`); }
    if (fr.shots >= 15 && fr.hits / fr.shots < .15) { x.sev += .5; x.why.push(`A lovit doar ${fr.hits} din ${NRW(fr.shots, 'foc', 'focuri')}.`); }
  }
  for (const f of m.fights) for (const n of m.squad) {
    const fr = fireOf(m, n, f.start - 2, f.end + 5);
    if (fr.shots >= 40 && fr.hits / fr.shots <= .1) bad.push({type:'spray', f, fr, t:f.start, n, sev:2 + (f.result === 'L' ? 1.5 : 0) + (fr.shots - 40) / 40, title:`a tras ${fr.shots} de focuri și a lovit doar ${fr.hits}`, why:[`Precizie ${Math.round(100 * fr.hits / fr.shots)}% în lupta de la ${mmss(f.start)}.`, `A dat ${fr.dmg} damage.`, fres(f).trim()].filter(Boolean)});
  }
  for (const q of m.throws) {
    if (q[1] >= m.squad.length || q[7] == null) continue;
    const n = m.names[q[1]], vic = m.hits.filter(h => h[1] === q[1] && Math.abs(h[0] - q[7]) < 1 && /Grenad|Molotov/.test(h[8]));
    const dm = Math.round(sum(vic.map(h => h[3]))), who = [...new Set(vic.map(h => pName(m, h[2])))];
    if (dm >= 60 || who.length >= 2) good.push({type:'nade', q, vic, t:q[0], n, score:2.5 + dm / 50 + who.length, title:`${(TH[q[4]] || TH.other)[2]} reușită: ${who.length} ${who.length === 1 ? 'inamic lovit' : 'inamici loviți'}`, why:[`A lovit pe ${who.join(', ')} pentru ${dm} damage.`]});
  }
  for (const x of good) {
    if (x.type === 'revive') { const sm = m.throws.find(q => q[1] === IX(m, x.n) && q[4] === 'smoke' && q[0] <= x.r.t && x.r.t - q[0] <= 25); if (sm) { x.score += 1.5; x.title += ', acoperit cu fum'; x.why.splice(1, 0, `A aruncat fum cu ${Math.round(x.r.t - sm[0])} s înainte de revive.`); x.smoke = sm; } }
    if (x.type === 'knocks') { const fr = fireOf(m, x.n, x.t - 15, x.ks[x.ks.length - 1].t); if (fr.shots >= 8 && fr.hits / fr.shots >= .35) { x.score += .7; x.why.push(`Precizie ${Math.round(100 * fr.hits / fr.shots)}% (${fr.hits} din ${fr.shots}).`); } }
  }
  if (FOCUS) { for (let i = bad.length - 1; i >= 0; i--) if (!FOCUS.has(bad[i].n)) bad.splice(i, 1); for (let i = good.length - 1; i >= 0; i--) if (!FOCUS.has(good[i].n)) good.splice(i, 1); }
  bad.sort((a, b) => b.sev - a.sev); good.sort((a, b) => b.score - a.score);
  return {worst:bad[0] || null, best:good[0] || null};
}
let ANA = {worst:null, best:null};
// Povestea pas cu pas a unei faze: momente exacte din telemetrie (focuri, lovituri, grenade), cu ce a fost bine si ce a fost rau.
const hd = q => q[4] == null ? null : Math.round(Math.hypot(q[4] - q[6], q[5] - q[7]));
function fireOf(m, n, a, b){ const i = IX(m, n); const s = m.shots.filter(q => q[1] === i && q[0] >= a && q[0] < b + 1), h = m.hits.filter(q => q[1] === i && q[0] >= a && q[0] < b + 1); return {shots:s.length, first:s[0], hits:h.length, firstHit:h[0], head:h.filter(q => q[9] === 'Head').length, dmg:Math.round(sum(h.map(q => q[3])))}; }
function takenOf(m, n, a, b){ const i = IX(m, n); const h = m.hits.filter(q => q[2] === i && q[0] >= a && q[0] < b + 1); return {n:h.length, first:h[0], head:h.filter(q => q[9] === 'Head').length, dmg:Math.round(sum(h.map(q => q[3]))), by:[...new Set(h.map(q => pName(m, q[1])))]}; }
const throwsOf = (m, n, a, b) => m.throws.filter(q => q[1] === IX(m, n) && q[0] >= a && q[0] <= b);
const acc = f => f.shots ? Math.round(100 * f.hits / f.shots) : 0;
const thTxt = q => (TH[q[4]] || TH.other)[2];
function story(m, x){
  const S = [], n = x.n, extra = []; let from, to, lesson;
  const say = (t, txt, v) => S.push({t, txt, v});
  const nades = (a, b, v) => throwsOf(m, n, a, b).filter(q => q[4] !== 'other').forEach(q => say(q[0], `${n} aruncă ${thTxt(q)}${q[4] === 'smoke' ? ' ca să se acopere' : q[4] === 'nade' ? ' spre inamic' : ''}.`, v));
  if (x.type === 'down') {
    const k = x.k; extra.push(k.a);
    const tk0 = takenOf(m, n, k.t - 40, k.t), firstIn = tk0.first;
    from = Math.max(0, Math.min(k.t - 12, firstIn ? firstIn[0] - 6 : k.t - 12)); to = x.died ? Math.min(x.died.t + 3, k.t + 40) : k.t + 12;
    const fr = fireOf(m, n, from, k.t), tk = takenOf(m, n, from, k.t);
    say(from, `Urmărește-l pe ${n} (cercul auriu). Punctele roșii sunt inamicii. Liniile galbene sunt gloanțele noastre care lovesc, cele roșii ale inamicilor.`);
    if (x.near != null && x.near > 50) say(from + 3, `Uită-te la liniile punctate: cel mai apropiat coechipier e departe. Dacă e luat la țintă acum, nimeni nu-l poate acoperi.`, 'bad');
    if (fr.first && (!tk.first || fr.first[0] < tk.first[0])) say(fr.first[0], `${n} trage primul.`, 'good');
    if (tk.first) say(tk.first[0], `Primul glonț în ${n}: ${pName(m, tk.first[1])} cu ${tk.first[8]}${hd(tk.first) ? ' de la ' + hd(tk.first) + ' m' : ''}${tk.first[9] === 'Head' ? ', în cap' : ''}.${!fr.first || fr.first[0] > tk.first[0] ? ` Inamicul a tras primul, ${n} e luat prin surprindere.` : ''}`, !fr.first || fr.first[0] > tk.first[0] ? 'bad' : null);
    if (fr.first && tk.first && fr.first[0] > tk.first[0]) say(fr.first[0], `${n} răspunde abia după ${Math.round(fr.first[0] - tk.first[0])} s.`, fr.first[0] - tk.first[0] > 2 ? 'bad' : null);
    const vx = tk.first && m.veh.find(v => v[2] === IX(m, n) && v[1] <= tk.first[0] && tk.first[0] - v[1] <= 15);
    if (vx) say(tk.first[0] + .1, `Coborâse din ${vx[3]} cu doar ${Math.round(tk.first[0] - vx[1])} s înainte, fără acoperire.`, 'bad');
    nades(from, k.t);
    say(k.t, `${n} cade. ${k.a} l-a doborât cu ${wn(k.w)}${k.d ? ' de la ' + k.d + ' m' : ''}. În faza asta ${n} a tras ${NRW(fr.shots, 'foc', 'focuri')} și a lovit ${fr.hits === 1 ? 'o dată' : 'de ' + NRW(fr.hits, '', 'ori')} (${fr.dmg} damage${fr.head ? ', ' + fr.head + ' în cap' : ''}). A încasat ${NRW(tk.n, 'lovitură', 'lovituri')}${tk.head ? ', ' + tk.head + ' în cap' : ''}.`, 'bad');
    if (x.near != null) say(k.t + 3, x.near > 50 ? `Cel mai apropiat coechipier e la ${x.near} m. De acolo nu-l poate acoperi și nici nu ajunge repede să-l ridice.` : `Cel mai apropiat coechipier e la ${x.near} m.`, x.near > 50 ? 'bad' : null);
    if (x.died && x.died.t <= to) say(x.died.t, `Nimeni nu ajunge la el. ${n} moare la ${mmss(x.died.t)}.`, 'bad');
    lesson = (x.near != null && x.near > 50 ? `Trebuia să stea la cel mult 30–40 m de echipă înainte de luptă, ca să poată fi acoperit și ridicat.` : tk.first && (!fr.first || fr.first[0] > tk.first[0]) ? 'Inamicul l-a văzut primul. Trebuia să stea la acoperire și să nu se miște în câmp deschis când știe că sunt inamici aproape.' : 'Trebuia să se retragă la acoperire mai devreme.') + (fr.shots && fr.hits / fr.shots < .2 ? ` Și a lovit doar ${acc(fr)}% din focuri: trage mai puțin, dar țintit.` : '');
  } else if (x.type === 'noresp') {
    const k = x.k; extra.push(k.v, k.a); from = k.t - 10; to = k.t + 17;
    const fr = fireOf(m, n, k.t, k.t + 15);
    say(from, `Urmărește-l pe ${n} (cercul auriu). ${k.v} e la doar ${x.d} m de el.`);
    say(k.t, `${k.v} e doborât de ${k.a} cu ${wn(k.w)}${k.d ? ' de la ' + k.d + ' m' : ''}.`);
    say(k.t + 4, `${n} e la ${x.d} m. Acum trebuie să tragă în ${k.a} sau să-l acopere pe ${k.v}.`);
    nades(k.t, k.t + 15);
    say(k.t + 15, fr.shots ? `În 15 secunde ${n} a tras ${NRW(fr.shots, 'foc', 'focuri')}, dar n-a lovit pe nimeni.` : `Au trecut 15 secunde și ${n} n-a tras niciun foc.`, 'bad');
    lesson = 'Când cade un coechipier lângă tine, tragi imediat în cel care l-a doborât (trade) și abia apoi îl ridici.';
  } else if (x.type === 'zone') {
    const z = x.z; from = z.a - 12; to = z.b + 12;
    say(from, `Urmărește-l pe ${n}. Zona albastră se apropie: cronometrul de sus arată când se strânge.`);
    say(z.a, `${n} e prins de zonă și începe să ia damage.`, 'bad');
    say(z.b, `În total a luat ${Math.round(z.d)} damage de la zonă.`, 'bad');
    lesson = 'Trebuia să plece spre zonă mai devreme, imediat ce cronometrul arăta că se strânge.';
  } else if (x.type === 'knocks') {
    from = x.ks[0].t - 12; to = x.ks[x.ks.length - 1].t + 6;
    x.ks.forEach(k => extra.push(k.v));
    say(from, `Urmărește-l pe ${n} (cercul auriu). Punctele roșii sunt inamicii.`);
    const f0 = fireOf(m, n, from, x.ks[0].t);
    if (f0.first) say(f0.first[0], `${n} deschide focul.`, 'good');
    nades(from, to, 'good');
    let prev = from;
    x.ks.forEach(k => { const f = fireOf(m, n, prev, k.t); say(k.t, `${n} îl doboară pe ${k.v} cu ${wn(k.w)} de la ${k.d} m. Până aici: ${NRW(f.hits, 'lovitură', 'lovituri')} din ${NRW(f.shots, 'foc', 'focuri')}${f.head ? ', ' + f.head + ' în cap' : ''} (${f.dmg} damage).`, 'good'); prev = k.t; });
    const all = fireOf(m, n, from, to);
    lesson = (x.ks.length > 1 ? 'Mai mulți inamici doborâți în aceeași luptă: echipa adversă a rămas cu oameni mai puțini.' : 'Un knock la începutul luptei înseamnă că inamicul joacă cu un om în minus.') + (all.shots ? ` Precizie în faza asta: ${acc(all)}% (${all.hits} din ${all.shots}).` : '');
  } else if (x.type === 'trade') {
    const k = x.k, av = x.av; extra.push(k.v, k.a); from = k.t - 8; to = av.t + 6;
    const fr = fireOf(m, n, k.t, av.t);
    say(from, `Urmărește-l pe ${n} (cercul auriu). ${k.v} e în apropiere.`);
    say(k.t, `${k.v} e doborât de ${k.a}.`, 'bad');
    if (fr.first) say(fr.first[0], `${n} trage imediat în ${k.a}.`, 'good');
    nades(k.t, av.t, 'good');
    say(av.t, `După doar ${Math.round(av.t - k.t)} s, ${n} îl doboară pe ${k.a} cu ${wn(av.w)} de la ${av.d} m (${NRW(fr.hits, 'lovitură', 'lovituri')} din ${NRW(fr.shots, 'foc', 'focuri')}).`, 'good');
    lesson = 'Așa arată un trade: knock-ul inamicului e anulat imediat, iar lupta rămâne egală.';
  } else if (x.type === 'revive') {
    const r = x.r; extra.push(r.victim); from = r.t - 18; to = r.t + 5;
    const tk = takenOf(m, n, r.t - 12, r.t);
    say(from, `Urmărește-l pe ${n} (cercul auriu). Inamicii trag în echipă (liniile roșii).`);
    nades(from, r.t, 'good');
    say(r.t - 10, `${n} începe să-l ridice pe ${r.victim}, deși încă se trage în ei.`, 'good');
    say(r.t, `${r.victim} e ridicat și poate lupta din nou.${tk.n ? ` În timpul revive-ului ${n} a încasat ${NRW(tk.n, 'lovitură', 'lovituri')} și n-a renunțat.` : ''}`, 'good');
    if (x.smoke) say(x.smoke[0], `${n} aruncă fum ca să-l acopere pe ${r.victim}.`, 'good');
    lesson = 'Un revive făcut în timpul focului ține echipa întreagă. E riscant, dar aici a ieșit bine.';
  } else if (x.type === 'spray') {
    const f = x.f; from = f.start - 5; to = Math.min(f.end + 5, f.start + 60);
    say(from, `Urmărește-l pe ${n} (cercul auriu). Fiecare fulger mic e un foc tras de el, iar liniile galbene sunt focurile care chiar au lovit.`);
    const fr1 = fireOf(m, n, f.start - 2, f.start + 10);
    say(f.start + 10, `În primele 10 secunde: ${NRW(fr1.shots, 'foc', 'focuri')}, ${NRW(fr1.hits, 'lovitură', 'lovituri')}.`, fr1.shots && fr1.hits / fr1.shots < .15 ? 'bad' : null);
    say(Math.min(f.end + 4, to - 1), `Total în luptă: ${NRW(x.fr.shots, 'foc', 'focuri')}, ${NRW(x.fr.hits, 'lovitură', 'lovituri')} (${Math.round(100 * x.fr.hits / x.fr.shots)}%).`, 'bad');
    lesson = 'Mai puține gloanțe, mai bine țintite: rafale scurte, tras din poziție stabilă (culcat sau de după un obstacol), nu în mers.';
  } else if (x.type === 'nade') {
    const q = x.q; extra.push(...x.vic.map(h => pName(m, h[2]))); from = q[0] - 8; to = q[7] + 5;
    say(from, `Urmărește-l pe ${n} (cercul auriu). Punctele roșii sunt inamicii.`);
    say(q[0], `${n} aruncă ${(TH[q[4]] || TH.other)[2]}.`, 'good');
    say(q[7], `Bum! Lovește pe ${[...new Set(x.vic.map(h => pName(m, h[2])))].join(', ')} pentru ${Math.round(sum(x.vic.map(h => h[3])))} damage.`, 'good');
    lesson = 'O grenadă bună scoate inamicul din acoperire sau îl doboară fără să te expui. Exact asta a făcut aici.';
  }
  { const ni = IX(m, n);
    m.veh.filter(v => v[2] === ni).forEach(v => { if (v[0] >= from && v[0] <= to) say(v[0], `${n} urcă în ${v[3]}${v[4] === 0 ? ' și conduce' : ''}.`); if (v[1] >= from && v[1] <= to && v[1] < m.dur - 1) say(v[1], `${n} coboară din ${v[3]}.`); });
    m.heals.filter(h => h[1] === ni && h[0] >= from && h[0] <= to).forEach(h => say(h[0], `${n} folosește ${HN[h[3]] || h[3]}${takenOf(m, n, h[0] - 5, h[0]).n ? ', deși încă e sub foc' : ''}.`));
    m.throws.filter(q => q[1] === ni && q[7] != null && q[7] >= from && q[7] <= to).forEach(q => { const vic = m.hits.filter(h => h[1] === ni && Math.abs(h[0] - q[7]) < .5 && /Grenad|Molotov/.test(h[8])); if (vic.length) say(q[7], `${(TH[q[4]] || TH.other)[2]} lui ${n} lovește: ${[...new Set(vic.map(h => pName(m, h[2])))].join(', ')} (${Math.round(sum(vic.map(h => h[3])))} damage).`, 'good'); });
  }
  from = Math.max(0, from); to = Math.min(m.dur, to);
  // pasi in ordine; cei prea apropiati (sub 1.5 s) se unesc ca sa nu se piarda
  const out = [];
  for (const s of S.filter(s => s.t >= from && s.t <= to).sort((a, b) => a.t - b.t)) { const p = out[out.length - 1]; if (p && s.t - p.t < 1.5) { p.txt += ' ' + s.txt; p.v = p.v || s.v; } else out.push({...s}); }
  return {steps:out, from, to, lesson, extra};
}
let guided = null;
function guide(x, kind){
  const t = replay.querySelector('.section-title'); if (t.classList.contains('closed')) t.click();
  const g = story(cur, x); guided = {...g, x, kind};
  follow = x.n; zf = 1; view = {x0:0, y0:0, size:520};
  O.oRings = true; $('#oRings').checked = true; O.oLinks = true; $('#oLinks').checked = true;
  speed = 1; [...$('#mxSpeeds').children].forEach(b => b.classList.toggle('on', +b.dataset.s === 1));
  setT(g.from); replay.querySelector('.mx-stage').scrollIntoView({behavior:'smooth', block:'center'});
  setTimeout(() => { setPlaying(true); if (guided) { guided.hold = performance.now() + 3500; last = guided.hold; } }, 600);
}

function card(x, kind){
  if (!x) return `<div class="mx-an empty">${kind === 'bad' ? 'Nicio greșeală clară în meciul ăsta.' : 'Nicio fază ieșită din comun în meciul ăsta.'}</div>`;
  return `<div class="mx-an ${kind === 'bad' ? 'bad' : 'ok'}" data-t="${x.t}">
    <span class="h">${kind === 'bad' ? 'Cea mai proastă fază' : 'Cea mai bună fază'} · ${mmss(x.t)}</span>
    <span class="w"><b style="color:${COL[x.n]}">${esc(x.n)}</b> ${esc(x.title)}</span>
    <ul>${x.why.map(r => `<li>${esc(r)}</li>`).join('')}</ul>
    <button class="mx-btn on mx-guide" type="button" data-kind="${kind}">▶ Play: vezi faza explicată</button></div>`;
}
function renderAna(){ $('#mxAna').innerHTML = card(ANA.worst, 'bad') + card(ANA.best, 'good') + '<p class="mx-why">Calculat din telemetria meciului: cine a tras, cât damage, la ce distanță erau coechipierii și cine a reacționat.</p>'; }
function syncEvents(){}
function renderEvents(){
  EV = events(cur); ANA = analyze(cur); renderAna();
  const dur = cur.dur;
  $('#mxRibbon').innerHTML = cur.fights.map(f => `<span class="fight" style="left:${100*f.start/dur}%;width:${Math.max(.5, 100*(f.end-f.start)/dur)}%;--c:${f.result === 'W' ? C.green : C.red}"></span>`).join('') +
    EV.filter(e => e.k !== 'LAND').map(e => `<i style="left:${100*e.t/dur}%;--c:${kc(e.k)}"></i>`).join('') +
    [[ANA.worst, C.red], [ANA.best, C.green]].filter(x => x[0]).map(([x, c]) => `<b class="key" style="left:${100*x.t/dur}%;--c:${c}"></b>`).join('');
}
$('#mxAna').addEventListener('click', e => { const b = e.target.closest('.mx-guide'); if (b) { guide(b.dataset.kind === 'bad' ? ANA.worst : ANA.best, b.dataset.kind); return; } const el = e.target.closest('.mx-an[data-t]'); if (!el) return; guided = null; setPlaying(false); setT(Math.max(0, +el.dataset.t - 8)); });


const cv = $('#mxMap'), ctx = cv.getContext('2d');
let W = 800;
function resize(){ const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1); W = r.width || 800; cv.width = Math.round(W*dpr); cv.height = Math.round(W*dpr); ctx.setTransform(dpr,0,0,dpr,0,0); draw(); }
const sx = x => (x - view.x0) / view.size * W, sy = y => (y - view.y0) / view.size * W, sr = r => r / view.size * W;
function fit(){
  const P = []; cur.squad.forEach(n => pts(cur, n).forEach(p => P.push(p)));
  if (!P.length) { view = {x0:0, y0:0, size:ws(cur)}; return draw(); }
  const xs = P.map(p => p[0]), ys = P.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const size = Math.max(700, (x1-x0)*1.2, (y1-y0)*1.2);
  view = {x0:(x0+x1)/2 - size/2, y0:(y0+y1)/2 - size/2, size}; draw();
}
function focus(x, y, s){ const size = s || Math.min(view.size, 900); view = {x0:x - size/2, y0:y - size/2, size}; draw(); }
let hits = [];
function cross(x, y, c, r, w){ ctx.strokeStyle = c; ctx.lineWidth = w || 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x-r, y-r); ctx.lineTo(x+r, y+r); ctx.moveTo(x+r, y-r); ctx.lineTo(x-r, y+r); ctx.stroke(); ctx.lineCap = 'butt'; }
let placed = [];
function tag(x, y, txt, c, small){ ctx.font = (small ? '500 11px' : '600 12px') + ' "IBM Plex Mono",monospace'; const w = ctx.measureText(txt).width; const hit = (x, y) => placed.some(r => x < r[0] + r[2] && x + w + 10 > r[0] && y - 10 < r[1] + 9 && y + 8 > r[1] - 10); const cand = [[x, y], [x - w - 34, y], [x - (w + 10) / 2 - 12, y - 20], [x - (w + 10) / 2 - 12, y + 22], [x, y - 18], [x, y + 18]]; const ok = cand.find(p => !hit(p[0], p[1])); if (ok) [x, y] = ok; else while (hit(x, y)) y += 18; placed.push([x, y, w + 10]); ctx.fillStyle = 'rgba(12,14,11,.82)'; ctx.fillRect(x, y-10, w+10, 17); ctx.fillStyle = c; ctx.fillText(txt, x+5, y+3); }
/* ---- date pentru replay-ul 2D: inamici, focuri, lovituri, aruncari ---- */
const IX = (m, n) => { m._ix ??= Object.fromEntries(m.names.map((x, i) => [x.toLowerCase(), i])); return m._ix[(n || '').toLowerCase()] ?? -1; };
const isSq = (m, i) => i >= 0 && i < m.squad.length && m.names[i] === m.squad[i];
const sqOf = (m, i) => m.squad.includes(m.names[i]);
function epos(m, i, t){
  const p = m.etrack[i]; if (!p || !p.length || t < p[0][2]) return null;
  let a = 0, b = p.length - 1; while (a < b) { const c = (a + b + 1) >> 1; if (p[c][2] <= t) a = c; else b = c - 1; }
  const q = p[a], r = p[a + 1], age = t - q[2];
  if (r && r[2] - q[2] <= 20) { const f = (t - q[2]) / (r[2] - q[2]); return {x:q[0] + (r[0]-q[0])*f, y:q[1] + (r[1]-q[1])*f, age:0}; }
  return age > 45 ? null : {x:q[0], y:q[1], age};
}
const eDown = (m, n, t) => { const k = m.kd.filter(x => x.v === n && x.t <= t).pop(); if (!k || t - k.t > 40) return false; const i = IX(m, n); return !m.shots.some(q => q[1] === i && q[0] > k.t + 1 && q[0] <= t); };
function downAt(m, i, t){ if (m.edead[i] != null && t >= m.edead[i]) return false; let g = -1; for (const q of m.gro) { if (q[0] > t) break; if (q[1] === i) g = q[0]; } if (g < 0) return false; for (const q of m.rev) { if (q[0] > t) break; if (q[1] === i && q[0] > g) return false; } return true; }
const vehAt = (m, i, t) => m.veh.find(v => v[2] === i && t >= v[0] && t <= v[1]);
const jumpT = (m, i) => { m._jt ??= Object.fromEntries(m.jumps.map(j => [j[1], j[0]])); return m._jt[i]; };
const P2 = p => p ? (Array.isArray(p) ? p : [p.x, p.y]) : null;
function heading(m, i, t){ const sq = i < m.squad.length, a = P2(sq ? sample(m, m.names[i], t - 3) : epos(m, i, t - 4)), b = P2(sq ? sample(m, m.names[i], t) : epos(m, i, t)); if (!a || !b || (a[0] === b[0] && a[1] === b[1])) return -Math.PI / 2; return Math.atan2(b[1] - a[1], b[0] - a[0]); }
function car(X, Y, ang, c, kind){ if (kind === 'planor') { ctx.save(); ctx.translate(X, Y); ctx.rotate(ang); ctx.fillStyle = 'rgba(15,17,14,.92)'; ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-14, -3); ctx.lineTo(-14, 3); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(2, -22); ctx.lineTo(6, -22); ctx.lineTo(6, 22); ctx.lineTo(2, 22); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-14, -8); ctx.lineTo(-11, -8); ctx.lineTo(-11, 8); ctx.lineTo(-14, 8); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); return; } const moto = /motor|bicicletă|ATV/.test(kind), L = moto ? 12 : 16, H = moto ? 4.5 : 8.5; ctx.save(); ctx.translate(X, Y); ctx.rotate(ang); ctx.fillStyle = 'rgba(15,17,14,.92)'; ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(-L, -H, 2*L, 2*H, 3); else ctx.rect(-L, -H, 2*L, 2*H); ctx.fill(); ctx.stroke(); ctx.fillStyle = c; ctx.fillRect(L - 5, -H + 2, 3, 2*H - 4); ctx.restore(); }
const HN = {Bandage:'bandaj', FirstAid:'trusă de prim ajutor', MedKit:'medkit', EnergyDrink:'energizant', Painkiller:'painkiller', AdrenalineSyringe:'adrenalină'};
const TH = {bz:['Z', '#6f9fe8', 'grenadă de zonă'], flare:['A', '#ff5a5a', 'flare de airdrop'], nade:['G', '#f0a040', 'grenadă'], molotov:['M', '#ff6a3a', 'molotov'], smoke:['F', '#c9cbbf', 'fum'], flash:['B', '#fff7c2', 'flash'], other:['•', '#c9cbbf', 'aruncă']};
const pName = (m, i) => m.names[i] || '?';
const colOf = (m, i) => sqOf(m, i) ? (COL[m.names[i]] || C.text) : C.red;
function live(m, n, t){
  const i = IX(m, n);
  let sh = 0; for (const q of m.shots) { if (q[0] > t) break; if (q[1] === i) sh++; }
  let h = 0, d = 0; for (const q of m.hits) { if (q[0] > t) break; if (q[1] === i) { h++; d += q[3]; } }
  return {sh, h, d:Math.round(d)};
}

function draw(){
  const m = cur, t = T, S = ws(m), G = guided, clean = !!G;
  if (follow === '__squad') { const up = m.squad.map(n => status(m, n, t) === 'OK' || status(m, n, t) === 'DBNO' ? sample(m, n, t) : null).filter(Boolean); if (up.length) { const xs = up.map(p => p[0]), ys = up.map(p => p[1]); const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2; const want = Math.min(4500, Math.max(450, Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * 1.5 + 250)) * zf; const size = view.size + (want - view.size) * (playing ? .08 : 1); view = {x0:cx - size/2, y0:cy - size/2, size}; } else if (m.landings.length) { const cx = sum(m.landings.map(l => l.x)) / m.landings.length, cy = sum(m.landings.map(l => l.y)) / m.landings.length; view = {x0:cx - view.size/2, y0:cy - view.size/2, size:view.size}; } }
  else if (follow) { const p = status(m, follow, t) === 'KIA' ? (d => d && [d.x, d.y])(m.deaths.find(x => x.victim === follow)) : sample(m, follow, t); if (p) view = {...view, x0:p[0] - view.size/2, y0:p[1] - view.size/2}; }
  hits = []; ctx.clearRect(0, 0, W, W); ctx.fillStyle = '#10130f'; ctx.fillRect(0, 0, W, W);
  const im = mapImg(m);
  if (im) { ctx.save(); ctx.imageSmoothingQuality = 'high'; ctx.filter = 'saturate(.78) brightness(.86) contrast(1.04)'; ctx.drawImage(im, sx(0), sy(0), sr(S), sr(S)); ctx.restore(); }
  const g = S / 8; ctx.lineWidth = 1;
  if (view.size < 2500) { const s = g / 10; ctx.strokeStyle = 'rgba(0,0,0,.16)'; ctx.beginPath(); for (let v = Math.floor(view.x0/s)*s; v < view.x0 + view.size; v += s) { ctx.moveTo(sx(v), 0); ctx.lineTo(sx(v), W); } for (let v = Math.floor(view.y0/s)*s; v < view.y0 + view.size; v += s) { ctx.moveTo(0, sy(v)); ctx.lineTo(W, sy(v)); } ctx.stroke(); }
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); for (let i = 0; i <= 8; i++) { ctx.moveTo(sx(i*g), sy(0)); ctx.lineTo(sx(i*g), sy(S)); ctx.moveTo(sx(0), sy(i*g)); ctx.lineTo(sx(S), sy(i*g)); } ctx.stroke();
  ctx.font = '600 12px "IBM Plex Mono",monospace';
  for (let i = 0; i < 8; i++) { const cx = sx(i*g + g/2), cy = sy(i*g + g/2); ctx.fillStyle = 'rgba(12,14,11,.7)'; if (cx > 0 && cx < W) { ctx.fillRect(cx - 9, W - 22, 18, 17); ctx.fillStyle = '#ece6d3'; ctx.fillText('ABCDEFGH'[i], cx - 4, W - 9); } ctx.fillStyle = 'rgba(12,14,11,.7)'; if (cy > 0 && cy < W) { ctx.fillRect(W - 22, cy - 9, 18, 17); ctx.fillStyle = '#ece6d3'; ctx.fillText('IJKLMNOP'[i], W - 17, cy + 4); } }
  // zone de lupta (doar in modul normal)
  if (O.oFights && !clean) for (const f of m.fights) {
    if (f.start > t) continue;
    const P = m.kt.concat(m.kd).filter(k => k.t >= f.start - 2 && k.t <= f.end + 5).map(k => [k.vx, k.vy]);
    if (!P.length) continue;
    const cx = sum(P.map(p => p[0])) / P.length, cy = sum(P.map(p => p[1])) / P.length;
    ctx.fillStyle = f.result === 'W' ? 'rgba(149,177,102,.16)' : 'rgba(207,90,75,.18)'; ctx.beginPath(); ctx.arc(sx(cx), sy(cy), Math.max(16, sr(60)), 0, Math.PI*2); ctx.fill();
  }
  const zq = O.oZone && zoneAt(m, t);
  if (zq) {
    const [, bx, by, br, wx, wy, wr] = zq;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, W); ctx.arc(sx(bx), sy(by), sr(br), 0, Math.PI*2); ctx.fillStyle = 'rgba(40,80,170,.28)'; ctx.fill('evenodd');
    ctx.strokeStyle = '#5b8ee0'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(sx(bx), sy(by), sr(br), 0, Math.PI*2); ctx.stroke();
    if (wr > 0 && wr < br - 1) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx(wx), sy(wy), sr(wr), 0, Math.PI*2); ctx.stroke(); }
    ctx.restore();
  }
  if (O.oCare && !clean) {
    const lastJ = m.jumps.length ? Math.max(...m.jumps.map(j => j[0])) : -1;
    if (m.jumps.length >= 2 && t < lastJ + 20) {
      const js = [...m.jumps].sort((a, b) => a[0] - b[0]), a = js[0], b = js[js.length - 1], dx = b[2] - a[2], dy = b[3] - a[3], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2; ctx.setLineDash([10, 8]); ctx.beginPath(); ctx.moveTo(sx(a[2] - ux*S), sy(a[3] - uy*S)); ctx.lineTo(sx(b[2] + ux*S), sy(b[3] + uy*S)); ctx.stroke(); ctx.setLineDash([]);
      const v = L / Math.max(1, b[0] - a[0]), px = a[2] + ux * v * (t - a[0]), py = a[3] + uy * v * (t - a[0]);
      ctx.save(); ctx.translate(sx(px), sy(py)); ctx.rotate(Math.atan2(uy, ux)); ctx.fillStyle = '#f2eedd'; ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-10, -4); ctx.lineTo(-10, 4); ctx.closePath(); ctx.fill(); ctx.fillRect(-3, -11, 5, 22); ctx.restore();
      for (const j of m.jumps) if (j[1] < m.squad.length && t >= j[0]) { const X = sx(j[2]), Y = sy(j[3]); ctx.strokeStyle = COL[m.names[j[1]]] || C.text; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X, Y, 6, 0, Math.PI*2); ctx.stroke(); hits.push({x:X, y:Y, txt:`${mmss(j[0])} · ${m.names[j[1]]} a sărit din avion`}); }
    }
    for (const c0 of m.care) {
      if (c0[0] > t) continue; const landed = c0[1] != null && t >= c0[1], X = sx(c0[2]), Y = sy(c0[3]);
      if (X < -20 || Y < -20 || X > W + 20 || Y > W + 20) continue;
      ctx.globalAlpha = landed ? .95 : .7; ctx.fillStyle = '#2f6fd8'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.fillRect(X - 6, Y - 6, 12, 12); ctx.strokeRect(X - 6, Y - 6, 12, 12); ctx.fillStyle = '#ff5a4a'; ctx.fillRect(X - 6, Y - 1.5, 12, 3);
      if (!landed) { ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(X, Y, 14, 0, Math.PI*2); ctx.stroke(); ctx.setLineDash([]); }
      ctx.globalAlpha = 1; hits.push({x:X, y:Y, txt:landed ? `airdrop · a aterizat la ${mmss(c0[1])}` : 'airdrop în cădere'});
    }
  }
  const rz = m.red && m.red.filter(r => r[0] <= t && t - r[0] < 40).pop();
  if (rz && O.oZone) { ctx.fillStyle = 'rgba(220,40,40,.2)'; ctx.strokeStyle = 'rgba(255,70,60,.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx(rz[1]), sy(rz[2]), sr(rz[3]), 0, Math.PI*2); ctx.fill(); ctx.stroke(); }
  const ops = m.squad;
  // cine conteaza in modul ghidat: jucatorul urmarit + oamenii implicati in faza
  const inv = new Set(); if (clean) { inv.add(G.x.n); m.hits.forEach(q => { if (q[0] >= G.from && q[0] <= G.to && (pName(m, q[1]) === G.x.n || pName(m, q[2]) === G.x.n)) { inv.add(pName(m, q[1])); inv.add(pName(m, q[2])); } }); (G.extra || []).forEach(n => inv.add(n)); }
  // trasee
  if (O.oTrack) for (const n of ops) {
    const p = pts(m, n); if (!p.length) continue;
    const from = clean ? Math.max(G.from - 10, t - 30) : O.oShort ? t - 60 : -1;
    if (clean && !inv.has(n) && n !== follow) continue;
    ctx.strokeStyle = COL[n] || C.text; ctx.lineJoin = 'round';
    if (!O.oShort && !clean) { ctx.globalAlpha = .28; ctx.setLineDash([3, 4]); ctx.lineWidth = 1.2; ctx.beginPath(); p.forEach((q, i) => i ? ctx.lineTo(sx(q[0]), sy(q[1])) : ctx.moveTo(sx(q[0]), sy(q[1]))); ctx.stroke(); ctx.setLineDash([]); }
    ctx.globalAlpha = .95; ctx.lineWidth = 3; ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 3; ctx.beginPath(); let st = false;
    for (const q of p) { if (q[2] > t) break; if (q[2] < from) continue; st ? ctx.lineTo(sx(q[0]), sy(q[1])) : ctx.moveTo(sx(q[0]), sy(q[1])); st = true; }
    const now = sample(m, n, t); if (st && now && status(m, n, t) !== 'KIA') ctx.lineTo(sx(now[0]), sy(now[1]));
    ctx.stroke(); ctx.globalAlpha = 1; ctx.shadowBlur = 0;
  }
  placed = [];
  // pozitiile noastre
  const P = {};
  for (const n of ops) { const s = status(m, n, t); if (s === 'AIR') continue; const d = m.deaths.find(x => x.victim === n); const p = s === 'KIA' && d ? [d.x, d.y, 0] : sample(m, n, t); if (p) P[n] = {p, s}; }
  const fp = follow && P[follow] && P[follow].p;
  // ceilalti jucatori: rosii = s-au batut cu noi, albi = restul lobby-ului
  const E = [];
  for (let i = m.squad.length; i < m.names.length; i++) {
    const eng = i < m.neng; if (eng ? !O.oEnemy : (!O.oAll || clean)) continue;
    const jt = jumpT(m, i); if (jt != null && t < jt) continue;
    const nm = m.names[i], dt = m.edead[i];
    if (dt != null && t - dt > (eng ? 90 : 30)) continue;
    const q = epos(m, i, dt != null && t >= dt ? dt : t); if (!q) continue;
    if (clean && !inv.has(nm) && !(fp && Math.hypot(q.x - fp[0], q.y - fp[1]) < 250)) continue;
    E.push({i, nm, eng, x:q.x, y:q.y, age:q.age, dead:dt != null && t >= dt, down:downAt(m, i, t), v:vehAt(m, i, t)});
  }
  // lovituri: linie de la tragator la victima + damage
  const win = clean ? 4 : Math.max(1.4, speed * .25);
  if (O.oFire) {
    for (const q of m.hits) {
      if (q[0] > t) break; if (q[4] == null) continue; if (!clean && !O.oAll && q[1] >= m.neng && q[2] >= m.neng) continue;
      const old = t - q[0] > win; if (old && !(clean && q[0] >= G.from)) continue;
      const mine = sqOf(m, q[1]);
      if (clean && !inv.has(pName(m, q[1])) && !inv.has(pName(m, q[2]))) continue;
      const a = old ? .22 : 1 - (t - q[0]) / win * .75;
      const X1 = sx(q[4]), Y1 = sy(q[5]), X2 = sx(q[6]), Y2 = sy(q[7]);
      ctx.globalAlpha = a; ctx.strokeStyle = mine ? '#ffe08a' : '#ff6b5a'; ctx.lineWidth = 2; ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 6;
      ctx.beginPath(); ctx.moveTo(X1, Y1); ctx.lineTo(X2, Y2); ctx.stroke(); ctx.shadowBlur = 0;
      if (old) { ctx.globalAlpha = 1; continue; }
      const head = q[9] === 'Head', rise = Math.min(1, (t - q[0]) / win) * 16;
      ctx.font = `700 ${head ? 14 : 12}px "IBM Plex Mono",monospace`; ctx.fillStyle = '#000'; const tx = `-${q[3]}${head ? ' CAP' : ''}`;
      ctx.fillText(tx, X2 + 9, Y2 - 9 - rise); ctx.fillStyle = head ? '#ff4d3d' : mine ? '#ffe08a' : '#ffb3a8'; ctx.fillText(tx, X2 + 8, Y2 - 10 - rise);
      ctx.globalAlpha = 1;
    }
    // focuri trase: fulger mic la tragator
    const sw = Math.max(.5, speed * .12);
    for (const q of m.shots) {
      if (q[0] > t) break; if (t - q[0] > sw) continue;
      const nm = pName(m, q[1]); if (clean ? !inv.has(nm) : (!O.oAll && q[1] >= m.neng)) continue;
      const a = 1 - (t - q[0]) / sw, X = sx(q[2]), Y = sy(q[3]);
      ctx.globalAlpha = a; ctx.fillStyle = sqOf(m, q[1]) ? '#fff1b8' : '#ffb0a0'; ctx.beginPath(); ctx.arc(X, Y, 13, 0, Math.PI*2); ctx.globalAlpha = a * .25; ctx.fill(); ctx.globalAlpha = a; ctx.beginPath(); ctx.arc(X, Y, 4, 0, Math.PI*2); ctx.fill(); ctx.globalAlpha = 1;
    }
    // grenade / fum / molotov / flash (locul exploziei se stie cand grenada a lovit pe cineva)
    for (const q of m.throws) {
      if (q[0] > t) break;
      const et = q[7], end = q[4] === 'smoke' ? q[0] + 40 : et != null ? Math.max(et + (q[4] === 'molotov' ? 10 : 2.5), q[0] + 4) : q[0] + Math.max(5, speed);
      if (t > end) continue;
      const nm = pName(m, q[1]); if (clean ? !inv.has(nm) : (!O.oAll && q[1] >= m.neng)) continue;
      const [L, col, txt] = TH[q[4]] || TH.other, X = sx(q[2]), Y = sy(q[3]);
      if (q[4] === 'smoke' && t >= q[0] + 1.5) {
        const k = t - q[0], life = Math.min(1, (k - 1.5) / 3) * Math.min(1, (40 - k) / 6), R = Math.max(16, sr(9)) * (.6 + .4 * Math.min(1, (k - 1.5) / 4));
        const now = performance.now() / 1000;
        for (let s = 0; s < 7; s++) { const a = s * 0.9 + now * .15, d = R * .45; const cx = X + Math.cos(a) * d * (s ? 1 : 0), cy = Y + Math.sin(a) * d * (s ? 1 : 0); const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * .8); g.addColorStop(0, `rgba(225,225,218,${.55 * life})`); g.addColorStop(1, 'rgba(225,225,218,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * .8, 0, Math.PI*2); ctx.fill(); }
        hits.push({x:X, y:Y, txt:`${mmss(q[0])} · fum aruncat de ${nm} (telemetria nu spune exact unde a căzut, îl arăt lângă el)`});
      }
      if (et != null) {
        const EX = sx(q[5]), EY = sy(q[6]), mx = (X + EX) / 2, my = (Y + EY) / 2 - Math.hypot(EX - X, EY - Y) * .3;
        ctx.strokeStyle = col; ctx.lineWidth = 1.6; ctx.setLineDash([4, 4]); ctx.globalAlpha = .9; ctx.beginPath(); ctx.moveTo(X, Y); ctx.quadraticCurveTo(mx, my, EX, EY); ctx.stroke(); ctx.setLineDash([]);
        if (t < et) { const f = Math.max(0, (t - q[0]) / Math.max(.1, et - q[0])), bx = (1-f)*(1-f)*X + 2*(1-f)*f*mx + f*f*EX, by = (1-f)*(1-f)*Y + 2*(1-f)*f*my + f*f*EY; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(bx, by, 4, 0, Math.PI*2); ctx.fill(); }
        else if (q[4] === 'molotov') { ctx.globalAlpha = .55 + .15 * Math.sin(performance.now() / 120); ctx.fillStyle = 'rgba(255,90,40,.45)'; ctx.beginPath(); ctx.arc(EX, EY, Math.max(10, sr(5)), 0, Math.PI*2); ctx.fill(); ctx.strokeStyle = '#ff6a3a'; ctx.lineWidth = 2; ctx.stroke(); }
        else { const k = t - et, fl = q[4] === 'flash', R0 = Math.max(10, sr(6)), R = R0 * (1 + Math.min(1, k / 1.2) * 2.2);
          if (k < .35) { ctx.globalAlpha = 1 - k / .35; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(EX, EY, R0 * 1.6, 0, Math.PI*2); ctx.fill(); }
          ctx.globalAlpha = Math.max(0, 1 - k / 2.5); const g = ctx.createRadialGradient(EX, EY, 0, EX, EY, R); g.addColorStop(0, fl ? 'rgba(255,255,240,.9)' : 'rgba(255,230,140,.95)'); g.addColorStop(.45, fl ? 'rgba(255,255,220,.5)' : 'rgba(255,120,30,.75)'); g.addColorStop(1, 'rgba(120,40,10,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(EX, EY, R, 0, Math.PI*2); ctx.fill();
          ctx.strokeStyle = fl ? '#fffbe0' : '#ffb347'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(EX, EY, R * 1.25, 0, Math.PI*2); ctx.stroke();
          if (k < 1.6) { ctx.font = '800 16px "IBM Plex Mono",monospace'; ctx.fillStyle = '#000'; ctx.fillText(fl ? 'FLASH' : 'BUM!', EX + R * .8 + 1, EY - R * .8 + 1); ctx.fillStyle = fl ? '#fffbe0' : '#ffcf5a'; ctx.fillText(fl ? 'FLASH' : 'BUM!', EX + R * .8, EY - R * .8); } }
        ctx.globalAlpha = 1;
        hits.push({x:EX, y:EY, txt:`${mmss(et)} · ${txt} aruncată de ${nm} a lovit aici`});
      }
      if (t - q[0] < 5) {
        ctx.fillStyle = 'rgba(12,14,11,.9)'; ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X - 16, Y - 16, 9, 0, Math.PI*2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = col; ctx.font = '700 11px "IBM Plex Mono",monospace'; ctx.fillText(L, X - 19.5, Y - 12);
        if (clean || q[1] < m.neng || view.size < 900) tag(X - 4, Y - 20, `${nm} · ${txt}`, col, true);
        hits.push({x:X - 16, y:Y - 16, txt:`${mmss(q[0])} · ${nm} aruncă ${txt}`});
      }
    }
  }
  // knock-uri / kill-uri vechi (doar in modul normal; in modul ghidat doar cele din faza)
  const age = et => Math.max(.35, 1 - (t - et) / 150), inW = k => !clean || (k.t >= G.from - 1);
  if (O.oFire) for (const k of m.killPos) { if (k.t > t || !inW(k)) continue; ctx.globalAlpha = age(k.t); hits.push({x:sx(k.vx), y:sy(k.vy), txt:`${mmss(k.t)} · ${k.a} l-a omorât pe ${k.v}`}); }
  ctx.globalAlpha = 1;
  // jucatori desenati
  for (const e of E) {
    const X = sx(e.x), Y = sy(e.y), ec = e.eng ? '#d8463a' : '#ece6d3', lc2 = e.eng ? '#ff9a8c' : '#e2ddcb';
    if (X < -30 || Y < -30 || X > W + 30 || Y > W + 30) continue;
    if (e.dead) { ctx.globalAlpha = e.eng ? .85 : .55; cross(X, Y, '#e58fb0', e.eng ? 5 : 3.5, 2); ctx.globalAlpha = 1; if (e.eng && O.oNames && (clean || view.size < 1500)) tag(X + 8, Y, e.nm + ' ✝', '#e58fb0', true); hits.push({x:X, y:Y, txt:`${e.nm} · mort la ${mmss(m.edead[e.i])}`}); continue; }
    if (e.v && O.oVeh) car(X, Y, heading(m, e.i, t), ec, e.v[3]);
    ctx.globalAlpha = e.age > 8 ? .45 : e.eng ? 1 : .85;
    const r = e.eng ? 5.5 : 4;
    ctx.fillStyle = e.down ? '#3a1612' : ec; ctx.strokeStyle = '#140a08'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(X, Y, r, 0, Math.PI*2); ctx.fill(); ctx.stroke();
    if (e.down) { ctx.strokeStyle = '#ff5544'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X, Y, r + 4 + 2 * Math.sin(performance.now() / 150), 0, Math.PI*2); ctx.stroke(); }
    if (O.oNames && (e.eng ? (clean || view.size < 1500) : view.size < 700)) tag(X + 9, Y, e.nm + (e.down ? ' · JOS' : '') + (e.v && O.oVeh ? ' · ' + e.v[3] : ''), lc2, true);
    ctx.globalAlpha = 1;
    hits.push({x:X, y:Y, txt:`${e.eng ? 'inamic (s-a bătut cu noi)' : 'jucător'} ${e.nm}${e.down ? ' · la pământ' : ''}${e.v ? ' · în ' + e.v[3] + (e.v[4] === 0 ? ' (șofer)' : '') : ''}${e.age > 8 ? ` · văzut acum ${Math.round(e.age)} s` : ''}`});
  }
  // distante intre noi
  ctx.lineCap = 'butt'; ctx.lineJoin = 'miter'; ctx.shadowBlur = 0; ctx.globalAlpha = 1;
  if (O.oLinks) { const up = Object.entries(P).filter(([, v]) => v.s !== 'KIA'); ctx.font = '500 11px "IBM Plex Mono",monospace';
    for (let i = 0; i < up.length; i++) for (let j = i + 1; j < up.length; j++) {
      if (clean && up[i][0] !== follow && up[j][0] !== follow) continue;
      const a = up[i][1].p, b = up[j][1].p, d = Math.round(Math.hypot(a[0]-b[0], a[1]-b[1])); ctx.strokeStyle = d > 100 ? 'rgba(255,110,95,.75)' : 'rgba(240,236,220,.55)'; ctx.lineWidth = 1.4; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(sx(a[0]), sy(a[1])); ctx.lineTo(sx(b[0]), sy(b[1])); ctx.stroke(); ctx.setLineDash([]); const mx = (sx(a[0]) + sx(b[0])) / 2, my = (sy(a[1]) + sy(b[1])) / 2; if (Math.hypot(sx(a[0]) - sx(b[0]), sy(a[1]) - sy(b[1])) > 50) { ctx.fillStyle = 'rgba(12,14,11,.85)'; const tw = ctx.measureText(d + ' m').width; ctx.fillRect(mx - tw/2 - 3, my - 8, tw + 6, 15); ctx.fillStyle = d > 100 ? '#ff8a7a' : C.text; ctx.fillText(d + ' m', mx - tw/2, my + 3); } } }
  if (O.oRings && follow && P[follow] && P[follow].s !== 'KIA') { const [x, y] = P[follow].p; ctx.strokeStyle = 'rgba(240,236,220,.45)'; ctx.lineWidth = 1; ctx.setLineDash([2, 5]); ctx.font = '500 10px "IBM Plex Mono",monospace'; ctx.fillStyle = C.text; for (const r of [25, 50, 100]) { ctx.beginPath(); ctx.arc(sx(x), sy(y), sr(r), 0, Math.PI*2); ctx.stroke(); ctx.fillText(r + ' m', sx(x) + sr(r) * .72 + 2, sy(y) - sr(r) * .72); } ctx.setLineDash([]); }
  // noi
  for (const [n, {p, s}] of Object.entries(P)) {
    const X = sx(p[0]), Y = sy(p[1]), c = COL[n] || C.text;
    if (clean && n !== follow && !inv.has(n)) ctx.globalAlpha = .55;
    if (s === 'KIA') { cross(X, Y, '#9a9a90', 7, 3); if (O.oNames) tag(X + 10, Y, n + ' ✝', '#b8b8ad'); const d = m.deaths.find(x => x.victim === n); hits.push({x:X, y:Y, txt:`${n} mort la ${mmss(d.t)} · ${d.killer}${d.weapon ? ' · ' + wn(d.weapon) : ''}`}); ctx.globalAlpha = 1; continue; }
    const ni = IX(m, n), vv = O.oVeh && vehAt(m, ni, t), hl = O.oFire && m.heals.find(h => h[1] === ni && t >= h[0] && t - h[0] < 4);
    if (vv) car(X, Y, heading(m, ni, t), c, vv[3]);
    if (n === follow) { ctx.strokeStyle = C.gold; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X, Y, 19, 0, Math.PI*2); ctx.stroke(); }
    if (hl) { ctx.fillStyle = '#7fd66a'; ctx.fillRect(X + 9, Y - 19, 10, 3); ctx.fillRect(X + 12.5, Y - 22.5, 3, 10); }
    // inel de viata
    const hp = s === 'DBNO' ? 0 : Math.max(0, Math.min(100, p[2] || 0));
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.beginPath(); ctx.arc(X, Y, 11, 0, Math.PI*2); ctx.stroke();
    if (hp > 0) { ctx.strokeStyle = hp > 60 ? '#9fd46a' : hp > 30 ? '#f0c14a' : '#ff6a55'; ctx.beginPath(); ctx.arc(X, Y, 11, -Math.PI/2, -Math.PI/2 + Math.PI*2*hp/100); ctx.stroke(); }
    ctx.fillStyle = s === 'DBNO' ? '#2a120f' : c; ctx.strokeStyle = '#0b0c09'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X, Y, 7, 0, Math.PI*2); ctx.fill(); ctx.stroke();
    if (s === 'DBNO') { ctx.strokeStyle = '#ff4d3d'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(X, Y, 15 + 3 * Math.sin(performance.now() / 140), 0, Math.PI*2); ctx.stroke(); }
    if (O.oNames) tag(X + 14, Y, n + (s === 'DBNO' ? ' · JOS' : '') + (vv ? ` · ${vv[3] === 'planor' ? (vv[4] === 0 ? 'zboară cu planorul' : 'în planor') : (vv[4] === 0 ? 'conduce ' : 'în ') + vv[3]}` : '') + (hl ? ` · ${HN[hl[3]] || hl[3]}` : ''), s === 'DBNO' ? '#ff8a7a' : c);
    ctx.globalAlpha = 1;
    hits.push({x:X, y:Y, txt:`${n} · ${s === 'DBNO' ? 'la pământ' : Math.round(p[2]) + ' HP'} · ${grid(m, p[0], p[1])}`});
  }
  // scara
  const step = [50,100,250,500,1000,2000].find(s => s >= view.size / 6) || 2000, px = sr(step);
  ctx.fillStyle = 'rgba(12,14,11,.85)'; const bx = 12, by = W - 120; ctx.fillRect(bx, by, px + 24, 28);
  ctx.strokeStyle = C.text; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(bx + 12, by + 20); ctx.lineTo(bx + 12 + px, by + 20); ctx.moveTo(bx + 12, by + 16); ctx.lineTo(bx + 12, by + 24); ctx.moveTo(bx + 12 + px, by + 16); ctx.lineTo(bx + 12 + px, by + 24); ctx.stroke();
  ctx.fillStyle = C.text; ctx.font = '500 11px "IBM Plex Mono",monospace'; ctx.fillText(step >= 1000 ? step/1000 + ' km' : step + ' m', bx + 12, by + 12);
  // HUD + roster + callout
  $('#mxHudT').textContent = mmss(t) + ' / ' + mmss(m.dur);
  $('#mxHudM').textContent = `${MAPN[m.map] || m.map} · loc #${m.rank}`;
  const zz = zoneAt(m, t), ns = nextShrink(m, t);
  $('#mxHudZ').textContent = !zz ? 'Zona încă nu a apărut' : ns ? `Zona se strânge în ${mmss(ns - t)}` : 'Zona se strânge acum';
  roster(P, zz);
  const fe = $('#mxFeed');
  if (O.oFeed) { const fc = i => i < 0 ? C.text3 : i < m.squad.length ? (COL[m.names[i]] || C.text) : i < m.neng ? '#ff9a8c' : C.text2;
    const ks = m.feed.filter(k => k[0] <= t && t - k[0] < 30 && (!clean || inv.has(pName(m, k[1])) || inv.has(pName(m, k[2])))).slice(-5);
    fe.innerHTML = ks.map(k => `<div style="--c:${k[1] < m.squad.length && k[1] >= 0 ? C.green : k[2] < m.squad.length ? C.red : 'transparent'}"><b style="color:${fc(k[1])}">${esc(k[1] < 0 ? 'zona' : pName(m, k[1]))}</b> <span>${esc(k[5] || '✝')}</span> <b style="color:${fc(k[2])}">${esc(pName(m, k[2]))}</b></div>`).join('');
    const alive = new Set(); m.names.forEach((_, i) => { if (!(m.edead[i] != null && m.edead[i] <= t)) alive.add(i); });
  } else fe.innerHTML = '';
  const recent = EV.filter(e => BIG.has(e.k) && e.t <= t && t - e.t <= 10).pop();
  const call = $('#mxCall');
  const inFight = m.fights.find(f => t >= f.start - 2 && t <= f.end + 5);
  const key = [[ANA.worst, 'Cea mai proastă fază', C.red], [ANA.best, 'Cea mai bună fază', C.green]].find(([x]) => x && t >= x.t - 2 && t <= x.t + 12);
  if (guided) {
    const g = guided, st = g.steps.filter(s => s.t <= t), i = st.length, done = t >= g.to - .5;
    const cur1 = st[i-1], tone = cur1 && cur1.v ? (cur1.v === 'bad' ? C.red : C.green) : (g.kind === 'bad' ? C.red : C.green);
    call.hidden = false; call.style.setProperty('--c', done ? (g.kind === 'bad' ? C.red : C.green) : tone); call.classList.add('big');
    const vb = cur1 && cur1.v ? `<em class="vb ${cur1.v}">${cur1.v === 'bad' ? 'RĂU' : 'BINE'}</em> ` : '';
    call.innerHTML = done ? `<span class="t">${g.kind === 'bad' ? 'Concluzie · ce trebuia făcut' : 'Concluzie · de ce e o fază bună'}</span>${esc(g.lesson)}` : i ? `<span class="t">Pasul ${i} din ${g.steps.length} · ${mmss(cur1.t)}</span>${vb}${esc(cur1.txt)}` : '<span class="t">Pregătire</span>Pornim cu câteva secunde înainte de fază. Harta arată doar oamenii implicați.';
  } else if (key) { call.classList.remove('big'); const [x, l, c] = key; call.hidden = false; call.style.setProperty('--c', c); call.innerHTML = `<span class="t">${l} · ${mmss(x.t)}</span><b>${esc(x.n)}</b> ${esc(x.title)}. ${esc(x.why[0])}`; }
  else if (inFight && !recent) { call.classList.remove('big'); call.hidden = false; call.style.setProperty('--c', C.gold); call.innerHTML = `<span class="t">Luptă în curs · ${mmss(inFight.start)}</span>Liniile galbene sunt gloanțele noastre care lovesc, cele roșii ale inamicului.`; }
  else if (recent) { call.classList.remove('big'); call.hidden = false; call.style.setProperty('--c', kc(recent.k)); call.innerHTML = `<span class="t">${mmss(recent.t)} · ${recent.k}</span>${esc(recent.txt)}`; } else call.hidden = true;
}
function roster(P, zz){
  const m = cur, t = T;
  $('#mxRoster').innerHTML = m.squad.map(n => {
    const v = P[n], s = v ? v.s : (t < landT(m, n) ? 'AIR' : 'OK');
    const hp = v && s === 'OK' ? Math.round(v.p[2]) : s === 'DBNO' ? 0 : s === 'KIA' ? 0 : 100;
    let zone = '';
    if (zz && v && s !== 'KIA') { const out = Math.hypot(v.p[0] - zz[1], v.p[1] - zz[2]) - zz[3]; zone = out > 0 ? `în afara zonei +${Math.round(out)} m` : ''; }
    const kn = m.kd.filter(k => k.a === n && k.t <= t).length, kl = m.killPos.filter(k => k.a === n && k.t <= t).length, L = live(m, n, t);
    const stTxt = s === 'AIR' ? 'în avion' : s === 'KIA' ? 'mort' : s === 'DBNO' ? 'la pământ' : zone || hp + ' HP';
    return `<div class="mx-op${follow === n ? ' f' : ''}" data-n="${esc(n)}" style="--c:${COL[n]}"><i></i><span class="nm">${esc(n)}</span><span class="st ${s === 'DBNO' || s === 'KIA' ? 'dn' : zone ? 'out' : ''}">${stTxt}</span><span class="hp"><span style="width:${hp}%"></span></span><span class="ex"><b>${kn}</b> knock · <b>${kl}</b> kill · <b>${L.d}</b> dmg · ${L.h}/${L.sh} focuri au lovit</span></div>`;
  }).join('');
}

$('#mxRoster').addEventListener('click', e => { const el = e.target.closest('.mx-op'); if (!el) return; follow = follow === el.dataset.n ? '__squad' : el.dataset.n; if (follow && view.size > 1200) view.size = 900; draw(); });

function setT(v){ T = Math.max(0, Math.min(cur.dur, v)); $('#mxScrub').value = Math.round(T); draw(); syncEvents(); }
let last = 0;
function setPlaying(p){ playing = p; $('#mxPlay').textContent = p ? '⏸ Pauză' : '▶ Play'; $('#mxPlay').classList.toggle('on', !p); if (p) { if (T >= cur.dur) T = 0; last = performance.now(); requestAnimationFrame(tick); } }
function tick(now){
  if (!playing) return;
  const dt = Math.max(0, Math.min(.1, (now - last) / 1000)); last = Math.max(last, now);
  const nt = T + dt * speed;
  if (guided) {
    if (guided.hold && now < guided.hold) { requestAnimationFrame(tick); return; }
    const s = guided.steps.find(s => s.t > T && s.t <= nt);
    if (s) { setT(s.t); guided.hold = now + 4000; last = now + 4000; requestAnimationFrame(tick); return; }
    if (nt >= guided.to) { setT(guided.to); setPlaying(false); return; }
    setT(nt); requestAnimationFrame(tick); return;
  }
  if (O.oPause) { const e = [ANA.worst, ANA.best].filter(Boolean).find(x => x.t > T && x.t <= nt); if (e) { setT(e.t); setPlaying(false); return; } }
  if (nt >= cur.dur) { setT(cur.dur); setPlaying(false); return; }
  setT(nt); requestAnimationFrame(tick);
}
$('#mxPlay').addEventListener('click', () => setPlaying(!playing));
$('#mxBack').addEventListener('click', () => setT(T - 10));
$('#mxFwd').addEventListener('click', () => setT(T + 10));
$('#mxNext').addEventListener('click', () => { const f = cur.fights.find(f => f.start - 3 > T + .5); if (f) { setPlaying(false); setT(f.start - 3); } });
$('#mxPrev').addEventListener('click', () => { const f = cur.fights.filter(f => f.start - 3 < T - .5).pop(); if (f) { setPlaying(false); setT(Math.max(0, f.start - 3)); } });
$('#mxScrub').addEventListener('input', e => { guided = null; setT(+e.target.value); });
$('#mxRibbon').addEventListener('click', e => { const r = e.currentTarget.getBoundingClientRect(); setPlaying(false); setT((e.clientX - r.left) / r.width * cur.dur); });
$('#mxSpeeds').innerHTML = [1, 2, 5, 10, 30].map(s => `<button class="mx-btn${s === speed ? ' on' : ''}" type="button" data-s="${s}">${s}×</button>`).join('');
$('#mxSpeeds').addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (!b) return; speed = +b.dataset.s; [...$('#mxSpeeds').children].forEach(x => x.classList.toggle('on', x === b)); });
$('#mxFit').addEventListener('click', () => { guided = null; follow = '__squad'; view.size = Math.min(view.size, 1000); draw(); });
$('#mxFull').addEventListener('click', () => { follow = null; view = {x0:0, y0:0, size:ws(cur)}; draw(); });
cv.addEventListener('wheel', e => { e.preventDefault(); if (follow === '__squad') { zf = Math.min(4, Math.max(.3, zf * (e.deltaY > 0 ? 1.2 : 1/1.2))); return draw(); } const r = cv.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height; const wx = view.x0 + fx*view.size, wy = view.y0 + fy*view.size; const size = Math.min(ws(cur)*1.1, Math.max(150, view.size * (e.deltaY > 0 ? 1.2 : 1/1.2))); view = {x0:wx - fx*size, y0:wy - fy*size, size}; draw(); }, {passive:false});
let drag = null;
cv.addEventListener('pointerdown', e => { drag = {x:e.clientX, y:e.clientY, v:{...view}}; follow = null; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => {
  const r = cv.getBoundingClientRect();
  if (drag) { const k = view.size / r.width; view = {...drag.v, x0:drag.v.x0 - (e.clientX - drag.x)*k, y0:drag.v.y0 - (e.clientY - drag.y)*k}; draw(); return; }
  const mx = e.clientX - r.left, my = e.clientY - r.top, tip = $('#mxTip');
  const h = hits.reduce((b, q) => { const d = Math.hypot(q.x - mx, q.y - my); return d < 14 && (!b || d < b.d) ? {...q, d} : b; }, null);
  if (h) { tip.textContent = h.txt; tip.hidden = false; tip.style.left = Math.min(innerWidth - 310, e.clientX + 14) + 'px'; tip.style.top = (e.clientY + 14) + 'px'; } else tip.hidden = true;
});
cv.addEventListener('pointerup', () => drag = null);
cv.addEventListener('pointerleave', () => { $('#mxTip').hidden = true; });
document.body.insertAdjacentHTML('beforeend', '<div class="mx-tip" id="mxTip" hidden></div>');
$('#mxSel').innerHTML = M.map(m => `<option value="${m.no}">${label(m)}</option>`).join('');
$('#mxSel').addEventListener('change', e => select(+e.target.value));
function select(no, t, scroll){
  cur = M.find(m => m.no === no); setPlaying(false); guided = null;
  $('#mxSel').value = no; $('#mxScrub').max = cur.dur;
  $('#mxScale').innerHTML = [0, .25, .5, .75, 1].map(f => `<span>${mmss(cur.dur*f)}</span>`).join('');
  T = t ?? (Math.max(0, Math.min(...cur.landings.map(l => l.t)) - 3) || 0); $('#mxScrub').value = Math.round(T);
  renderEvents(); follow = '__squad'; view = {x0:0, y0:0, size:900}; draw();
  if (scroll) replay.scrollIntoView({behavior:'smooth', block:'start'});
}
addEventListener('resize', resize);
setInterval(() => { if (!playing && !replay.querySelector('.mx-stage').hidden && replay.querySelector('.mx-replay') && !replay.querySelector('.mx-replay').hidden) { const m = cur; if (m.squad.some(n => status(m, n, T) === 'DBNO') || m.kd.some(k => k.t <= T && T - k.t < 60)) draw(); } }, 120);

/* ---------- 6. FAZELE SERII (vizibil mereu) ---------- */
const faze = document.createElement('div'); faze.className = 'mx-sec'; faze.id = 'mxFaze';
const ALL = M.map(m => ({m, a:analyze(m)}));
const fz = (m, x, kind) => x ? `<button class="mx-fz ${kind}" type="button" data-no="${m.no}" data-kind="${kind}"><span class="k">${kind === 'bad' ? 'Cea mai proastă' : 'Cea mai bună'} · ${mmss(x.t)}</span><span class="w"><b style="color:${COL[x.n]}">${esc(x.n)}</b> ${esc(x.title)}</span><span class="pl">▶ Play</span></button>` : `<div class="mx-fz none">${kind === 'bad' ? 'Nicio greșeală clară' : 'Nicio fază ieșită din comun'}</div>`;
faze.innerHTML = `<div class="section-title">🎬 ${FOCUS ? 'Fazele tale' : 'Fazele serii'}</div>
<p class="mx-note">${FOCUS ? 'Pentru fiecare meci: cea mai proastă și cea mai bună fază a ta.' : 'Pentru fiecare meci: cea mai proastă fază și cea mai bună, câte un singur om.'} Apasă ▶ Play și harta pornește la momentul ăla, cu explicații pas cu pas.</p>
<div class="mx-fzl">${ALL.map(({m, a}) => `<div class="mx-fzr"><span class="mt">Meci ${m.no}<small>${local(m.at)} · ${MAPN[m.map] || m.map} · loc #${m.rank}</small></span>${fz(m, a.worst, 'bad')}${fz(m, a.best, 'good')}</div>`).join('')}</div>`;
replay.before(faze);
faze.addEventListener('click', e => { const b = e.target.closest('.mx-fz[data-no]'); if (!b) return; select(+b.dataset.no); guide(b.dataset.kind === 'bad' ? ANA.worst : ANA.best, b.dataset.kind); });

collapsible(replay.querySelector('.section-title'), kids(replay), true);
onOpen = resize;
// gramatica: "1 meci" / "2 meciuri" / "54 de lovituri"; "o dată" / "de 3 ori"
const deN = n => { const r = n % 100; return n >= 20 && (r === 0 || r >= 20) ? 'de ' : ''; };
const nr = (n, one, many) => n === 1 ? `1 ${one}` : `${n} ${deN(n)}${many}`;
const ori = n => n === 1 ? 'o dată' : `de ${n} ${deN(n)}ori`;
/* ---------- 7. COEZIUNE + CINE NE-A DOBORAT, in Team Verdict ---------- */
const tvBox = report.querySelector('.team-detailed-box');
if (tvBox && opts.reportType === 'team') {
  const kts = M.flatMap(m => m.kt), tr = kts.filter(k => k.traded).length;
  const firstTaken = M.filter(m => m.firstKnockTaken != null && (m.firstKnockDealt == null || m.firstKnockTaken < m.firstKnockDealt)).length;
  const md = kts.map(k => k.mate).filter(v => v != null), far = md.filter(v => v > 50).length;
  const spacing = M.flatMap(m => m.spacing.map(s => s.d));
  const cnt = key => Object.entries(kts.reduce((a, k) => (a[k[key] || 'Necunoscut'] = (a[k[key] || 'Necunoscut'] || 0) + 1, a), {})).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const host = cnt('a'), wpn = cnt('w');
  const box = document.createElement('div'); box.className = 'mx-tv';
  box.innerHTML = kts.length ? `
  <div class="mx-tvh">🤝 Coeziune echipă</div>
  <div class="mx-two">
    <div class="mx-frame mx-pad"><p class="mx-k">Răspuns în 15 s când cade un coechipier</p><div class="mx-big">${tr}<small>din ${nr(kts.length, 'knock', 'knock-uri')}</small></div>
      <div class="mx-hbars" style="margin-top:14px">${hb('Răzbunați', tr, kts.length, C.green)}${hb('Nerăzbunați', kts.length - tr, kts.length, C.red)}${hb('Primul knock: noi', M.length - firstTaken, M.length, C.green)}${hb('Primul knock: ei', firstTaken, M.length, C.red)}</div>
      <p class="mx-find">Când cade un coechipier, cel care l-a doborât e doborât de noi în 15 s în <b>${Math.round(100*tr/Math.max(1, kts.length))}%</b> din cazuri. În <b>${firstTaken} din ${M.length}</b> meciuri inamicul a dat primul knock.</p></div>
    <div class="mx-frame mx-pad"><p class="mx-k">Cel mai apropiat coechipier, când cade cineva</p><div class="mx-big">${md.length ? Math.round(median(md)) : '–'}<small>m (mediană)</small></div>
      <div class="mx-hbars" style="margin-top:14px">${[['0–10 m',0,10],['10–25 m',10,25],['25–50 m',25,50],['50–100 m',50,100],['peste 100 m',100,1e9]].map(([l, a, b]) => hb(l, md.filter(v => v >= a && v < b).length, md.length, a >= 50 ? C.red : a >= 25 ? C.gold : C.green)).join('')}</div>
      <p class="mx-find">În <b>${far} din ${md.length}</b> ${md.length === 1 ? "knock" : deN(md.length) + "knock-uri"} cel mai apropiat coechipier era la peste 50 m. Distanța obișnuită între noi în meci: <b>${spacing.length ? Math.round(median(spacing)) : '–'} m</b>.</p></div>
  </div>
  <div class="mx-tvh">🎯 Cine ne-a doborât</div>
  <div class="mx-two">
    <div class="mx-frame mx-pad"><p class="mx-k">Inamici · knock-uri pe noi</p><div class="mx-hbars">${host.map(([k, v]) => hb(k, v, host[0][1], C.red)).join('')}</div></div>
    <div class="mx-frame mx-pad"><p class="mx-k">Arme inamice · knock-uri pe noi</p><div class="mx-hbars">${wpn.map(([k, v]) => hb(k, v, wpn[0][1], C.gold)).join('')}</div></div>
  </div>` : `<div class="mx-tvh">🤝 Coeziune echipă</div><p class="mx-find">Nimeni din echipă n-a fost doborât în meciurile astea.</p>`;
  tvBox.appendChild(box);
}

/* ---------- 8. ANALIZA INDIVIDUALA din telemetrie (in cardurile AI Analysis) ---------- */
function playerFacts(n){
  const ms = M.filter(m => m.squad.includes(n));
  const F = {n, matches:ms.length, shots:0, hits:0, head:0, dmg:0, fightsIn:0, opened:0, surprised:0, react:null, trades:0, kds:0, kts:0, iso:0, nThrow:0, nHit:0, revs:0, revFire:0, dist:null, longest:0};
  const react = [], dists = [];
  for (const m of ms) {
    const i = IX(m, n), sqi = m.squad.map(x => IX(m, x));
    for (const q of m.shots) if (q[1] === i) F.shots++;
    for (const h of m.hits) if (h[1] === i) { F.dmg += h[3]; if (!/Grenad|Molotov/.test(h[8])) { F.hits++; if (h[9] === 'Head') F.head++; } }
    for (const f of m.fights) {
      const inF = q => q[0] >= f.start - 2 && q[0] <= f.end + 5;
      if (!m.shots.some(q => q[1] === i && inF(q)) && !m.hits.some(h => h[2] === i && inF(h))) continue;
      F.fightsIn++;
      const firstOur = m.shots.find(q => q[0] >= f.start - 10 && q[0] <= f.end && sqi.includes(q[1]));
      if (firstOur && firstOur[1] === i) F.opened++;
      const fh = m.hits.find(h => h[2] === i && inF(h));
      if (fh && !m.shots.some(q => q[1] === i && q[0] < fh[0] && q[0] >= fh[0] - 10)) { F.surprised++; const r = m.shots.find(q => q[1] === i && q[0] > fh[0] && q[0] - fh[0] < 20); if (r) react.push(r[0] - fh[0]); }
    }
    for (const k of m.kd) if (k.a === n) { F.kds++; F.longest = Math.max(F.longest, k.d || 0); if (m.kt.some(x => x.a === k.v && x.t <= k.t && k.t - x.t <= 15)) F.trades++; }
    for (const k of m.kt) if (k.v === n) { F.kts++; if (k.mate != null && k.mate > 50) F.iso++; }
    for (const q of m.throws) if (q[1] === i && q[4] !== 'other' && q[4] !== 'flare') { F.nThrow++; if (q[7] != null && (q[4] === 'nade' || q[4] === 'molotov')) F.nHit++; }
    for (const r of m.revives) if (r.reviver === n) { F.revs++; if (m.dmgEv.some(e => e[2] === 0 && e[0] >= r.t - 20 && e[0] <= r.t)) F.revFire++; }
    const p = m.track[n] || [];
    for (let j = 0; j < p.length; j += 3) { const t = p[j][2]; if (status(m, n, t) !== 'OK') continue; const o = m.squad.filter(x => x !== n && status(m, x, t) === 'OK').map(x => sample(m, x, t)).filter(Boolean); if (o.length) dists.push(Math.min(...o.map(q => Math.hypot(q[0] - p[j][0], q[1] - p[j][1])))); }
  }
  F.dmg = Math.round(F.dmg); F.acc = F.shots ? F.hits / F.shots : 0; F.headPct = F.hits ? F.head / F.hits : 0;
  F.react = react.length ? median(react) : null; F.dist = dists.length ? median(dists) : null;
  return F;
}
const FACTS = OPS.map(playerFacts).filter(F => F.matches);
const avgOf = k => { const v = FACTS.map(F => F[k]).filter(x => x != null && !isNaN(x)); return v.length ? sum(v) / v.length : 0; };
const TA = {acc:avgOf('acc'), headPct:avgOf('headPct'), dist:avgOf('dist')};
const pctS = v => Math.round(100 * v) + '%';
function notesFor(F){
  const ok = [], bad = [];
  if (F.fightsIn >= 2) {
    if (F.opened / F.fightsIn >= .35) ok.push(`Deschide luptele: a tras primul în ${F.opened} din ${nr(F.fightsIn, 'luptă', 'lupte')}.`);
    if (F.surprised / F.fightsIn >= .5) bad.push(`E luat prin surprindere: în ${F.surprised} din ${nr(F.fightsIn, 'luptă', 'lupte')} inamicul l-a lovit înainte să tragă el.`);
  }
  if (F.react != null && F.surprised >= 2) { if (F.react <= 1.5) ok.push(`Când e lovit primul, răspunde cu foc în ${F.react.toFixed(1).replace('.', ',')} s.`); else if (F.react >= 3) bad.push(`Când e lovit primul, răspunde abia după ${F.react.toFixed(1).replace('.', ',')} s.`); }
  if (F.shots >= 50 && TA.acc) { if (F.acc >= TA.acc * 1.2) ok.push(`Precizie ${pctS(F.acc)} (media echipei ${pctS(TA.acc)}).`); else if (F.acc <= TA.acc * .8) bad.push(`Precizie ${pctS(F.acc)}, sub media echipei (${pctS(TA.acc)}).`); }
  if (F.hits >= 20 && TA.headPct && F.headPct >= TA.headPct * 1.3) ok.push(`${pctS(F.headPct)} din lovituri în cap (echipa: ${pctS(TA.headPct)}).`);
  if (F.trades) ok.push(`A răzbunat ${ori(F.trades)} un coechipier doborât, în mai puțin de 15 s.`);
  if (F.iso >= 2) bad.push(`De ${F.iso} ${deN(F.iso)}ori a fost doborât la peste 50 m de cel mai apropiat coechipier.`);
  if (F.dist != null && TA.dist && FACTS.length > 1) { if (F.dist > TA.dist * 1.4 && F.dist > 60) bad.push(`Stă departe de echipă: în medie ${Math.round(F.dist)} m de cel mai apropiat coechipier (echipa: ${Math.round(TA.dist)} m).`); else if (F.dist < TA.dist * .8) ok.push(`Stă aproape de echipă: în medie ${Math.round(F.dist)} m de cel mai apropiat coechipier.`); }
  if (F.nHit >= 2) ok.push(`${nr(F.nHit, 'grenadă', 'grenade')} sau molotoave care au lovit, din ${nr(F.nThrow, 'aruncare', 'aruncări')}.`);
  else if (F.nThrow === 0 && F.matches >= 4) bad.push(`N-a aruncat nicio grenadă sau fum în ${nr(F.matches, 'meci', 'meciuri')}.`);
  if (F.revFire) ok.push(`${F.revFire === 1 ? 'Un revive făcut' : F.revFire + ' revive-uri făcute'} sub foc.`);
  return {ok, bad};
}
for (const card of report.querySelectorAll('.ai-card')) {
  const nmEl = card.querySelector('.ai-name'), nm = nmEl ? nmEl.textContent.trim().toLowerCase() : '';
  const F = FACTS.find(f => f.n.toLowerCase() === nm); if (!F) continue;
  const {ok, bad} = notesFor(F), msg = card.querySelector('.ai-msg'), notes = card.querySelector('.ai-notes');
  if (msg) msg.innerHTML = `<b>${F.matches}</b> ${F.matches === 1 ? 'meci' : 'meciuri'} · <b>${F.kds}</b> ${F.kds === 1 ? 'knock dat' : deN(F.kds) + 'knock-uri date'} · doborât ${F.kts === 1 ? '<b>o dată</b>' : 'de <b>' + F.kts + '</b> ' + deN(F.kts) + 'ori'} · <b>${F.hits}</b> ${deN(F.hits)}lovituri din <b>${F.shots}</b> ${deN(F.shots)}focuri`;
  if (notes) { notes.classList.add('mx-notes'); notes.innerHTML = `<div class="mx-nt ok"><b>Ce a mers</b>${ok.length ? `<ul>${ok.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p>Nimic ieșit din comun.</p>'}</div><div class="mx-nt bad"><b>De lucrat</b>${bad.length ? `<ul>${bad.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p>Nimic de reproșat.</p>'}</div><p class="mx-src">Din telemetria meciurilor: focuri, lovituri, poziții.</p>`; }
}

/* ---------- 9. POVESTEA MVP cu fapte reale ---------- */
const mvpStory = report.querySelector('.mvp-story');
const mvpF = mvpStory && FACTS.find(f => f.n.toLowerCase() === (mvpStory.dataset.mvp || '').toLowerCase());
if (mvpF) {
  const plays = ALL.filter(({a}) => a.best && a.best.n === mvpF.n).map(({m, a}) => ({m, x:a.best})).sort((p, q) => q.x.score - p.x.score);
  const L = [`În ${nr(mvpF.matches, 'meci', 'meciuri')}, <b>${esc(mvpF.n)}</b> a dat ${nr(mvpF.kds, 'knock', 'knock-uri')} și ${mvpF.dmg} damage, cu ${nr(mvpF.hits, 'lovitură', 'lovituri')} din ${nr(mvpF.shots, 'foc', 'focuri')} (${pctS(mvpF.acc)} precizie).`];
  if (mvpF.opened) L.push(`A tras primul în ${mvpF.opened} din ${nr(mvpF.fightsIn, 'luptă', 'lupte')}.`);
  if (mvpF.trades) L.push(`A răzbunat ${ori(mvpF.trades)} un coechipier doborât.`);
  if (mvpF.longest >= 100) L.push(`Cel mai lung knock: ${mvpF.longest} m.`);
  if (mvpF.nHit) L.push((mvpF.nHit === 1 ? 'O grenadă care a lovit.' : `${nr(mvpF.nHit, 'grenadă', 'grenade')} care au lovit.`));
  if (plays.length) L.push(`${plays.length === 1 ? 'Una dintre fazele bune ale serii e a lui' : plays.length + ' dintre fazele bune ale serii sunt ale lui; cea mai bună'}: ${esc(plays[0].x.title)} (meciul ${plays[0].m.no}).`);
  const end = mvpF.trades >= 2 ? 'Când cădea cineva, el era cel care răzbuna.' : mvpF.fightsIn && mvpF.opened / mvpF.fightsIn >= .4 ? 'El trăgea primul, ceilalți aflau după.' : TA.acc && mvpF.acc >= TA.acc * 1.2 ? 'Nu risipește gloanțe.' : 'Cifrele vorbesc singure.';
  mvpStory.innerHTML = `${L.join(' ')} <b style="color:var(--gold)">${end}</b>${plays.length ? `<br><button class="mx-btn on mx-mvpplay" type="button" data-no="${plays[0].m.no}">▶ Vezi faza pe hartă</button>` : ''}`;
  const pb = mvpStory.querySelector('.mx-mvpplay'); if (pb) pb.addEventListener('click', () => { select(+pb.dataset.no); guide(ANA.best, 'good'); });
}

select(cur.no);
resize();
}};