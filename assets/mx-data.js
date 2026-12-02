// Din telemetria unui meci scoate tot ce trebuie pentru replay-ul 2D si analiza fazelor:
// traseele echipei, toti jucatorii, focuri, lovituri, grenade (cu locul unde au lovit), vehicule,
// zona, airdrop, avion, kill feed, knock-uri si revive-uri, lupte, distante intre coechipieri.
// Pozitiile sunt in metri, timpii in secunde de la inceputul meciului.
window.MXData = (function(){
  const lc = s => (s || '').toLowerCase();
  const M = v => Math.round(v / 100);
  const WCLEAN = s => (s || '').replace(/^Item_Weapon_|^Weap/, '').replace(/_C$/, '').replace(/^HK416$/, 'M416').replace(/^AK47$/, 'AKM').replace(/^L6$/, 'Lynx AMR').replace(/^Mini14$/, 'Mini 14').replace(/^BerylM762$/, 'Beryl M762').replace(/^Berreta686$/, 'S686').replace(/^FamasG2$/, 'FAMAS').replace(/^ProjGrenade$/, 'Grenadă').replace(/^ProjMolotov$/, 'Molotov').replace(/^PlayerMale_A$|^PlayerFemale_A$/, 'Pumn').replace(/^BP_/, '').replace(/_(A_)?\d+.*$/, '');
  const TH = s => /SmokeBomb/.test(s) ? 'smoke' : /Molotov/.test(s) ? 'molotov' : /FlashBang/.test(s) ? 'flash' : /BluezoneGrenade/.test(s) ? 'bz' : /PackageFlare|HandFlare/.test(s) ? 'flare' : /Grenade|Sticky|C4|M79/.test(s) ? 'nade' : 'other';
  const VK = id => /Aircraft|Redeploy|Parachute/.test(id) ? null : /Motorglider/.test(id) ? 'planor' : /Boat|AquaRail/.test(id) ? 'barcă' : /Bicycle|FbrBike/.test(id) ? 'bicicletă' : /Motorbike|RoadGlide|Scooter|TukTuk/.test(id) ? 'motor' : /ATV/.test(id) ? 'ATV' : /Buggy/.test(id) ? 'buggy' : /Pickup/.test(id) ? 'pickup' : /Uaz/.test(id) ? 'UAZ' : /Dacia/.test(id) ? 'Dacia' : /Mirado/.test(id) ? 'Mirado' : /Coupe/.test(id) ? 'coupe' : /Brdm/i.test(id) ? 'BRDM' : /Pony/.test(id) ? 'Pony' : /Blanc/.test(id) ? 'Blanc' : /Snow/.test(id) ? 'snowmobil' : 'mașină';

  // meta: {id, at (ms), map (ex. Desert_Main), dur (s), rank, squad: [nume din echipa noastra]}
  function build(tel, meta){
    const sq = new Set(meta.squad.map(lc)), inSq = n => sq.has(lc(n));
    const start = Date.parse((tel.find(e => e && e._T === 'LogMatchStart') || tel.find(e => e && e._D))._D);
    const ts = e => Math.round((Date.parse(e._D) - start) / 1000);
    const td = e => Math.round((Date.parse(e._D) - start) / 100) / 10;

    // 1. cine s-a batut cu noi (au dat sau au luat damage de la echipa)
    const eng = new Map();
    for (const e of tel) if (e._T === 'LogPlayerTakeDamage' && e.damage > 0 && e.attacker && e.attacker.name && e.victim && e.victim.name && inSq(e.attacker.name) !== inSq(e.victim.name)) { const n = inSq(e.attacker.name) ? e.victim.name : e.attacker.name; if (!eng.has(lc(n))) eng.set(lc(n), n); }
    const names = [...meta.squad, ...eng.values()], idx = {}; names.forEach((n, i) => { idx[lc(n)] = i; });
    const neng = names.length, nsq = meta.squad.length;
    const team = {};
    const I = n => { if (!n) return -1; const k = lc(n); if (idx[k] == null) { idx[k] = names.length; names.push(n); } return idx[k]; };
    const seen = c => { if (c && c.name) { const i = I(c.name); if (c.teamId != null) team[i] = c.teamId; return i; } return -1; };

    const landings = [], deaths = [], kd = [], kt = [], killPos = [], revives = [], track = {}, zones = [], dmgEv = [], zoneRaw = [], fightEv = [];
    const shots = [], hits = [], throws = [], etrack = {}, edead = {}, veh = [], care = [], red = [], jumps = [], feed = [], heals = [], gro = [], rev = [];
    const thById = new Map(), rides = {};
    const ep = (i, loc, tt, v) => { if (i < nsq || !loc) return; (etrack[i] || (etrack[i] = [])).push([M(loc.x), M(loc.y), tt, v ? 1 : 0]); };
    let lastZ = -99;

    for (const e of tel) {
      if (!e || !e._T || !e._D) continue;
      switch (e._T) {
        case 'LogPlayerPosition': {
          const c = e.character, i = seen(c); if (i < 0) break;
          if (i < nsq) { if (e.elapsedTime > 0) (track[c.name] || (track[c.name] = [])).push([M(c.location.x), M(c.location.y), ts(e), Math.round(c.health)]); }
          else if (ts(e) > 0) ep(i, c.location, ts(e), c.isInVehicle && e.vehicle && VK(e.vehicle.vehicleId || ''));
          break; }
        case 'LogParachuteLanding': if (inSq(e.character && e.character.name)) landings.push({n:e.character.name, x:M(e.character.location.x), y:M(e.character.location.y), t:ts(e)}); break;
        case 'LogGameStatePeriodic': {
          const g = e.gameState || {}, tt = ts(e);
          if (tt - lastZ >= 20 && g.safetyZoneRadius > 0) { lastZ = tt; zones.push([tt, M(g.safetyZonePosition.x), M(g.safetyZonePosition.y), M(g.safetyZoneRadius), M(g.poisonGasWarningPosition.x), M(g.poisonGasWarningPosition.y), M(g.poisonGasWarningRadius)]); }
          if (g.redZoneRadius > 0 && g.redZonePosition) { const r = [tt, M(g.redZonePosition.x), M(g.redZonePosition.y), M(g.redZoneRadius)], p = red[red.length - 1]; if (!p || p[1] !== r[1] || p[2] !== r[2]) red.push(r); }
          break; }
        case 'LogPlayerAttack': {
          const i = seen(e.attacker); if (i < 0 || !e.weapon || e.weapon.category !== 'Weapon') break;
          shots.push([td(e), i, M(e.attacker.location.x), M(e.attacker.location.y)]); ep(i, e.attacker.location, td(e)); break; }
        case 'LogPlayerUseThrowable': {
          const i = seen(e.attacker); if (i < 0) break;
          const q = [td(e), i, M(e.attacker.location.x), M(e.attacker.location.y), TH(e.weapon && e.weapon.itemId), null, null, null];
          throws.push(q); thById.set(e.attacker.name + '#' + e.attackId, q); ep(i, e.attacker.location, td(e)); break; }
        case 'LogPlayerTakeDamage': {
          const a = seen(e.attacker), v = seen(e.victim), cat = e.damageTypeCategory || '';
          if (/Explosion_Grenade|Molotov|Fire|Sticky|C4|M79/i.test(cat) && e.attacker) { const q = thById.get(e.attacker.name + '#' + e.attackId); if (q && q[5] == null) { q[5] = M(e.victim.location.x); q[6] = M(e.victim.location.y); q[7] = td(e); } }
          if (!(e.damage > 0)) break;
          if (v >= 0 && v < nsq && cat === 'Damage_BlueZone') { zoneRaw.push([ts(e), e.victim.name, e.damage]); break; }
          if (a < 0 || v < 0 || a === v || (team[a] != null && team[a] === team[v])) break;
          hits.push([td(e), a, v, Math.round(e.damage), e.attacker.location ? M(e.attacker.location.x) : null, e.attacker.location ? M(e.attacker.location.y) : null, M(e.victim.location.x), M(e.victim.location.y), WCLEAN(e.damageCauserName), (e.damageReason || '').replace('Shot', '')]);
          ep(a, e.attacker.location, td(e)); ep(v, e.victim.location, td(e));
          const ia = a < nsq, iv = v < nsq;
          if (ia !== iv) {
            const me = ia ? e.attacker.name : e.victim.name, en = ia ? e.victim.name : e.attacker.name, pos = ia ? e.victim.location : e.attacker.location;
            dmgEv.push([ts(e), me, ia ? 1 : 0, Math.round(e.damage), en, pos ? M(pos.x) : null, pos ? M(pos.y) : null]);
            fightEv.push({t:ts(e), out:ia, dmg:e.damage});
          }
          break; }
        case 'LogPlayerMakeGroggy': {
          const v = seen(e.victim), a = seen(e.attacker); gro.push([td(e), v]); ep(v, e.victim && e.victim.location, td(e));
          const row = {t:ts(e), ax:e.attacker && e.attacker.location ? M(e.attacker.location.x) : null, ay:e.attacker && e.attacker.location ? M(e.attacker.location.y) : null, vx:M(e.victim.location.x), vy:M(e.victim.location.y), w:WCLEAN(e.damageCauserName), d:Math.round((e.distance || 0) / 100)};
          if (v >= 0 && v < nsq) kt.push({...row, v:e.victim.name, a:(e.attacker && e.attacker.name) || '?'});
          else if (a >= 0 && a < nsq) kd.push({...row, a:e.attacker.name, v:e.victim && e.victim.name});
          break; }
        case 'LogPlayerRevive': { const v = seen(e.victim); seen(e.reviver); rev.push([td(e), v]); if (inSq(e.reviver && e.reviver.name)) revives.push({t:ts(e), reviver:e.reviver.name, victim:e.victim.name}); break; }
        case 'LogPlayerKillV2': {
          const v = seen(e.victim), kc = (e.finisher && e.finisher.name) ? e.finisher : e.killer, k = kc && kc.name ? seen(kc) : -1;
          const di = e.killerDamageInfo || e.finishDamageInfo || {};
          edead[v] = td(e); ep(v, e.victim && e.victim.location, td(e));
          feed.push([td(e), k, v, M(e.victim.location.x), M(e.victim.location.y), WCLEAN((e.finishDamageInfo || {}).damageCauserName || di.damageCauserName || '')]);
          if (v >= 0 && v < nsq) deaths.push({t:ts(e), victim:e.victim.name, killer:(e.killer && e.killer.name) || (e.finisher && e.finisher.name) || (di.damageReason === 'NonSpecific' ? 'Zona' : '?'), weapon:WCLEAN(di.damageCauserName || ''), x:M(e.victim.location.x), y:M(e.victim.location.y), cat:di.damageTypeCategory});
          else if (k >= 0 && k < nsq) killPos.push({t:ts(e), a:kc.name, v:e.victim && e.victim.name, vx:M(e.victim.location.x), vy:M(e.victim.location.y)});
          break; }
        case 'LogVehicleRide': { const i = seen(e.character), k = VK((e.vehicle && e.vehicle.vehicleId) || ''); if (i < 0 || !k) break; rides[i] = [td(e), null, i, k, e.seatIndex || 0]; break; }
        case 'LogVehicleLeave': {
          const i = seen(e.character); if (i < 0) break;
          if (/Aircraft/.test((e.vehicle && e.vehicle.vehicleId) || '')) { if (!jumps.some(j => j[1] === i)) jumps.push([td(e), i, M(e.character.location.x), M(e.character.location.y)]); break; }
          const r = rides[i]; if (r) { r[1] = td(e); veh.push(r); delete rides[i]; } break; }
        case 'LogCarePackageSpawn': if (e.itemPackage) care.push([td(e), null, M(e.itemPackage.location.x), M(e.itemPackage.location.y)]); break;
        case 'LogCarePackageLand': {
          if (!e.itemPackage) break; const x = M(e.itemPackage.location.x), y = M(e.itemPackage.location.y);
          const c = care.filter(c => c[1] == null).sort((a, b) => Math.hypot(a[2] - x, a[3] - y) - Math.hypot(b[2] - x, b[3] - y))[0];
          if (c) { c[1] = td(e); c[2] = x; c[3] = y; } else care.push([td(e), td(e), x, y]); break; }
        case 'LogItemUse': { const i = seen(e.character); if (i < 0 || i >= nsq) break; const sc = e.item && e.item.subCategory; if (sc === 'Heal' || sc === 'Boost') heals.push([td(e), i, sc === 'Heal' ? 'heal' : 'boost', (e.item.itemId || '').replace(/^Item_(Heal|Boost)_/, '').replace(/_C$/, '')]); break; }
      }
    }
    for (const r of Object.values(rides)) { r[1] = meta.dur; veh.push(r); }
    for (const k in etrack) etrack[k].sort((a, b) => a[2] - b[2]);
    for (const k in track) track[k].sort((a, b) => a[2] - b[2]);

    // lupte: schimburi de damage separate de pauze mai mari de 30 s (minim 150 damage schimbat)
    const fights = []; let cur = null;
    for (const d of fightEv.sort((a, b) => a.t - b.t)) {
      if (!cur || d.t - cur.end > 30) { cur = {start:d.t, end:d.t, dealt:0, taken:0}; fights.push(cur); }
      cur.end = d.t; if (d.out) cur.dealt += d.dmg; else cur.taken += d.dmg;
    }
    for (const f of fights) {
      f.knocksDealt = kd.filter(k => k.t >= f.start - 2 && k.t <= f.end + 5).length;
      f.knocksTaken = kt.filter(k => k.t >= f.start - 2 && k.t <= f.end + 5).length;
      f.dealt = Math.round(f.dealt); f.taken = Math.round(f.taken);
      f.result = f.knocksDealt > f.knocksTaken ? 'W' : f.knocksDealt < f.knocksTaken ? 'L' : (f.dealt >= f.taken ? 'W' : 'L');
    }
    // pozitia unui coechipier la un moment (cel mai apropiat esantion, maxim 15 s distanta)
    const near = (n, t) => { const p = track[n]; if (!p || !p.length) return null; let b = p[0]; for (const q of p) if (Math.abs(q[2] - t) < Math.abs(b[2] - t)) b = q; return Math.abs(b[2] - t) <= 15 && b[3] > 0 ? b : null; };
    for (const k of kt) {
      k.traded = kd.concat(killPos).some(d => lc(d.v) === lc(k.a) && d.t >= k.t && d.t - k.t <= 15);
      const others = meta.squad.filter(n => lc(n) !== lc(k.v)).map(n => near(n, k.t)).filter(Boolean);
      k.mate = others.length ? Math.round(Math.min(...others.map(p => Math.hypot(p[0] - k.vx, p[1] - k.vy)))) : null;
    }
    const spacing = [], landT = Math.max(0, ...landings.map(l => l.t));
    for (let s = landT + 10; s < meta.dur; s += 10) {
      const pts = meta.squad.map(n => near(n, s)).filter(Boolean); if (pts.length < 2) continue;
      let sum = 0, c = 0; for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) { sum += Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]); c++; }
      spacing.push({t:s, d:Math.round(sum / c)});
    }
    const zb = {}; for (const [tt, n, v] of zoneRaw) { const k = n + '|' + Math.floor(tt / 10); zb[k] = (zb[k] || 0) + v; }
    const zoneEv = Object.entries(zb).map(([k, v]) => { const p = k.lastIndexOf('|'); return [+k.slice(p + 1) * 10, k.slice(0, p), v]; }).sort((a, b) => a[0] - b[0]);
    return {
      id:meta.id, at:meta.at, map:meta.map, dur:meta.dur, rank:meta.rank, squad:meta.squad,
      landings, deaths, revives, fights:fights.filter(f => f.dealt + f.taken >= 150), spacing,
      firstKnockDealt:kd.length ? kd[0].t : null, firstKnockTaken:kt.length ? kt[0].t : null,
      track, zones, kd, kt, killPos, dmgEv, zoneEv,
      names, neng, teams:names.map((_, i) => team[i] != null ? team[i] : -1), shots, hits, throws, etrack, edead, veh, care, red, jumps, feed, heals, gro, rev
    };
  }
  return {build};
})();
