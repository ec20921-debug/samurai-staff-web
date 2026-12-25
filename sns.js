/* 発信（Facebook リール）の画面 — 2026-12-25 Daisuke「名鑑の中で、目で見て分かるダッシュボードがあるといい」
   データは社内の道具が毎日作って、Supabase の sns_dashboard に1行で入れる。画面は読むだけ。
   見られるのは役割「全部」「経営」だけ（表の RLS で守る）。
   投稿を下げるのは Facebook の画面で Daisuke がする。ここからは消さない。 */
(() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n = (v) => (typeof v === 'number' ? Math.round(v).toLocaleString('ja-JP') : '—');
  const ic = (k, c) => window.icon(k, c);
  const WD = '日月火水木金土';
  const C = { auto: '#a87a1e', direct: '#1f6feb', early: '#cfc8b8' };   // 2色の見分けやすさは検証済み（色覚の違い・コントラスト）
  const NAME = { auto: '自動の投稿', direct: '直接アップ', early: '前の時期の自動投稿' };
  const kindOf = (r) => (r.early ? 'early' : r.kind === 'direct' ? 'direct' : 'auto');
  const okLink = (u) => (/^https:\/\/(www\.)?facebook\.com\//.test(String(u || '')) ? u : '');
  const okImg = (u) => (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(String(u || '')) ? u : '');
  const median = (xs) => { const a = xs.filter((x) => typeof x === 'number').sort((p, q) => p - q); return a.length ? (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2 : null; };
  const dt = (s) => { const d = new Date(s); return Number.isNaN(d.getTime()) ? null : d; };
  // 時刻はプノンペン時間で出す（見る人のパソコンの時間に左右されない）
  const pp = (s) => { const d = dt(s); if (!d) return null; const t = new Date(d.getTime() + 7 * 3600e3); return { m: t.getUTCMonth() + 1, d: t.getUTCDate(), w: WD[t.getUTCDay()], h: t.getUTCHours(), mi: String(t.getUTCMinutes()).padStart(2, '0'), ms: d.getTime() }; };
  const day = (s) => { const p = pp(s); return p ? `${p.m}/${p.d}（${p.w}）` : '—'; };

  let data = null, at = 0, filter = 'all', sort = 'new', asTable = false, shown = 0, alive = () => false, root = null, ro = null, gen = 0;

  const stale = (d) => { const t = dt(d.at); return !t || Date.now() - t > 40 * 3600e3; }; // 毎日の更新が1日以上抜けたら「止まっている」とみなす
  function status(d) {
    const v = d.visible || {}, unk = Number(v.unknown) || 0, fresh = !stale(d), seen = fresh && v.all && v.yes === v.all, days = Number(d.days_ahead) || 0, meas = d.measured ? Math.floor((Date.now() - new Date(`${d.measured}T00:00:00+07:00`)) / 864e5) : 99;
    const it = (ok, label, value) => `<li class="${ok ? 'is-ok' : 'is-bad'}">${ic(ok ? 'checkc' : 'alert')}<span>${label}</span><b>${value}</b></li>`;
    return `${fresh ? '' : `<p class="sns-stale" role="alert">${ic('alert')}数字の更新が ${day(d.at)} から止まっています。会社のパソコンが動いているかを確かめてください。</p>`}<ul class="sns-status">
      ${it(seen, '一般の人に見える', v.all ? `直近 ${n(v.yes)} / ${n(v.all)}本${unk ? `（${n(unk)}本は確認できず）` : ''}` : '—')}
      ${it(fresh && days >= 2, '夕方の予約', `あと${n(days)}日分`)}
      ${it(meas < 8, '最後の測定', d.measured ? day(`${d.measured}T12:00:00+07:00`) : '—')}
      <li class="is-info">${ic('calendar')}<span>次の自動の回</span><b>${d.next_run ? day(`${d.next_run}T12:00:00+07:00`) : '—'}</b></li>
    </ul>`;
  }

  const days = (d) => Number(d.days) || 45;
  function tiles(d, reels) {
    const ago = (r) => (Date.now() - dt(r.when)) / 864e5, week = reels.filter((r) => !r.gone && ago(r) < 7);
    const ripe = reels.filter((r) => !r.gone && !r.early && kindOf(r) === 'auto' && ago(r) >= 3 && ago(r) < 28 && typeof r.plays === 'number'); // 週次レビューと同じ「公開3日以上」
    const plays = week.reduce((a, r) => a + (r.plays || 0), 0), med = median(ripe.map((r) => r.plays)), pct = med === null ? 0 : Math.min(1, med / d.goal);
    // 28日前にいちばん近い記録と比べる（記録の間隔がそろっていないため）。何日からの差かも出す
    const f = d.followers || [], last = f[f.length - 1], now = last ? last.n : null, tm = (p) => new Date(`${p.d}T00:00:00Z`).getTime();
    const base = f.slice(0, -1).reduce((b, p) => (!b || Math.abs(tm(last) - tm(p) - 28 * 864e5) < Math.abs(tm(last) - tm(b) - 28 * 864e5) ? p : b), null);
    const best = reels.filter((r) => !r.gone && typeof r.plays === 'number').sort((a, b) => b.plays - a.plays)[0];
    return `<div class="card sns-tiles">
      <div class="sns-tile sns-hero"><span>この7日に出した分の再生</span><b>${n(plays)}<small>回</small></b><em>${n(week.length)}本の合計</em></div>
      <div class="sns-tile"><span>自動の投稿 1本あたり</span><b>${med === null ? '—' : `${n(med)}<small>回</small>`}</b>
        <div class="sns-meter" role="img" aria-label="目標 ${n(d.goal)}回に対して ${med === null ? '—' : n(med)}回"><i style="width:${Math.round(pct * 100)}%"></i></div>
        <em>${med === null ? '公開から3日たつと出ます。' : `直近${n(ripe.length)}本の真ん中の値。`}目標 ${n(d.goal)}回</em></div>
      <div class="sns-tile"><span>フォロワー</span><b>${n(now)}<small>人</small></b><em>${base ? `${day(`${base.d}T12:00:00+07:00`)}から ${now - base.n >= 0 ? '+' : ''}${n(now - base.n)}人` : ''}</em></div>
      ${best ? `<a class="sns-tile sns-best" ${okLink(best.link) ? `href="${esc(best.link)}" target="_blank" rel="noopener noreferrer"` : ''}>${okImg(best.img) ? `<img src="${best.img}" alt="">` : ''}
        <div><span>直近${days(d)}日でいちばん見られた回</span><b>${n(best.plays)}<small>回</small></b><em>${day(best.when)} ${esc(best.title)}</em></div></a>` : ''}
    </div>`;
  }

  function chartCard(d, reels) {
    const kinds = ['auto', 'direct', 'early'].filter((k) => reels.some((r) => kindOf(r) === k));
    return `<section class="card card-pad sns-chart-card"><div class="sns-card-head"><div><h2>1本ごとの再生</h2><p>直近${days(d)}日。${asTable ? '新しい順。題名を押すと Facebook で開きます' : '左が古い・右が新しい。棒を押すと Facebook で開きます'}</p></div>
        <div class="seg" role="group" aria-label="グラフと表の切り替え"><button type="button" class="${asTable ? '' : 'on'}" data-sns="chart" aria-pressed="${!asTable}">グラフ</button><button type="button" class="${asTable ? 'on' : ''}" data-sns="table" aria-pressed="${asTable}">表</button></div></div>
      ${asTable ? '' : `<ul class="sns-legend">${kinds.map((k) => `<li><i style="background:${C[k]}"></i>${NAME[k]}</li>`).join('')}${reels.some((r) => r.gone && typeof r.plays === 'number') ? `<li><i style="background:${C.auto};opacity:.45"></i>薄い色は、下げた回</li>` : ''}</ul>`}
      ${asTable ? table(reels) : '<div class="sns-plot" id="snsPlot"></div>'}${d.early_note && kinds.includes('early') ? `<p class="sns-note">${esc(asTable ? d.early_note.replace(/^灰色は/, '「前の時期の自動投稿」は') : d.early_note)}</p>` : ''}</section>`;
  }
  function table(reels) {
    return `<div class="sns-table-wrap"><table class="sns-table"><thead><tr><th>公開</th><th>題名</th><th>出し方</th><th>見た目</th><th class="num">再生</th><th class="num">平均視聴</th><th class="num">フォロー</th></tr></thead><tbody>
      ${reels.map((r) => `<tr class="${r.gone ? 'is-gone' : ''}"><td>${day(r.when)}</td><td>${okLink(r.link) ? `<a href="${esc(r.link)}" target="_blank" rel="noopener noreferrer">${esc(r.title)}</a>` : esc(r.title)}${r.gone ? ' <span class="badge badge-mute">下げた</span>' : ''}</td>
        <td>${NAME[kindOf(r)]}</td><td>${esc(r.look || '—')}</td><td class="num">${n(r.plays)}</td><td class="num">${typeof r.avg === 'number' ? `${r.avg.toFixed(1)}秒` : '—'}</td><td class="num">${n(r.follow)}</td></tr>`).join('')}
    </tbody></table></div>`;
  }

  // 棒グラフ。幅は入れ物に合わせて描き直す。目標は破線。目標の文字は低い棒の上に置き、置ける場所が無い時だけ右の外に出す
  function drawBars(el, reels, goal, R = 8) {
    const rs = [...reels].filter((r) => typeof r.plays === 'number').reverse(), W = Math.max(280, el.clientWidth), H = 260, L = 40, T = 26, B = 30, iw = W - L - R, ih = H - T - B;
    if (!rs.length) { el.innerHTML = '<p class="empty">まだ数字がありません。</p>'; return; }
    const top = Math.max(goal, ...rs.map((r) => r.plays)), step = [25, 50, 100, 200, 250, 500, 1000, 2000, 5000].find((x) => top / x <= 5) || Math.ceil(top / 5), max = Math.ceil(top / step) * step;
    const y = (v) => T + ih * (1 - v / max), band = iw / rs.length, bw = Math.min(24, Math.max(4, band - 4)), x = (i) => L + band * i + (band - bw) / 2;
    const bar = (r, i) => { const h = Math.max(2, ih * r.plays / max), rr = Math.min(4, bw / 2, h), X = x(i), Y = T + ih - h; return `M${X},${T + ih}V${Y + rr}Q${X},${Y} ${X + rr},${Y}H${X + bw - rr}Q${X + bw},${Y} ${X + bw},${Y + rr}V${T + ih}Z`; };
    let ticks = ''; for (let v = 0; v <= max; v += step) ticks += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="g"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v.toLocaleString('ja-JP')}</text>`;
    const bestI = rs.reduce((b, r, i) => (r.plays > rs[b].plays ? i : b), 0), xlab = []; let lastX = -99, lastD = '';
    rs.forEach((r, i) => { const p = pp(r.when), cx = x(i) + bw / 2, t = p ? `${p.m}/${p.d}` : ''; if (t && t !== lastD && cx - lastX >= 46 && cx < W - 14) { xlab.push(`<text x="${cx}" y="${H - 10}" text-anchor="middle">${t}</text>`); lastX = cx; lastD = t; } });
    const need = Math.ceil(84 / band), free = rs.findIndex((_, i) => i + need <= rs.length && rs.slice(i, i + need).every((r) => r.plays < goal * .95));
    if (free < 0 && R === 8) { drawBars(el, reels, goal, 58); return; }
    const goalT = R === 8 ? `<text x="${L + band * free + 4}" y="${y(goal) - 7}" class="goal-t">目標 ${n(goal)}回</text>` : `<text x="${W - R + 6}" y="${y(goal) - 3}" class="goal-t">目標</text><text x="${W - R + 6}" y="${y(goal) + 12}" class="goal-t">${n(goal)}回</text>`;
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="group" aria-label="1本ごとの再生の棒グラフ。目標 ${goal}回">
      ${ticks}
      ${rs.map((r, i) => `<g class="b" tabindex="0" role="link" data-i="${i}" aria-label="${esc(`${day(r.when)} ${r.title} ${n(r.plays)}回`)}"><rect x="${L + band * i}" y="${T}" width="${band}" height="${ih}" fill="transparent"/><path d="${bar(r, i)}" fill="${C[kindOf(r)]}" ${r.gone ? 'opacity=".45"' : ''}/></g>`).join('')}
      <line x1="${L}" x2="${W - R}" y1="${y(goal)}" y2="${y(goal)}" class="goal"/>${goalT}
      <text x="${Math.min(W - R - 14, x(bestI) + bw / 2)}" y="${y(rs[bestI].plays) - 7}" text-anchor="middle" class="v">${n(rs[bestI].plays)}</text>
      ${xlab.join('')}
    </svg><div class="sns-tip" hidden></div>`;
    const tip = el.querySelector('.sns-tip');
    const show = (i) => {
      const r = rs[i], p = pp(r.when); tip.replaceChildren();
      if (okImg(r.img)) { const im = document.createElement('img'); im.src = r.img; im.alt = ''; tip.append(im); }
      const box = document.createElement('div'), add = (tag, t, c) => { const e = document.createElement(tag); e.textContent = t; if (c) e.className = c; box.append(e); };
      add('b', `${n(r.plays)}回`); add('span', r.title); add('small', `${p.m}/${p.d}（${p.w}）${p.h}:${p.mi}・${r.gone ? '下げた回' : NAME[kindOf(r)]}`);
      if (typeof r.avg === 'number') add('small', `平均 ${r.avg.toFixed(1)}秒 見られた`);
      if (r.look) add('small', r.look);
      tip.append(box); tip.hidden = false;
      const w = tip.offsetWidth, cx = x(i) + bw / 2; tip.style.left = `${Math.max(0, Math.min(W - w, cx + 14 + w > W ? cx - w - 14 : cx + 14))}px`; tip.style.top = `${T}px`;
    };
    el.querySelectorAll('.b').forEach((g) => {
      const i = Number(g.dataset.i), go = () => { const u = okLink(rs[i].link); if (u) window.open(u, '_blank', 'noopener,noreferrer'); };
      g.addEventListener('pointerenter', () => show(i)); g.addEventListener('focus', () => show(i));
      g.addEventListener('pointerleave', () => { tip.hidden = true; }); g.addEventListener('blur', () => { tip.hidden = true; });
      g.addEventListener('click', go); g.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    });
  }

  function drawLine(el, f) {
    if (f.length < 2) { el.innerHTML = '<p class="empty">数字がたまると、ここに推移が出ます。</p>'; return; }
    const W = Math.max(260, el.clientWidth), H = 190, L = 40, R = 44, T = 16, B = 28, lo = Math.min(...f.map((p) => p.n)), hi = Math.max(...f.map((p) => p.n)), step = Math.max(1, [1, 2, 5, 10, 20, 50, 100, 200, 500].find((s) => (hi - lo + 2) / s <= 4) || 1000);
    const a = Math.floor(lo / step) * step, z = Math.ceil((hi + .1) / step) * step, t = f.map((p) => new Date(`${p.d}T00:00:00Z`).getTime()), x = (i) => L + (W - L - R) * (t[i] - t[0]) / Math.max(1, t[t.length - 1] - t[0]), y = (v) => T + (H - T - B) * (1 - (v - a) / (z - a));
    let g = ''; for (let v = a; v <= z; v += step) g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="g"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${n(v)}</text>`;
    const last = f.length - 1, lab = (i) => { const [, m, d] = String(f[i].d).split('-').map(Number); return `${n(m)}/${n(d)}`; };
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="フォロワーの推移。${lab(0)} ${n(f[0].n)}人から ${lab(last)} ${n(f[last].n)}人">${g}
      <path d="M${f.map((p, i) => `${x(i)},${y(p.n)}`).join('L')}" fill="none" stroke="${C.auto}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      <line class="cross" y1="${T}" y2="${H - B}" hidden/><circle class="dot" r="5" cx="${x(last)}" cy="${y(f[last].n)}" fill="${C.auto}" stroke="#fff" stroke-width="2"/>
      <text x="${x(last) + 10}" y="${y(f[last].n) + 4}" class="v">${n(f[last].n)}</text><text x="${L}" y="${H - 8}">${lab(0)}</text><text x="${x(last)}" y="${H - 8}" text-anchor="middle">${lab(last)}</text></svg><div class="sns-tip" hidden></div>`;
    const tip = el.querySelector('.sns-tip'), cross = el.querySelector('.cross'), dot = el.querySelector('.dot');
    el.onpointermove = (e) => {
      const px = e.clientX - el.getBoundingClientRect().left; let i = 0; f.forEach((_, k) => { if (Math.abs(x(k) - px) < Math.abs(x(i) - px)) i = k; });
      cross.hidden = false; cross.removeAttribute('hidden'); cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(f[i].n));
      tip.replaceChildren(); const b = document.createElement('b'), s = document.createElement('small'), box = document.createElement('div'); b.textContent = `${n(f[i].n)}人`; s.textContent = lab(i); box.append(b, s); tip.append(box); tip.hidden = false;
      tip.style.left = `${Math.min(W - tip.offsetWidth, x(i) + 12)}px`; tip.style.top = `${T}px`;
    };
    el.onpointerleave = () => { tip.hidden = true; cross.setAttribute('hidden', ''); dot.setAttribute('cx', x(last)); dot.setAttribute('cy', y(f[last].n)); };
  }

  const pic = (r) => (okImg(r.img) ? `<img src="${r.img}" alt="" loading="lazy">` : `<span class="sns-noimg">${ic('play')}</span>`);
  function nextStrip(d) {
    const xs = (d.next || []).filter((r) => dt(r.when) > Date.now()); // 出たあとの回を「これから」に残さない
    return `<section class="sns-sec"><h2 class="sec-head">これから出る投稿<small>${n(xs.length)}本・自動で予約ずみ（プノンペン時間）</small></h2>
      ${xs.length ? `<ol class="sns-next">${xs.map((r) => { const p = pp(r.when); return `<li><div class="sns-pic">${pic(r)}</div><b>${p.m}/${p.d}<small>（${p.w}）${p.h}:${p.mi}</small></b><span>${esc(r.title)}</span><em>${esc(r.look || '')}</em></li>`; }).join('')}</ol>`
        : window.ui.empty('calendar', '予約がありません。', '毎週金曜の夕方に、自動で1週間分が入ります。')}</section>`;
  }
  const first = () => (window.innerWidth <= 760 ? 6 : 14); // はじめに出す数（スマホは2段・PC も2段）。残りは「もっと見る」
  function gallery(d, reels) {
    const live = reels.filter((r) => !r.gone), hit = (k) => live.filter((r) => k === 'all' || kindOf(r) === k), cnt = (k) => hit(k).length;
    const xs = hit(filter).sort((a, b) => (sort === 'plays' ? (b.plays || 0) - (a.plays || 0) : dt(b.when) - dt(a.when))), list = xs.slice(0, shown || first()), rest = xs.length - list.length;
    const chip = (k, t) => (cnt(k) || k === 'all' ? `<button type="button" class="seg-btn ${filter === k ? 'on' : ''}" data-snsf="${k}" aria-pressed="${filter === k}">${t}（${cnt(k)}）</button>` : '');
    return `<section class="sns-sec"><h2 class="sec-head">出た投稿<small>直近${days(d)}日・押すと Facebook で開きます</small></h2>
      <p class="sns-note">いらない投稿は、Facebook で開いてアーカイブか削除してください。「自動」の回は、下げると次の制作で同じ見た目と題材を避けます（「直接アップ」と「前の時期」は対象外）。</p>
      <div class="sns-filter"><div class="seg">${chip('all', 'すべて')}${chip('auto', '自動')}${chip('direct', '直接アップ')}${chip('early', '前の時期')}</div>
        <label class="sns-sort"><span>並び</span><select data-sns="sort"><option value="new" ${sort === 'new' ? 'selected' : ''}>新しい順</option><option value="plays" ${sort === 'plays' ? 'selected' : ''}>再生が多い順</option></select></label></div>
      ${xs.length ? `<div class="sns-grid">${list.map((r) => `<a class="sns-reel" ${okLink(r.link) ? `href="${esc(r.link)}" target="_blank" rel="noopener noreferrer"` : ''}><div class="sns-pic">${pic(r)}<strong>${ic('play')}<span class="vh">再生 </span>${n(r.plays)}</strong></div>
        <b>${esc(r.title)}</b><small><span><i style="background:${C[kindOf(r)]}"></i>${day(r.when)}</span><span>${typeof r.avg === 'number' ? `平均${r.avg.toFixed(1)}秒` : '数字はまだ'}</span></small></a>`).join('')}</div>${rest > 0 ? `<div class="sns-more"><button type="button" class="btn" data-sns="more">もっと見る（残り${rest}本）${ic('d')}</button></div>` : ''}` : window.ui.empty('horn', 'この条件の投稿はまだありません。')}</section>`;
  }
  function looks(reels) {
    const m = {}; reels.filter((r) => !r.early && r.look).forEach((r) => { (m[r.look] = m[r.look] || []).push(r); });
    const xs = Object.entries(m).map(([k, v]) => ({ k, n: v.length, gone: v.filter((r) => r.gone).length, med: median(v.map((r) => r.plays)) })).sort((a, b) => (b.med || 0) - (a.med || 0)), top = Math.max(1, ...xs.map((x) => x.med || 0));
    return `<section class="card card-pad"><div class="sns-card-head"><div><h2>見た目ごとの再生</h2><p>「前の時期」の回は入れていません</p></div></div>
      ${xs.length ? `<ul class="sns-looks">${xs.map((x) => `<li><span>${esc(x.k)}<small>${x.n}本${x.gone ? `・${x.gone}本下げた` : ''}</small></span><div><i style="width:${Math.max(1, Math.round((x.med || 0) / top * 100))}%"></i></div><b>${n(x.med)}</b></li>`).join('')}</ul>${xs.length < 3 ? '<p class="sns-note">まだ数が少ないので、比べるのは1月に入ってからです。</p>' : ''}` : '<p class="empty">1月に入ると、ここで見た目ごとに比べられます。</p>'}</section>`;
  }

  function paint() {
    if (!root || !alive()) return;
    const head = window.ui.pageHead('発信', 'Facebook のリールが、どれくらい見られているか。これから何が出るか。', `<a class="btn" href="https://www.facebook.com/samuraimotors.kh/reels" target="_blank" rel="noopener noreferrer">Facebook を開く${ic('out')}</a>`);
    if (data === null) { root.innerHTML = head + '<div class="skeleton-list"><i></i><i></i><i></i></div>'; return; }
    if (data === 'none') { root.innerHTML = head + window.ui.empty('horn', 'まだデータが届いていません。', '1日1回、自動で更新されます。'); return; }
    if (data === 'error') { root.innerHTML = head + window.ui.empty('alert', '読めませんでした。', '通信を確かめて、もう一度開いてください。'); return; }
    const d = data, p = pp(d.at), had = new Set((d.reels || []).map((r) => r.id));
    const justOut = (d.next || []).filter((r) => r.id && !had.has(r.id) && dt(r.when) <= Date.now()).map((r) => ({ ...r, kind: 'auto', early: false, gone: false, plays: null, avg: null, follow: null }));
    const reels = [...justOut.reverse(), ...(Array.isArray(d.reels) ? d.reels : [])];
    root.innerHTML = `<div class="sns">${head}${status(d)}${tiles(d, reels)}${nextStrip(d)}${chartCard(d, reels)}
      <div class="sns-two"><section class="card card-pad"><div class="sns-card-head"><div><h2>フォロワー</h2><p>毎週月曜の人数</p></div></div><div class="sns-plot" id="snsFans"></div></section>${looks(reels)}</div>${gallery(d, reels)}
      <p class="sns-note">${p ? `${p.m}/${p.d} ${p.h}:${p.mi}（プノンペン）時点。` : ''}毎日1回と、毎週金曜の測定のあとに更新されます。再生は、同じ人がくり返し見た分を入れない回数です。</p></div>`;
    draw(); bind();
  }
  function draw() {
    const a = root.querySelector('#snsPlot'), b = root.querySelector('#snsFans');
    if (a) drawBars(a, data.reels, Number(data.goal) || 250);
    if (b) drawLine(b, data.followers || []);
  }
  function bind() {
    root.querySelectorAll('[data-snsf]').forEach((x) => x.addEventListener('click', () => { filter = x.dataset.snsf; shown = 0; keep(); }));
    root.querySelector('[data-sns="sort"]')?.addEventListener('change', (e) => { sort = e.target.value; shown = 0; keep(); });
    root.querySelectorAll('[data-sns="table"],[data-sns="chart"]').forEach((x) => x.addEventListener('click', () => { asTable = x.dataset.sns === 'table'; keep(); }));
    root.querySelector('[data-sns="more"]')?.addEventListener('click', () => { const from = shown || first(); shown = from + first() * 2; keep(); root.querySelectorAll('.sns-reel')[from]?.focus({ preventScroll: true }); });
    if (ro) ro.disconnect();
    let w = root.clientWidth; ro = new ResizeObserver(() => { if (!alive()) { ro.disconnect(); return; } if (Math.abs(root.clientWidth - w) > 8 && data && data.reels) { w = root.clientWidth; draw(); } }); ro.observe(root);
  }
  const keep = () => { const y = window.scrollY; paint(); window.scrollTo(0, y); };

  async function load() {
    if (at && Date.now() - at < 180000 && data !== 'error') return; // 3分に1回まで
    at = Date.now(); const g = gen; let d;
    try { d = await window.Store.snsBoard(); } catch (e) { d = 'error'; }
    if (g !== gen) return; // 読んでいる間にログアウト・入り直しがあったら捨てる
    if (d === 'error' && data && data !== 'error') return; // 読めなかった時は前の表示を残す
    data = d || 'none'; paint(); // 別の画面に移っていたら paint が描かない（データは次に開いた時に使う）
  }
  window.SnsBoard = { render(view, isAlive) { root = view; alive = isAlive; paint(); load(); }, reset() { gen += 1; data = null; at = 0; shown = 0; alive = () => false; if (ro) { ro.disconnect(); ro = null; } } };
})();
