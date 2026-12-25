/* ホーム（2026-12-25 作り直し）— Daisuke「だいぶビジーになってきた。売り物のようなところまで」
   決まり: 数字とやることが先・無入金は赤・地図は下・リンクは1つも無くさない（12/9・12/12 の決定）。
   並び: 数字の帯（黒） → やること → 今日の現場・ゲーム → 道具（よく開くもの＋すべて） → みんなの場所
   データは app.js が渡す（ここでは読みに行かない）。届いていないものは、作らずに出さない。 */
(() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = (n, c) => window.icon(n, c);
  const n = (v) => Number(v || 0).toLocaleString('ja-JP');
  const safe = (u) => (/^https:\/\//.test(u) || /^#\//.test(u) ? u : '#/portal');
  const to = (u) => { const s = safe(String(u || '')); return `href="${esc(s)}"${s.startsWith('https://') ? ' target="_blank" rel="noopener noreferrer"' : ''}`; };
  const isOut = (u) => /^https:\/\//.test(String(u || ''));

  // 「今週 196$・9台」→ { n:'196', u:'$', rest:'9台' }。数字で始まらない時は raw（「まだ」「なし」など）
  function split(v) {
    const t = String(v || '').replace(/^(今日|今週|今月|出勤)\s*/, ''), [a, ...rest] = t.split('・'), m = /^([\d,.\/]+)\s*(.*)$/.exec(a);
    return m ? { n: m[1], u: m[2], rest: rest.join('・') } : { raw: t };
  }
  const big = (v) => { const s = split(v); return s.raw !== undefined ? `<b class="is-raw">${esc(s.raw)}</b>` : `<b>${esc(s.n)}<small>${esc(s.u)}</small></b>${s.rest ? `<i>${esc(s.rest)}</i>` : ''}`; };

  // ---------- 数字の帯 ----------
  const BAND = [['month_sales', '今月の売上'], ['week_sales', '今週の売上'], ['bookings', '今日の予約'], ['jobs', '今日の作業'], ['attendance', '出勤']];
  function band(c) {
    const T = c.tiles && c.tiles.tiles ? c.tiles.tiles : null, g = c.game && c.game !== 'none' ? c.game : null;
    if (c.tiles === null && c.game === null) return `<div class="h-band is-wait" aria-hidden="true">${'<span></span>'.repeat(6)}</div>`;
    const url = (k) => (c.rows.find((r) => r.metric === k) || {}).url;
    const cells = T ? BAND.filter(([k]) => T[k] && T[k].v).map(([k, label]) => `<a class="h-num" ${to(url(k) || '#/portal')}><span>${label}</span><strong>${big(T[k].v)}</strong><em>${esc(T[k].s || '')}</em></a>`) : [];
    if (g) {
      const top = Math.max(1, ...g.days.map((d) => Number(d.n) || 0));
      cells.push(`<a class="h-num h-num-game" href="#h-game" data-h="game"><span>ゲームで遊んだ人</span><strong><b>${n(g.n.today.people)}<small>人</small></b></strong><em>今週 ${n(g.n.week.people)}人</em>
        <span class="h-spark" aria-hidden="true">${g.days.map((d) => `<i style="height:${Math.max(6, Math.round((Number(d.n) || 0) / top * 100))}%"></i>`).join('')}</span></a>`);
    }
    return cells.length ? `<div class="h-band" data-n="${cells.length}">${cells.join('')}</div>` : '';
  }

  // ---------- やること ----------
  const group = (title, sum, tone, rows) => `<div class="h-grp"><div class="h-gh"><h3>${esc(title)}</h3><p class="${tone === 'alert' ? 'is-red' : ''}">${sum}</p></div>${rows}</div>`;
  const row = ({ url, lead, title, sub, num, note, red, pay }) => `<${url ? 'a' : 'div'} class="h-row" ${url ? to(url) : ''}><span class="h-lead${pay ? ' is-pay' : ''}">${lead}</span>
      <span class="h-t"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span><span class="h-v${red ? ' is-red' : ''}">${num ? `<b>${num}</b>` : ''}${note ? `<small>${note}</small>` : ''}</span>${url ? ic(isOut(url) ? 'out' : 'r', 'go') : '<span></span>'}</${url ? 'a' : 'div'}>`;
  function daysSince(md) { // '12/3〜12/8' のいちばん古い日から何日たったか（年は、いちばん近い過去とみなす）
    const m = /(\d{1,2})\/(\d{1,2})/.exec(md || ''); if (!m) return null;
    const now = new Date(), t = new Date(now.getFullYear(), now.getMonth(), now.getDate()); let d = new Date(t.getFullYear(), +m[1] - 1, +m[2]);
    if (d > t) d = new Date(t.getFullYear() - 1, +m[1] - 1, +m[2]);
    const x = Math.round((t - d) / 864e5); return x >= 0 && x < 300 ? x : null;
  }
  function payRows(a, url) {
    return (a.lines || []).slice(0, 8).map((l) => {
      const m = /^(.+?)[　\s]+(\d+台)・([^（]+?)(?:（(.+?)）)?$/.exec(l), d = m && daysSince(m[4]);
      return row(m ? { url, lead: ic('money'), title: esc(m[1]), sub: `${esc(m[2])}${m[4] ? `・${esc(m[4])} の作業` : ''}`, num: esc(m[3]), note: d ? `${d}日たった` : '', red: true, pay: true } : { url, lead: ic('money'), title: esc(l) });
    }).join('');
  }
  function stockRows(a, inv) {
    const low = inv && inv !== 'error' && Array.isArray(inv.items) ? inv.items.filter((x) => x.low) : [];
    const ph = (u) => (/^https:\/\//.test(String(u || '')) ? `<img src="${esc(u)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ic('box'));
    if (low.length) return low.slice(0, 8).map((x) => row({ url: '#/inventory', lead: ph(x.photo), title: esc(x.name), sub: `${esc(String(x.line))}${esc(x.unit)}以下で補充`, num: x.count === null ? '未計数' : `${esc(String(x.count))}<small>${esc(x.unit)}</small>`, red: true })).join('');
    return (a.lines || []).slice(0, 8).map((l) => { const m = /^(.+?)　(.+?)（ライン (.+?)）$/.exec(l); return row({ url: '#/inventory', lead: ic('box'), title: esc(m ? m[1] : l), sub: m ? `${esc(m[3])}以下で補充` : '', num: m ? esc(m[2]) : '', red: true }); }).join('');
  }
  // 残りの件数（ホームの見出しと、メニューの赤い数字で同じ数え方をする）
  function count(alerts, leaves) {
    return alerts.filter((a) => a.tone !== 'ok').reduce((s, a) => {
      if (a.key === 'payment' && (a.lines || []).length) return s + a.lines.length;
      if (a.key === 'leaves') return s + leaves;
      const m = /(\d+)\s*(?:品目|件)/.exec(a.summary || ''); return s + (m ? +m[1] : 1);
    }, 0);
  }
  // いちばん上の1行: いまどうなっているか
  function say(alerts, failed) {
    const p = alerts.find((a) => a.key === 'payment');
    if (p && p.tone === 'alert') { const d = Math.max(0, ...(p.lines || []).map((l) => daysSince((/（(.+?)）$/.exec(l) || [])[1]) || 0)); return `入金が <b>${esc(p.summary)}</b> 止まっています${d ? `（いちばん古いのは ${d}日前）` : ''}`; }
    if (failed || (p && p.tone === 'warn')) return '入金待ちと在庫を読めませんでした。少したってから、もう一度開いてください。';
    return p ? '入金で止まっているものはありません。' : '';
  }
  function todo(c) { // [見出し, 中身] を返す
    const head = (cnt) => `<div class="h-head"><div><p>${esc(c.date)}<span>${esc(c.hello)}、${esc(c.name)}さん</span></p><h1 class="page-title">やること${cnt === null ? '' : ` <small>${cnt ? `${cnt}件` : c.today === 'none' ? '' : 'なし'}</small>`}</h1>${c.today !== null && say(c.alerts, c.today === 'none') ? `<p class="h-say">${say(c.alerts, c.today === 'none')}</p>` : ''}</div>${c.today && c.today !== 'none' && c.today.at ? `<span>プノンペン ${esc(c.today.at)} 時点</span>` : ''}</div>`;
    if (c.today === null) return [head(null), '<div class="card h-todo"><div class="skeleton-list h-sk"><i></i><i></i><i></i><i></i></div></div>'];
    const url = (k) => (c.rows.find((r) => r.metric === k) || {}).url, alerts = c.alerts, hot = alerts.filter((a) => a.tone !== 'ok'), calm = alerts.filter((a) => a.tone === 'ok');
    const cnt = count(alerts, c.leaves.length), out = [];
    hot.forEach((a) => {
      let rows, sum = esc(a.summary || '');
      if (a.key === 'payment' && (a.lines || []).length) { rows = payRows(a, url('pay_wait')); const [t, y] = String(a.summary).split('・'); sum = y ? `${esc(t)}<b>${esc(y)}</b>` : `<b>${esc(t)}</b>`; }
      else if (a.key === 'inventory' && a.tone === 'alert') { rows = stockRows(a, c.inv); const m = /(\d+)\s*品目/.exec(a.summary); sum = m ? `<b>${m[1]}</b>品目` : sum; }
      else if (a.key === 'leaves') { rows = c.leaves.map((l) => row({ url: '#/leaves', lead: l.face, title: esc(l.name), sub: esc(l.sub), num: esc(l.when), note: esc(l.days) })).join(''); sum = `<b>${c.leaves.length}</b>件`; }
      else { rows = row({ url: a.href, lead: ic(a.key === 'reports' ? 'pencil' : a.key === 'feedback' ? 'chat' : window.iconOf(a.icon)), title: esc(a.key === 'feedback' ? '読んで、状態を付ける' : a.key === 'reports' ? '本人が送った内容を確かめる' : a.title), sub: esc((a.lines || []).slice(0, 2).join('・')) }); const m = /^(\d+)(件)$/.exec(a.summary || ''); sum = m ? `<b>${m[1]}</b>${m[2]}` : sum; }
      out.push(group(a.key === 'inventory' && a.tone === 'alert' ? '在庫が少ない' : a.title, sum, a.tone, rows));
    });
    return [head(cnt), `<section class="card h-todo" aria-label="やること">${out.join('') || `${c.today === 'none' ? `<div class="h-none is-ng">${ic('alert')}<b>読めませんでした</b><p>入金待ちと在庫が分かりません。通信を確かめて、もう一度開いてください。</p></div>` : `<div class="h-none">${ic('checkc')}<b>急いで対応するものはありません</b><p>入金待ち・在庫・申請は、ここに出ます。</p></div>`}`}
      ${calm.length ? `<p class="h-calm">${ic('checkc')}${calm.map((a) => `${esc(a.title)}：${esc(a.summary || '')}`).join('　')}</p>` : ''}</section>`];
  }

  // ---------- 今日の現場 ----------
  const F_ICON = { 売上: 'money', 出勤: 'clock', そうじ: 'broom', 日本語: 'book' };
  function fieldLines(card) {
    const L = (card.lines || []).slice(0, 12), t = card.title;
    if (t === '売上') { // 「合計: $65.00」「ジョブ: 4件（完了 3 / キャンセル 0）」
      const y = /合計:\s*\$([\d,.]+)/.exec(L[0] || ''), j = /ジョブ:\s*(\d+)件（完了 (\d+) \/ キャンセル (\d+)）/.exec(L[1] || '');
      if (y) return [[`${esc(y[1].replace(/\.00$/, ''))}$`, j ? `${j[1]}件のうち ${j[2]}件 完了${+j[3] ? `・取り消し ${j[3]}件` : ''}` : esc(L.slice(1).join('・'))]];
    }
    if (t === '出勤') { const ps = L.map((l) => /^(.+?)　(.+)$/.exec(l)); if (ps.length && ps.every(Boolean)) return ps.map((m) => [esc(m[1]), esc(m[2])]); }
    const who = L.map((l) => /^（(.+?)）\s*(.*)$/.exec(l)).find(Boolean), rest = L.map((l) => l.replace(/^（.+?）\s*/, '')).filter(Boolean);
    return [[esc(rest[0] || '—'), esc([who && who[1], ...rest.slice(1)].filter(Boolean).join('・'))]];
  }
  function field(c) {
    if (c.today === null) return '<section class="card h-card"><h2>今日の現場</h2><div class="skeleton-list h-sk"><i></i><i></i></div></section>';
    if (c.today === 'none' || !(c.today.cards || []).length) return '';
    return `<section class="card h-card"><h2>今日の現場</h2><dl class="h-field">${c.today.cards.map((k) => `<div><dt>${ic(F_ICON[k.title] || window.iconOf(k.icon))}${esc(k.title)}</dt><dd>${fieldLines(k).map(([a, b]) => `<p><b>${a}</b>${b ? `<span>${b}</span>` : ''}</p>`).join('')}</dd></div>`).join('')}</dl></section>`;
  }

  // ---------- ゲーム ----------
  function game(c) {
    if (c.game === null) return '<section class="card h-card" id="h-game"><h2>ゲーム</h2><div class="skeleton-list h-sk"><i></i></div></section>';
    const link = `<a class="lk" href="https://shinequest.pages.dev/?lang=ja&src=staff" target="_blank" rel="noopener noreferrer">ゲームを開く${ic('out')}</a>`;
    if (c.game === 'none') return `<section class="card h-card" id="h-game"><header><h2>ゲーム</h2>${link}</header><p class="empty">数字を読めませんでした。</p></section>`;
    const src = (c.game.src || []).filter((s) => s.k !== 'note'); // note からの分は出さない（2026-12-25 Daisuke「note はいれなくていい」）
    const g = c.game, t = g.n.today, w = g.n.week, all = g.n.all, top = Math.max(1, ...g.days.map((d) => Number(d.n) || 0)), line = (a, b) => `<div><dt>${a}</dt><dd>${b}</dd></div>`;
    return `<section class="card h-card" id="h-game"><header><h2>ゲーム<small>Shine Quest・${esc(String(g.at || ''))} 時点</small></h2>${link}</header>
      <div class="h-game"><p><span>今日 遊んだ人</span><b>${n(t.people)}<small>人</small></b><em>今週 ${n(w.people)}人<br>累計 ${n(all.people)}人</em></p>
        <div class="h-bars" role="img" aria-label="${esc(g.days.map((d) => `${d.d} ${d.n}人`).join('、'))}">${g.days.map((d, i) => `<div class="${i === g.days.length - 1 ? 'is-now' : ''}"><b>${n(d.n)}</b><i style="height:${Math.max(2, Math.round((Number(d.n) || 0) / top * 58))}px"></i><small>${i === g.days.length - 1 ? '今日' : esc(i && !/\/1$/.test(String(d.d)) ? String(d.d).replace(/^\d+\//, '') : String(d.d))}</small></div>`).join('')}</div></div>
      <details class="h-more"${c.gameOpen ? ' open' : ''}><summary>くわしい数字${ic('d')}</summary><div class="h-two"><dl><h3>今週の広がり</h3>${line('シェアを押した人', `${n(w.shares)}人`)}${line('フォローの案内を押した人', `${n(w.follows)}人`)}${line('予約を押した人', `${n(w.books)}人`)}${line('はじめて遊んだ人', `${n(w.fresh)}人`)}${line('別の日にも来た人', `${n(g.back)}人`)}</dl>
        <dl><h3>今週どこから来たか</h3>${src.length ? src.map((s) => line(esc(c.gameSrc[s.k] || String(s.k)), `${n(s.n)}人`)).join('') : '<p class="empty">まだ記録がありません</p>'}${line('遊んだ回数', `今日 ${n(t.plays)}・今週 ${n(w.plays)}回`)}${line('最高点', g.best ? `${n(g.best)}点` : 'まだなし')}</dl></div>
        <p class="h-note">人数はスマホの台数で数えています（同じ人でも、別のスマホやブラウザなら別の人）。1週間は月曜から。最後まで遊ばなかった回は、2日たつと数から消えます。</p></details></section>`;
  }

  // ---------- 道具（リンク） ----------
  const KEY = 'sm.tools.v1', FIRST = ['経営ダッシュボード', '経費を入力する', '予約', '前払い管理', '店マスター', 'Samurai Motors（Notion）'];
  const uses = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } };
  function used(title) { try { const u = uses(); u[title] = (u[title] || 0) + 1; localStorage.setItem(KEY, JSON.stringify(u)); } catch (e) { /* 残せない端末では数えない */ } }
  const cut = (t) => { const m = /^(.+)（([^（）]+)）$/.exec(t); return m ? [m[1], m[2]] : [t, '']; };
  const short = (v) => { const s = split(v); return s.raw !== undefined ? s.raw : `${s.n}${s.u.replace(/^台 完了$/, '台')}`; };
  function tools(c) {
    if (c.rowsState === null) return '<section class="h-tools"><h2>道具</h2><div class="skeleton-row"><i></i><i></i><i></i></div></section>';
    if (c.rowsState === 'error') return '<section class="h-tools"><h2>道具</h2><p class="empty">リンクを読めませんでした。通信を確かめて、もう一度開いてください。</p></section>';
    if (!c.rows.length) return '';
    const secs = []; c.rows.forEach((r) => { let s = secs.find((x) => x.name === r.section); if (!s) secs.push(s = { name: r.section, rows: [] }); s.rows.push(r); });
    const u = uses(), rank = (r) => (u[r.title] || 0) * 10 + (FIRST.includes(r.title) ? FIRST.length - FIRST.indexOf(r.title) : 0), often = c.rows.filter((r) => rank(r) > 0).sort((a, b) => rank(b) - rank(a)).slice(0, 6);
    const val = (r) => { const t = c.num(r); return t ? short(t.v) : ''; };
    return `<section class="h-tools"><header><h2>道具<small>${c.rows.length}個</small></h2><button type="button" class="h-find" data-find>${ic('search')}<span>名前や中身でさがす</span></button></header>
      ${often.length ? `<div class="h-often">${often.map((r) => `<a ${to(r.url)} data-tool="${esc(r.title)}" title="${esc(r.note || '')}">${ic(window.iconOf(r.icon))}<span>${esc(cut(r.title)[0])}</span></a>`).join('')}</div>` : ''}
      <div class="h-index">${secs.map((s) => `<details ${c.wide || c.openSecs.has(s.name) ? 'open' : ''} data-sec="${esc(s.name)}"><summary><h3>${esc(s.name)}</h3><span>${s.rows.length}</span>${ic('d')}</summary>
        <ul>${s.rows.map((r) => { const [t, tag] = cut(r.title), v = val(r); return `<li><a ${to(r.url)} data-tool="${esc(r.title)}" title="${esc(r.note || '')}"><span class="h-tt"><b>${esc(t)}</b>${tag ? `<small>${esc(tag)}</small>` : ''}${r.note ? `<em>${esc(r.note)}</em>` : ''}</span><i></i>${v ? `<strong>${esc(v)}</strong>` : ''}${isOut(r.url) ? ic('out', 'go') : ic('r', 'go')}</a></li>`; }).join('')}</ul></details>`).join('')}</div></section>`;
  }

  function html(c) {
    const [head, list] = todo(c);
    return `<div class="home">${band(c)}${head}<div class="h-grid">${list}<div class="h-side">${field(c)}${game(c)}</div></div>${tools(c)}${c.loc}</div>`;
  }

  function bind(root, c) {
    root.querySelectorAll('[data-find]').forEach((b) => b.addEventListener('click', () => window.Finder.open()));
    root.querySelectorAll('[data-tool]').forEach((a) => a.addEventListener('click', () => used(a.dataset.tool)));
    root.querySelectorAll('details[data-sec]').forEach((d) => {
      d.addEventListener('toggle', () => { if (!c.wide) c.openSecs[d.open ? 'add' : 'delete'](d.dataset.sec); });
      d.querySelector('summary').addEventListener('click', (e) => { if (c.wide) e.preventDefault(); }); // 広い画面では、いつも全部見せる
    });
    const g = root.querySelector('.h-more'); if (g) g.addEventListener('toggle', () => c.onGame(g.open));
    const j = root.querySelector('[data-h="game"]'); if (j) j.addEventListener('click', (e) => { e.preventDefault(); const t = root.querySelector('#h-game'); if (t) t.scrollIntoView({ block: 'center', behavior: 'smooth' }); });
  }

  // =============================================================
  // さがす（どの画面からでも。「/」か虫めがねで開く）: 画面・道具・スタッフを1つの欄から
  // =============================================================
  const Finder = (() => {
    let el = null, src = () => [], back = null, hits = [], at = 0;
    const norm = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60)).replace(/\s+/g, '');
    // ひらがなでも見つかるように、よく使う言葉の読みを足す
    const YOMI = { 経営: 'けいえい', 経費: 'けいひ', 予約: 'よやく', 売上: 'うりあげ', 入金: 'にゅうきん', 前払い: 'まえばらい', 出勤: 'しゅっきん', 退勤: 'たいきん', 休暇: 'きゅうか', 申請: 'しんせい', 自己申告: 'じこしんこく', 在庫: 'ざいこ', 動画: 'どうが', 鍵: 'かぎ', 店: 'みせ', 営業: 'えいぎょう',
      訪問: 'ほうもん', 提携: 'ていけい', 発信: 'はっしん', 勉強: 'べんきょう', 学習: 'がくしゅう', 日本語: 'にほんご', 免許: 'めんきょ', 記録: 'きろく', 説明: 'せつめい', 資料: 'しりょう', 撮影: 'さつえい', 端末: 'たんまつ', 誕生日: 'たんじょうび', 要望: 'ようぼう', 設定: 'せってい', 管理: 'かんり', 作業: 'さぎょう',
      車: 'くるま', 紹介: 'しょうかい', 人脈: 'じんみゃく', 名鑑: 'めいかん', 変更: 'へんこう', 施工: 'せこう', 出来事: 'できごと', 朝: 'あさ', 使い方: 'つかいかた', 一覧: 'いちらん', 教育: 'きょういく' };
    const yomi = (s) => Object.entries(YOMI).filter(([k]) => s.includes(k)).map(([, v]) => v).join(' ');
    function draw() {
      const q = norm(el.querySelector('input').value), all = src();
      const score = (x) => { const t = norm(x.title), y = norm(yomi(x.title)), s = norm(`${x.title}${x.note}${x.group}${yomi(x.note)}`); return !q ? (x.first ? 1 : 0) : t.startsWith(q) || y.startsWith(q) ? 3 : t.includes(q) || y.includes(q) ? 2 : s.includes(q) ? 1 : 0; };
      hits = all.map((x) => [score(x), x]).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]).map(([, x]) => x).slice(0, 30); at = 0;
      el.querySelector('ul').innerHTML = hits.map((x, i) => `<li><a ${to(x.url)} data-i="${i}" class="${i === 0 ? 'on' : ''}">${x.face || ic(x.icon)}<span><b>${esc(x.title)}</b>${x.note ? `<small>${esc(x.note)}</small>` : ''}</span><em>${esc(x.group)}</em>${isOut(x.url) ? ic('out', 'go') : ''}</a></li>`).join('')
        || `<li class="fd-none">「${esc(el.querySelector('input').value)}」は見つかりませんでした。</li>`;
    }
    const move = (d) => { const as = [...el.querySelectorAll('a')]; if (!as.length) return; as[at].classList.remove('on'); at = (at + d + as.length) % as.length; as[at].classList.add('on'); as[at].scrollIntoView({ block: 'nearest' }); };
    function close() { if (!el) return; el.remove(); el = null; document.body.classList.remove('no-scroll'); if (back && back.focus) back.focus(); }
    function open() {
      if (el || !src().length) return;
      back = document.activeElement; el = document.createElement('div'); el.className = 'fd'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'さがす');
      el.innerHTML = `<div class="fd-box"><label>${ic('search')}<input type="search" placeholder="画面・道具・スタッフをさがす" autocomplete="off" aria-label="さがす言葉"><button type="button" class="fd-x" aria-label="閉じる">${ic('x')}</button></label><ul></ul></div>`;
      document.body.append(el); document.body.classList.add('no-scroll'); draw();
      const inp = el.querySelector('input'); inp.focus();
      inp.addEventListener('input', draw);
      el.addEventListener('keydown', (e) => {
        if (e.isComposing) return; // 日本語の変換中の Enter では開かない
        if (e.key === 'Escape') { e.preventDefault(); close(); } else if (e.key === 'ArrowDown') { e.preventDefault(); move(1); } else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
        else if (e.key === 'Enter' && e.target === inp) { e.preventDefault(); const a = el.querySelectorAll('a')[at]; if (a) a.click(); }
      });
      el.addEventListener('click', (e) => { const a = e.target.closest('a'); if (a) { const x = hits[+a.dataset.i]; if (x && x.tool) used(x.tool); setTimeout(close, 0); } else if (e.target === el || e.target.closest('.fd-x')) close(); });
    }
    document.addEventListener('keydown', (e) => { if (e.key === '/' && !el && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') && !document.activeElement?.isContentEditable && src().length) { e.preventDefault(); open(); } });
    return { open, close, setSource: (f) => { src = f; } };
  })();

  window.Finder = Finder;
  window.HomeView = { html, bind, count };
})();
