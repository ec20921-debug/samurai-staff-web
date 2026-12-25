// =============================================================
// SAMURAI MOTORS スタッフ名鑑（試作版）
// - 画面: ホーム / スタッフ一覧 / 個人カルテ / 編集 / 誕生日カレンダー / データと設定
// - 保存先: store.js が切り替える（本番=Supabase＋ログイン＋RLS／デモ=このブラウザの localStorage）
// - 現場スタッフの画面（休暇申請）は staff.js
// =============================================================
(function () {
  'use strict';

  const STORE_KEY = 'smStaff.v1';
  const AUTH_KEY = 'smStaff.auth';

  // 選択肢（増やすときはここに足す）
  const ROLES = ['リーダー', 'スタッフ', '事務・受付', 'マネージャー'];
  const EMPLOYMENTS = ['正社員', '試用期間', 'パート', '業務委託'];
  const STATUSES = ['在籍', '休職', '退職'];
  const GENDERS = ['男性', '女性', 'その他'];
  const SKILLS = ['WASH', 'GLASS', 'HEADLIGHT', 'POLISH', 'DEEP POLISH', 'バイク運転', '英語で接客', '予約受付', '写真・動画撮影'];
  const PROVINCES = ['Phnom Penh', 'Kandal', 'Kampong Cham', 'Tbong Khmum', 'Takeo', 'Prey Veng', 'Svay Rieng', 'Kampong Speu',
    'Kampong Chhnang', 'Kampong Thom', 'Kampot', 'Kep', 'Sihanoukville', 'Koh Kong', 'Siem Reap', 'Battambang', 'Banteay Meanchey',
    'Pursat', 'Pailin', 'Oddar Meanchey', 'Preah Vihear', 'Stung Treng', 'Kratie', 'Mondulkiri', 'Ratanakiri', '国外', 'その他'];
  const LANGS = [['km', 'クメール語'], ['en', '英語'], ['ja', '日本語']];
  const LANG_LV = ['—', 'あいさつ程度', '日常会話', 'ネイティブ・仕事で使える'];

  // ---------- 小道具 ----------
  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const todayYMD = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };

  function parseYMD(s) {
    if (!s) return null;
    const m = /^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/.exec(s);
    if (!m) return null;
    return new Date(+m[1], +m[2] - 1, m[3] ? +m[3] : 1);
  }
  function fmtDate(s) {
    const d = parseYMD(s);
    if (!d) return s ? esc(s) : '—'; // 読み込んだデータの不正な値もそのまま HTML に入れない
    return s.length <= 7 ? `${d.getFullYear()}年${d.getMonth() + 1}月` : `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
  }
  function age(birthday) {
    const b = parseYMD(birthday); if (!b) return null;
    const t = todayYMD();
    let a = t.getFullYear() - b.getFullYear();
    if (t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate())) a--;
    return a;
  }
  // 次の誕生日までの日数（今日なら 0）
  function daysToBirthday(birthday) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birthday || '')) return null; // 年月日がそろっているときだけ
    const b = parseYMD(birthday); if (!b) return null;
    const t = todayYMD();
    let next = new Date(t.getFullYear(), b.getMonth(), b.getDate());
    if (next < t) next = new Date(t.getFullYear() + 1, b.getMonth(), b.getDate());
    return Math.round((next - t) / 86400000);
  }
  // 給与の照合結果（毎日 23 時）。経費（ルーティン経費）と食い違えば ⚠️、合っていれば小さく ✓
  function salaryCheckNote(p) {
    const c = (salaryChecks || []).find((x) => x.staff_id === p.id);
    if (!c) return '';
    const when = String(c.checked_at || '').slice(0, 10);
    if (!c.ok) return `<div class="sal-warn">⚠️ ${esc(c.message)}（${esc(when)} の照合）<br><span>経費の設定は本体シートの「ルーティン経費」で直してください。名鑑の月給が正です。</span></div>`;
    return `<div class="sal-ok">✓ 経費（${esc(c.routine_id || '')}）・スタッフマスターと一致（${esc(when)}）${c.message ? ' ・ ' + esc(c.message) : ''}</div>`;
  }
  // 年齢の表示（年だけ分かっているときは「約」をつける）
  function ageText(bd) {
    if (/^\d{4}$/.test(bd || '')) return `約${todayYMD().getFullYear() - +bd}歳`;
    const a = age(bd); return a == null ? '年齢未確認' : `${a}歳`;
  }
  function bdText(bd) {
    if (/^\d{4}$/.test(bd || '')) return `${bd}年生まれ`;
    if (/^\d{4}-\d{2}$/.test(bd || '')) return `${bd.slice(0, 4)}年${+bd.slice(5)}月生まれ`;
    return bd ? fmtDate(bd) : '誕生日未確認';
  }
  // スタッフ本人と家族の誕生日を1つの一覧にする（年月日がそろっている人だけ）
  function birthdayEvents(people) {
    const ev = [];
    people.forEach((p) => {
      if (daysToBirthday(p.birthday) != null) ev.push({ p, who: '', bd: p.birthday, likes: p.likes });
      (p.familyMembers || []).forEach((f) => {
        if (daysToBirthday(f.birthday) != null) ev.push({ p, who: `の${f.relation || '家族'}${f.name ? `（${f.name}）` : ''}`, bd: f.birthday, likes: f.note });
      });
    });
    return ev;
  }
  // 勤続（◯年◯か月）
  function tenure(joinDate) {
    const j = parseYMD(joinDate); if (!j) return '—';
    const t = todayYMD();
    let months = (t.getFullYear() - j.getFullYear()) * 12 + (t.getMonth() - j.getMonth());
    if (t.getDate() < j.getDate()) months--;
    if (months < 0) return '入社前';
    if (months === 0) { const d = Math.round((t - j) / 86400000); return `${d + 1}日目`; }
    const y = Math.floor(months / 12), m = months % 12;
    return (y ? `${y}年` : '') + (m ? `${m}か月` : (y ? '' : '0か月'));
  }
  function tenureMonths(joinDate) {
    const j = parseYMD(joinDate); if (!j) return 0;
    const t = todayYMD();
    return Math.max(0, (t.getFullYear() - j.getFullYear()) * 12 + (t.getMonth() - j.getMonth()));
  }
  function initials(p) {
    const n = (p.nameEn || p.nickname || '?').trim().split(/\s+/);
    return ((n[0] || '')[0] || '?').toUpperCase() + ((n[1] || '')[0] || '').toUpperCase();
  }
  function avatar(p, cls) {
    return `<span class="avatar ${cls}">${p.photo ? `<img src="${esc(p.photo)}" alt="">` : esc(initials(p))}</span>`;
  }
  function statusBadge(s) {
    if (s === '在籍') return '<span class="badge badge-ok">在籍</span>';
    if (s === '休職') return '<span class="badge badge-warn">休職</span>';
    return `<span class="badge badge-mute">${esc(s || '—')}</span>`;
  }
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, 2200);
  }

  // ---------- 保存 ----------
  // データの出し入れは store.js（本番=Supabase／デモ=このブラウザ）に任せる
  let staff = [];
  let leaves = []; // 休暇申請（管理者は全員分）
  const isValidPerson = (p) => p && typeof p === 'object' && typeof p.id === 'string' && typeof p.nameEn === 'string';
  // 発信の画面だけが読めなかった時も、ログインとログアウトは止めない
  const SnsBoard = window.SnsBoard || { reset() {}, render(v) { v.innerHTML = '<div class="page-head"><h1 class="page-title">発信</h1></div><p class="empty">この画面を読み込めませんでした。ページを開き直してください。</p>'; } };
  const CLOUD = window.Store.mode === 'cloud';
  // AI は人が増えてから入れる（2026-11-07 Daisuke）。本番では config.js の aiEnabled: true で出す。デモでは見た目を確かめられるよう出す
  const AI_ON = !CLOUD || !!(window.STAFF_APP_CONFIG || {}).aiEnabled;
  let reports = []; // 自己申告（管理者は全員分）
  let inboxErr = false; // 休暇申請・自己申告を読めなかった（「申請はありません」と見間違えないように画面に出す）
  let salaryChecks = []; // 給与の照合結果（名鑑＝正 と ルーティン経費・スタッフマスター）
  async function load() {
    staff = await Store.loadStaff();
    inboxErr = false;
    try { leaves = await Store.listLeave(); } catch (e) { leaves = []; inboxErr = true; }
    try { reports = await Store.listSelfReports(); } catch (e) { reports = []; inboxErr = true; }
    try { salaryChecks = await Store.listSalaryChecks(); } catch (e) { salaryChecks = []; }
    loadTraining(); // 学習は待たずに読む（窓口の返事に数秒かかる。届いたら画面に書き足す）
  }

  // ---------- 学習（教育アプリ NYUMON）----------
  // 一覧では「達成レベル＋％」、カルテでは「14日の学習・できた問題・今まちがえている問題」を出す（2026-12-01 Daisuke「名鑑を見ればパッと分かるように」）
  let training = null; // { at, days:[14日], people:{ スタッフID: {...} } }
  function sampleTraining() { // デモ用の仮の数字（見た目を確かめるため）
    const days = []; const t = todayYMD();
    for (let i = 13; i >= 0; i--) days.push(ymdStr(new Date(t.getFullYear(), t.getMonth(), t.getDate() - i)));
    const people = {};
    staff.filter((p) => p.sample && p.status !== '退職').forEach((p, ix) => {
      let seed = [...p.id].reduce((s, c) => s + c.charCodeAt(0), 0);
      const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
      const mins = days.map(() => (rnd() < 0.6 ? Math.round(4 + rnd() * 14) : 0));
      const passed = ix === 0; const started = ix !== 2;
      const coreOk = !started ? 0 : passed ? 22 : Math.round(6 + rnd() * 12);
      people[p.id] = { staffId: p.id, started, passed, level: passed ? 'NYUMON 合格' : started ? '学習中' : 'まだ始めていない',
        percent: Math.round(coreOk * 100 / 24), coreOk, coreTotal: 24,
        units: [{ label: 'BASIC（最初に覚えること）', core: true, ok: started ? 2 : 0, total: 2 }, { label: '安全と判定', core: true, ok: started ? 1 : 0, total: 1 }, { label: 'SAMURAI WASH', core: true, ok: Math.max(coreOk - 3, 0), total: 15 }, { label: '手伝うサービス（GLASS〜REPAIR）', core: false, ok: passed ? 20 : 0, total: 47 }],
        exam: passed ? 'NYUMON-EXAM 19/20 pass' : '', mins: started ? mins : days.map(() => 0), activeDays: (started ? mins : days.map(() => 0)).map((m) => m > 0),
        minutesTotal: started ? mins.reduce((s, m) => s + m, 0) + 40 : 0, minutes7: started ? mins.slice(-7).reduce((s, m) => s + m, 0) : 0, days14: started ? mins.filter((m) => m > 0).length : 0,
        answered: started ? 60 : 0, correct: started ? 44 : 0, stamps: passed ? 3 : 0, notes: 1, firstDay: started ? days[0] : '', lastDay: started ? days[13] : '',
        wrongNow: started && !passed ? [{ id: 'Q-S2-1', jp: 'ONRの、ふつうのまぜ方は？' }, { id: 'Q-S6-1', jp: 'ドアに泥のかたまりが付いている。はじめにすることは？' }] : [] };
      if (ix >= 1) {
        const nm = days.map(() => (rnd() < 0.55 ? Math.round(8 + rnd() * 26) : 0));
        people[p.id].nihongo = { mins: nm, minutes7: nm.slice(-7).reduce((a, b) => a + b, 0), minutesTotal: nm.reduce((a, b) => a + b, 0) + 120, days14: nm.filter((m) => m > 0).length,
          lastDay: days[13 - [...nm].reverse().findIndex((m) => m > 0)] || '', streak: 2, rank: 'きいろ', lesson: '6 / 25' };
      }
    });
    return { at: 'デモ', days, people };
  }
  async function loadTraining() {
    try { training = CLOUD ? await Store.trainingProgress() : sampleTraining(); } catch (e) { training = null; }
    paintTraining();
  }
  const trainOf = (id) => (training && training.people && training.people[id]) || null;
  // 一覧に出す小さな印（達成レベル＋％）
  function trainChip(id) {
    const t = trainOf(id); if (!t) return '';
    const nh = t.nihongo ? ` <span class="badge ${t.nihongo.minutes7 > 0 ? 'badge-gold' : 'badge-mute'}">🗾 日本語 ${t.nihongo.minutes7}分/7日</span>` : '';
    if (t.nihongoOnly) return nh;
    if (t.passed) return '<span class="badge badge-ok">📚 NYUMON 合格</span>' + nh;
    if (!t.started) return '<span class="badge badge-mute">📚 まだ始めていない</span>' + nh;
    const idle = t.lastDay ? Math.round((todayYMD() - parseYMD(t.lastDay)) / 86400000) : null;
    return `<span class="badge ${idle != null && idle >= 3 ? 'badge-warn' : 'badge-gold'}">📚 学習中 ${t.percent}%${idle != null && idle >= 3 ? `・${idle}日あき` : ''}</span>` + nh;
  }
  // 日本語アプリ（SAMURAI NIHONGO）の分数。目標は 1日15分・できれば30分
  function nihongoBlock(t) {
    const n = t.nihongo; if (!n) return '';
    const days = training.days || [];
    const dots = days.map((d, i) => `<span class="tr-dot ${n.mins[i] >= 30 ? 'star' : n.mins[i] >= 15 ? 'on' : n.mins[i] > 0 ? 'low' : ''}" title="${esc(fmtDate(d))}：${n.mins[i]}分">${n.mins[i] || ''}</span>`).join('');
    return `<div class="tr-nh">
      <div class="tr-nh-head"><b>🗾 日本語アプリ（SAMURAI NIHONGO）</b>
        <span>${n.rank ? 'ランク ' + esc(n.rank) + '・' : ''}${n.lesson ? 'レッスン ' + esc(n.lesson) + '・' : ''}連続 ${n.streak || 0}日${n.lastDay ? '・最後に学習した日 ' + esc(fmtDate(n.lastDay)) : '・まだ記録がありません'}</span></div>
      <div class="tr-nums tr-nums-3">
        <div><b>${n.days14}</b><span>日／14日</span></div>
        <div><b>${n.minutes7}</b><span>分／7日</span></div>
        <div><b>${n.minutesTotal}</b><span>分（合計）</span></div>
      </div>
      <div class="tr-days"><div class="tr-days-label">この14日（数字はその日の分数。15分でこい色・30分で⭐の色）</div><div class="tr-dots">${dots}</div></div>
    </div>`;
  }
  // カルテのいちばん上に出すカード
  function trainCard(id) {
    const t = trainOf(id); if (!t) return '';
    if (t.nihongoOnly) return `<section class="card card-pad train-card"><h2 class="card-title"><span class="mark"></span>学習<span class="tr-at">${esc(training.at || '')} 時点</span></h2>${nihongoBlock(t)}</section>`;
    const days = training.days || [];
    const dots = days.map((d, i) => `<span class="tr-dot ${t.activeDays[i] ? 'on' : ''}" title="${esc(fmtDate(d))}：${t.mins[i]}分">${t.mins[i] || ''}</span>`).join('');
    const rate = t.answered ? Math.round(t.correct * 100 / t.answered) : null;
    const ex = t.exam ? `<span class="badge ${t.passed ? 'badge-ok' : 'badge-warn'}">🎓 本番テスト ${esc(t.exam.replace(/^\S+\s+/, ''))}</span>` : '<span class="badge badge-mute">🎓 本番テスト まだ</span>';
    return `<section class="card card-pad train-card">
      <h2 class="card-title"><span class="mark"></span>学習（教育アプリ NYUMON）<span class="tr-at">${esc(training.at || '')} 時点</span></h2>
      <div class="tr-top">
        <div class="tr-level"><div class="tr-level-name">${esc(t.level)}</div>
          <div class="tr-bar"><i style="width:${Math.min(t.percent, 100)}%"></i></div>
          <div class="tr-sub">基本の問題 ${t.coreOk} / ${t.coreTotal} 問 できた（${t.percent}%）</div>
          <div style="margin-top:8px">${ex}${t.stamps ? ` <span class="badge badge-gold">スタンプ ${t.stamps}</span>` : ''}</div></div>
        <div class="tr-nums">
          <div><b>${t.days14}</b><span>日／14日</span></div>
          <div><b>${t.minutes7}</b><span>分／7日</span></div>
          <div><b>${t.minutesTotal}</b><span>分（合計）</span></div>
          <div><b>${rate == null ? '—' : rate + '%'}</b><span>正解率（${t.answered}問）</span></div>
        </div>
      </div>
      <div class="tr-days"><div class="tr-days-label">この14日（数字はその日の分数）${t.lastDay ? `・最後に学習した日 ${esc(fmtDate(t.lastDay))}` : ''}</div><div class="tr-dots">${dots}</div></div>
      <div class="two-col" style="margin-top:14px">
        <div><div class="tr-h">単元ごと（できた問題）</div>
          ${t.units.map((u) => `<div class="tr-unit"><span>${esc(u.label)}</span><span class="tr-unit-bar"><i style="width:${u.total ? Math.round(u.ok * 100 / u.total) : 0}%"></i></span><b>${u.ok}/${u.total}</b></div>`).join('')}</div>
        <div><div class="tr-h">今まちがえている問題（いちばん新しい答え）</div>
          ${t.wrongNow.length ? `<ul class="tr-wrong">${t.wrongNow.map((w) => `<li><span>${esc(w.id)}</span> ${esc(w.jp)}</li>`).join('')}</ul>` : `<p class="empty">${t.started ? 'ありません' : 'まだ記録がありません'}</p>`}
          ${t.notes ? `<p class="tr-sub" style="margin-top:8px">本人が書いた文（アイデア・質問・ひと言）：${t.notes}件</p>` : ''}</div>
      </div>
      ${nihongoBlock(t)}
    </section>`;
  }
  // 届いたら、いま出ている画面に書き足す
  function paintTraining() {
    document.querySelectorAll('[data-train]').forEach((el) => { el.innerHTML = trainChip(el.dataset.train); });
    document.querySelectorAll('[data-train-card]').forEach((el) => { el.innerHTML = trainCard(el.dataset.trainCard); });
  }
  // 1人分を保存（本番は1行 upsert、デモは全員分を localStorage へ）
  // 保存に成功してから画面のデータを入れ替える（失敗したら何も変えない）
  async function persist(p, isNew) {
    const next = staff.some((x) => x.id === p.id) ? staff.map((x) => (x.id === p.id ? p : x)) : [...staff, p];
    try { await Store.saveStaff(p, next, isNew); staff = next; return true; } catch (e) {
      if (e.code === 'CONFLICT') return persistMerged(p, e, 0);
      alert('保存できませんでした: ' + e.message); return false;
    }
  }
  // 2026-12-19: 2人が同じスタッフを同時に編集した時に、先に保存した人の変更を消さない。
  //   自分が変えた項目と、相手が変えた項目を合わせる。同じ項目を2人が変えていた時だけ、どちらにするかを聞く
  const isEmptyVal = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
  const valKey = (v) => (Array.isArray(v) ? '[' + v.map(valKey).join(',') + ']'
    : v && typeof v === 'object' ? '{' + Object.keys(v).filter((k) => !isEmptyVal(v[k])).sort().map((k) => JSON.stringify(k) + ':' + valKey(v[k])).join(',') + '}' : JSON.stringify(v === undefined ? null : v));
  const sameVal = (a, b) => (isEmptyVal(a) && isEmptyVal(b)) || valKey(a) === valKey(b);
  function mergePerson(base, mine, theirs) {
    const out = { ...theirs }; const clash = [];
    new Set([...Object.keys(mine), ...Object.keys(theirs), ...Object.keys(base)]).forEach((k) => {
      const b = base[k]; const m = mine[k]; const t = theirs[k];
      if (sameVal(m, b) || sameVal(m, t)) return;          // 自分は変えていない・同じ内容 → 今の内容のまま
      if (sameVal(t, b)) { out[k] = m; return; }             // 変えたのは自分だけ
      if ([b, m, t].every((v) => isEmptyVal(v) || Array.isArray(v))) {   // メモなど: 2人とも「足しただけ」なら両方残す
        const keys = (v) => (v || []).map(valKey); const bk = keys(b); const mk = keys(m); const tk = keys(t);
        if (bk.every((x) => mk.includes(x)) && bk.every((x) => tk.includes(x))) {
          out[k] = [...(t || []), ...(m || []).filter((x) => !tk.includes(valKey(x)))]; return;
        }
      }
      clash.push(k); out[k] = m;
    });
    return { out, clash };
  }
  const FIELD_JA = { nameEn: '英語の名前', nickname: '呼び名', nameKm: 'クメール語の名前', photo: '写真', birthday: '生年月日', birthplace: '生まれた州', hometown: '村・区・郡', phone: '電話', telegram: 'Telegram', address: '住まい',
    homeLocation: '今の住まい（地図）', villageLocation: '実家（地図）', familyMembers: '家族', family: '家族のメモ', emergency: '緊急連絡先', likes: '好きなもの', dreams: '夢・これから', education: '学校', careerBefore: '前の仕事', careerAfter: '入社後の仕事',
    joinDate: '入社日', role: '役職', employment: '雇用形態', status: '状態', skills: 'できる作業', languages: 'ことば', qualifications: '資格', trainings: '研修', gifts: 'プレゼント', notes: 'メモ', salary: '給与', salaryHistory: '給与の履歴', devices: '会社の端末', events: 'できごと' };
  async function persistMerged(mine, e, tries) {
    const { out, clash } = mergePerson(e.base || {}, mine, e.theirs); out.id = mine.id;
    if (clash.length && !confirm(`ほかの人が先に、同じ項目（${clash.map((k) => FIELD_JA[k] || k).join('、')}）を直しています。\n\nOK: 自分の内容にする\nキャンセル: 保存しない（ほかの人の内容が残ります）`)) return false;
    const next = staff.some((x) => x.id === out.id) ? staff.map((x) => (x.id === out.id ? out : x)) : [...staff, out];
    try { await Store.saveStaff(out, next, false, { person: e.theirs, at: e.at }); staff = next; return true; } catch (e2) {
      // まとめている間に、また変わっていた → もう一度だけ合わせ直す（基準は、いま合わせた相手の内容）
      if (e2.code === 'CONFLICT' && tries < 1) return persistMerged(out, e2, tries + 1);
      alert('保存できませんでした: ' + e2.message); return false;
    }
  }
  function saveAllDemo() { if (!Store.saveAllDemo(staff)) { alert('保存できませんでした。'); return false; } return true; }
  const byId = (id) => staff.find((p) => p.id === id);
  const active = () => staff.filter((p) => p.status !== '退職');

  // ---------- 画面: ホーム ----------
  function viewHome() {
    const act = active();
    const t = todayYMD();
    // 本人と家族の誕生日をまとめて並べる
    const events = birthdayEvents(act).map((e) => ({ ...e, d: daysToBirthday(e.bd) }));
    const evName = (e) => esc(e.p.nickname || e.p.nameEn) + esc(e.who);
    const thisMonth = events.filter((e) => parseYMD(e.bd).getMonth() === t.getMonth());
    const upcoming = [...events].sort((a, b) => a.d - b.d).slice(0, 6);
    const todays = upcoming.filter((x) => x.d === 0);
    const avgM = act.length ? Math.round(act.reduce((s, p) => s + tenureMonths(p.joinDate), 0) / act.length) : 0;
    const qualCount = act.reduce((s, p) => s + (p.qualifications || []).length, 0);
    const trainings = staff.flatMap((p) => (p.trainings || []).map((tr) => ({ p, tr })))
      .sort((a, b) => (b.tr.date || '').localeCompare(a.tr.date || '')).slice(0, 5);
    const newcomers = act.filter((p) => tenureMonths(p.joinDate) < 3)
      .sort((a, b) => (b.joinDate || '').localeCompare(a.joinDate || ''));
    // 入社記念日（次の60日以内）
    const anniv = act.filter((p) => p.joinDate && tenureMonths(p.joinDate) >= 11).map((p) => ({ p, d: daysToBirthday(p.joinDate) }))
      .filter((x) => x.d <= 60).sort((a, b) => a.d - b.d);

    return `
      <div class="page-head">
        <div>
          <h1 class="page-title">ホーム</h1>
          <p class="page-sub">${t.getFullYear()}年${t.getMonth() + 1}月${t.getDate()}日 時点 ・ Samurai Motors</p>
        </div>
        <a class="btn btn-gold" href="#/edit/new">＋ スタッフを登録</a>
      </div>

      ${todays.map((e) => { const p = e.p; return `
        <a class="today-bd" href="#/staff/${esc(p.id)}" style="text-decoration:none">
          ${avatar(p, 'av-40')}
          <div><b>🎂 今日は ${evName(e)} の誕生日です（${age(e.bd)}歳）</b>
          <div class="lr-sub">${e.who ? 'メモ' : '好きなもの'}: ${esc(e.likes || '未登録')}</div></div>
        </a>`; }).join('')}

      <div class="stats">
        <div class="card stat"><div class="stat-label">在籍スタッフ</div><div class="stat-value">${act.length}<small>人</small></div><div class="stat-note">目標: 1年後に10人</div></div>
        <div class="card stat"><div class="stat-label">今月の誕生日</div><div class="stat-value">${thisMonth.length}<small>人</small></div><div class="stat-note">${thisMonth.map(evName).join('・') || 'なし'}（家族も含む）</div></div>
        <div class="card stat"><div class="stat-label">平均勤続</div><div class="stat-value">${Math.floor(avgM / 12) ? Math.floor(avgM / 12) + '<small>年</small>' : ''}${avgM % 12}<small>か月</small></div><div class="stat-note">在籍者の平均</div></div>
        <div class="card stat"><div class="stat-label">資格・修了証</div><div class="stat-value">${qualCount}<small>件</small></div><div class="stat-note">在籍者の合計</div></div>
      </div>

      <div class="home-grid">
        <div class="stack">
          <section class="card card-pad">
            <h2 class="card-title"><span class="mark"></span>次の誕生日</h2>
            ${upcoming.length ? upcoming.map((e) => { const p = e.p, d = e.d; return `
              <a class="list-row" href="#/staff/${esc(p.id)}">
                ${avatar(p, 'av-40')}
                <div class="lr-body"><div class="lr-name">${evName(e)}</div>
                <div class="lr-sub">🎁 ${e.who ? 'メモ' : '好きなもの'}: ${esc(e.likes || '未登録')}</div></div>
                <div class="lr-right"><div class="countdown">${d === 0 ? '今日' : 'あと' + d + '日'}</div>${fmtDate(e.bd).replace(/^\d+年/, '')}・${age(e.bd) + (d === 0 ? 0 : 1)}歳に</div>
              </a>`; }).join('') : '<p class="empty">誕生日が登録されたスタッフがいません。</p>'}
          </section>
          <section class="card card-pad">
            <h2 class="card-title"><span class="mark"></span>最近の研修・教育</h2>
            ${trainings.length ? trainings.map(({ p, tr }) => `
              <a class="list-row" href="#/staff/${esc(p.id)}">
                ${avatar(p, 'av-40')}
                <div class="lr-body"><div class="lr-name">${esc(tr.title)}</div><div class="lr-sub">${esc(p.nickname || p.nameEn)} ・ 担当: ${esc(tr.by || '—')}</div></div>
                <div class="lr-right">${fmtDate(tr.date)}<br>${tr.result ? `<span class="chip chip-gold">${esc(tr.result)}</span>` : ''}</div>
              </a>`).join('') : '<p class="empty">研修の記録はまだありません。</p>'}
          </section>
        </div>
        <div class="stack">
          <section class="card card-pad">
            <h2 class="card-title"><span class="mark"></span>新しく入った人（3か月以内）</h2>
            ${newcomers.length ? newcomers.map((p) => `
              <a class="list-row" href="#/staff/${esc(p.id)}">
                ${avatar(p, 'av-40')}
                <div class="lr-body"><div class="lr-name">${esc(p.nickname || p.nameEn)}</div><div class="lr-sub">${esc(p.role)} ・ ${esc(p.employment)}</div></div>
                <div class="lr-right">${fmtDate(p.joinDate)}入社<br>${tenure(p.joinDate)}</div>
              </a>`).join('') : '<p class="empty">該当なし</p>'}
          </section>
          <section class="card card-pad">
            <h2 class="card-title"><span class="mark"></span>入社記念日（60日以内）</h2>
            ${anniv.length ? anniv.map(({ p, d }) => `
              <a class="list-row" href="#/staff/${esc(p.id)}">
                ${avatar(p, 'av-40')}
                <div class="lr-body"><div class="lr-name">${esc(p.nickname || p.nameEn)}</div><div class="lr-sub">${fmtDate(p.joinDate)}入社</div></div>
                <div class="lr-right">${d === 0 ? '今日' : 'あと' + d + '日'}</div>
              </a>`).join('') : '<p class="empty">該当なし</p>'}
          </section>
          <section class="card card-pad">
            <h2 class="card-title"><span class="mark"></span>できる作業の人数</h2>
            ${SKILLS.map((s) => { const n = act.filter((p) => (p.skills || []).includes(s)).length; return `
              <div class="lang-bar"><span class="ln" style="width:110px">${esc(s)}</span>
              <div class="dots">${Array.from({ length: Math.max(act.length, 1) }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div>
              <span class="lv">${n}人</span></div>`; }).join('')}
          </section>
        </div>
      </div>`;
  }

  // ---------- 画面: スタッフ一覧 ----------
  const listState = { q: '', role: '', skill: '', status: '在籍・休職', mode: 'card' };
  try { const m = localStorage.getItem('smStaff.listMode'); if (m) listState.mode = m; } catch (e) { /* 無視 */ }

  function filtered() {
    const q = listState.q.trim().toLowerCase();
    return staff.filter((p) => {
      if (listState.status === '在籍・休職' && p.status === '退職') return false;
      if (listState.status === '退職' && p.status !== '退職') return false;
      if (listState.role && p.role !== listState.role) return false;
      if (listState.skill && !(p.skills || []).includes(listState.skill)) return false;
      if (q) {
        const hay = [p.nameEn, p.nickname, p.nameKm, p.birthplace, p.hometown, p.role, (p.skills || []).join(' '),
          (p.qualifications || []).map((x) => x.name).join(' ')].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => (a.joinDate || '').localeCompare(b.joinDate || ''));
  }

  function viewStaff() {
    return `
      <div class="page-head">
        <div><h1 class="page-title">スタッフ一覧</h1><p class="page-sub">顔写真をクリックすると個人カルテが開きます</p></div>
        <a class="btn btn-gold" href="#/edit/new">＋ スタッフを登録</a>
      </div>
      <div class="toolbar">
        <input class="search" id="fQ" type="search" placeholder="名前・呼び名・出身地・資格で検索" value="${esc(listState.q)}">
        <select id="fRole"><option value="">役職: すべて</option>${ROLES.map((r) => `<option ${listState.role === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select>
        <select id="fSkill"><option value="">できる作業: すべて</option>${SKILLS.map((r) => `<option ${listState.skill === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select>
        <select id="fStatus">${['在籍・休職', '退職', 'すべて'].map((r) => `<option ${listState.status === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select>
        <div class="seg"><button data-mode="card" class="${listState.mode === 'card' ? 'on' : ''}">顔写真</button><button data-mode="table" class="${listState.mode === 'table' ? 'on' : ''}">一覧表</button></div>
      </div>
      ${AI_ON ? `<section class="card card-pad ai-card" style="margin-bottom:16px">
        <div class="ai-ask"><span class="ai-mark">✦</span>
          <input id="aiQ" placeholder="AI に聞く（例: POLISH ができて英語で接客できる人は？ ／ 来月誕生日の人は？）" maxlength="300">
          <button class="btn btn-sm btn-dark" id="aiQBtn">聞く</button></div>
        <div id="aiQOut" class="ai-out" hidden></div>
      </section>` : ''}
      <div id="listBody"></div>`;
  }
  function renderList() {
    const rows = filtered();
    const body = $('#listBody'); if (!body) return;
    const note = `<p class="count-note">${rows.length}人を表示中</p>`;
    if (!rows.length) { body.innerHTML = note + '<div class="card card-pad empty">条件に合うスタッフがいません。</div>'; return; }
    if (listState.mode === 'table') {
      body.innerHTML = note + `<div class="card table-wrap"><table class="tbl">
        <thead><tr><th>名前</th><th>役職</th><th>雇用</th><th>年齢</th><th>誕生日</th><th>出身地</th><th>入社日（勤続）</th><th>できる作業</th><th>学習</th><th>状態</th></tr></thead>
        <tbody>${rows.map((p) => `<tr>
          <td><a class="who" href="#/staff/${esc(p.id)}">${avatar(p, 'av-40')}<span>${esc(p.nameEn)}<br><span style="font-weight:400;font-size:12px;color:var(--ink-3)">${esc(p.nickname)}</span></span></a></td>
          <td>${esc(p.role)}</td><td>${esc(p.employment)}</td><td>${age(p.birthday) ?? '—'}歳</td>
          <td>${fmtDate(p.birthday).replace(/^\d+年/, '')}</td><td>${esc(p.birthplace || '—')}</td>
          <td>${fmtDate(p.joinDate)}<br><span style="font-size:12px;color:var(--ink-3)">${tenure(p.joinDate)}</span></td>
          <td>${(p.skills || []).map((s) => `<span class="chip">${esc(s)}</span>`).join('')}</td>
          <td data-train="${esc(p.id)}">${trainChip(p.id)}</td>
          <td>${statusBadge(p.status)}${p.sample ? ' <span class="badge badge-sample">サンプル</span>' : ''}</td></tr>`).join('')}</tbody></table></div>`;
      return;
    }
    body.innerHTML = note + `<div class="grid">${rows.map((p) => `
      <a class="card pcard ${p.status === '退職' ? 'retired' : ''}" href="#/staff/${esc(p.id)}">
        <div class="pcard-photo">
          ${p.photo ? `<img src="${esc(p.photo)}" alt="">` : `<span class="initials">${esc(initials(p))}</span>`}
          ${p.sample ? '<span class="tag-tl badge badge-sample">サンプル</span>' : ''}
          ${p.status !== '在籍' ? `<span class="tag-tr">${statusBadge(p.status)}</span>` : ''}
        </div>
        <div class="pcard-body">
          <div class="pcard-name">${esc(p.nameEn)}</div>
          <div class="pcard-nick">${esc(p.nickname || '')}${p.nameKm ? ` ・ <span class="km">${esc(p.nameKm)}</span>` : ''}</div>
          <div class="pcard-meta">${esc(p.role)} ・ ${age(p.birthday) ?? '—'}歳 ・ ${esc(p.birthplace || '—')}<br>勤続 ${tenure(p.joinDate)}</div>
          <div class="pcard-train" data-train="${esc(p.id)}">${trainChip(p.id)}</div>
          <div>${(p.skills || []).slice(0, 4).map((s) => `<span class="chip">${esc(s)}</span>`).join('')}${(p.skills || []).length > 4 ? `<span class="chip">+${p.skills.length - 4}</span>` : ''}</div>
        </div>
      </a>`).join('')}</div>`;
  }
  function bindStaff() {
    renderList();
    const qb = $('#aiQBtn'); const qi = $('#aiQ');
    if (qb && qi) {
    const ask = () => {
      const q = qi.value.trim(); if (!q) return;
      const out = $('#aiQOut'); out.hidden = false;
      runAI(qb, out, 'search', { question: q }, (r) => `
        <p class="ai-profile">${esc(r.answer || '')}</p>
        ${(r.matches || []).map((m) => { const p = byId(m.id); return `<a class="list-row" href="#/staff/${esc(m.id)}">${p ? avatar(p, 'av-40') : ''}<div class="lr-body"><div class="lr-name">${esc(m.name || (p && p.nameEn) || m.id)}</div><div class="lr-sub">${esc(m.why || '')}</div></div></a>`; }).join('')}`);
    };
    qb.addEventListener('click', ask);
    qi.addEventListener('keydown', (e) => { if (e.key === 'Enter') ask(); });
    }
    $('#fQ').addEventListener('input', (e) => { listState.q = e.target.value; renderList(); });
    $('#fRole').addEventListener('change', (e) => { listState.role = e.target.value; renderList(); });
    $('#fSkill').addEventListener('change', (e) => { listState.skill = e.target.value; renderList(); });
    $('#fStatus').addEventListener('change', (e) => { listState.status = e.target.value; renderList(); });
    document.querySelectorAll('.seg button').forEach((b) => b.addEventListener('click', () => {
      listState.mode = b.dataset.mode;
      try { localStorage.setItem('smStaff.listMode', listState.mode); } catch (e) { /* 無視 */ }
      document.querySelectorAll('.seg button').forEach((x) => x.classList.toggle('on', x === b));
      renderList();
    }));
  }

  // サンプルの人だけに出す仮の勤務データ（入社月以降の最大6か月。id から毎回同じ数字を作る）
  function sampleWork(p) {
    if (!p.sample || p.status === '退職') return null;
    let seed = [...p.id].reduce((s, c) => s + c.charCodeAt(0), 0);
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    const t = todayYMD(); const j = parseYMD(p.joinDate);
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(t.getFullYear(), t.getMonth() - i, 1);
      if (j && d < new Date(j.getFullYear(), j.getMonth(), 1)) continue;
      const cur = i === 0;
      // 今月は「1日（または入社日）〜今日」のうち1日だけ休んだ想定
      const start = j && j.getFullYear() === d.getFullYear() && j.getMonth() === d.getMonth() ? j.getDate() : 1;
      const span = t.getDate() - start + 1;
      const workDays = cur ? Math.max(span - (span > 3 ? 1 : 0), 0) : 22 + Math.floor(rnd() * 4);
      months.push({ label: `${d.getMonth() + 1}月`, hours: Math.round(workDays * (7.5 + rnd() * 1.5)), off: cur ? span - workDays : 4 + Math.floor(rnd() * 3), days: workDays });
    }
    const now = months[months.length - 1] || { hours: 0, off: 0, days: 0 };
    return { months, hours: now.hours, off: now.off, days: now.days };
  }

  // ---------- 休暇・勤怠・AI の小道具 ----------
  let ME = null; // ログイン中の人 { role, displayName, staffId, loginId }
  const ymdStr = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const LEAVE_KIND = { dayoff: '休み', sick: '病気', family: '家族の用事', other: 'その他' };
  const LEAVE_ST = { pending: ['承認待ち', 'badge-warn'], approved: ['承認', 'badge-ok'], rejected: ['却下', 'badge-mute'], cancelled: ['取り消し', 'badge-mute'] };
  const leaveBadge = (s) => `<span class="badge ${(LEAVE_ST[s] || ['', 'badge-mute'])[1]}">${esc((LEAVE_ST[s] || [s])[0])}</span>`;
  const leaveDays = (r) => (r.part === 'am' || r.part === 'pm') ? 0.5 : Math.round((parseYMD(r.end_date) - parseYMD(r.start_date)) / 86400000) + 1;
  const leaveSpan = (r) => (r.part === 'am' ? '午前休・' : r.part === 'pm' ? '午後休・' : '') + leaveDays(r) + '日';   // 2026-12-19: 午前休・午後休は 0.5日
  const pendingCount = () => leaves.filter((r) => r.status === 'pending').length;

  // 勤務・休みタブの中身（月ごと）
  async function loadWork(id) {
    const box = $('#workBox'); if (!box) return;
    const p = byId(id); if (!p) return;
    const t = todayYMD();
    let months = null; let note = '';
    if (!CLOUD) {
      const w = sampleWork(p);
      note = '本体のスプレッドシートとはまだつないでいません（デモ）。' + (w ? '下の数字は見た目を確かめるための仮の数字です。' : '');
      months = w ? w.months.map((m) => ({ ...m, missing: 0, leave: 0 })) : null;
    } else {
      try {
        const from = new Date(t.getFullYear(), t.getMonth() - 5, 1);
        const rows = await Store.attendance(id, ymdStr(from));
        note = '本体シート「勤怠記録」の写しから集計しています（毎日自動で更新）。休みは「出勤の記録がない日」です。';
        months = [];
        for (let i = 5; i >= 0; i--) {
          const d = new Date(t.getFullYear(), t.getMonth() - i, 1);
          const key = ymdStr(d).slice(0, 7);
          const inM = rows.filter((r) => String(r.work_date).slice(0, 7) === key);
          const lastDay = i === 0 ? t.getDate() : new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
          const leaveN = leaves.filter((r) => r.staff_id === id && r.status === 'approved').reduce((s, r) => {
            let n = 0; for (let x = parseYMD(r.start_date); x <= parseYMD(r.end_date); x = new Date(x.getFullYear(), x.getMonth(), x.getDate() + 1)) {
              if (ymdStr(x).slice(0, 7) === key && x.getDate() <= lastDay) n += (r.part === 'am' || r.part === 'pm') ? 0.5 : 1; }
            return s + n; }, 0);
          months.push({ label: `${d.getMonth() + 1}月`, days: inM.length, hours: Math.round(inM.reduce((s, r) => s + (r.work_minutes || 0), 0) / 60),
            missing: inM.filter((r) => r.clock_in && !r.clock_out).length, off: Math.max(lastDay - inM.length, 0), leave: leaveN });
        }
        if (!rows.length) months = null;
      } catch (e) { box.innerHTML = `<div class="note-box">勤怠を読めませんでした: ${esc(e.message)}</div>`; return; }
    }
    if (!months || !months.length) { box.innerHTML = `<div class="note-box">${esc(note)}<br>この人の勤怠の記録はまだありません。</div>`; return; }
    const now = months[months.length - 1]; const maxH = Math.max(...months.map((m) => m.hours), 1);
    box.innerHTML = `
      <div class="note-box" style="margin-bottom:16px">${esc(note)}</div>
      <div class="stats">
        <div class="card stat"><div class="stat-label">今月の勤務日数</div><div class="stat-value">${now.days}<small>日</small></div><div class="stat-note">${t.getMonth() + 1}月1日〜今日</div></div>
        <div class="card stat"><div class="stat-label">今月の勤務時間</div><div class="stat-value">${now.hours}<small>時間</small></div><div class="stat-note">${now.missing ? `退勤の押し忘れ ${now.missing}日（時間に入っていません）` : '1日平均 ' + (now.hours / Math.max(now.days, 1)).toFixed(1) + ' 時間'}</div></div>
        <div class="card stat"><div class="stat-label">今月の休み</div><div class="stat-value">${now.off}<small>日</small></div><div class="stat-note">うち承認済みの休暇 ${now.leave}日</div></div>
        <div class="card stat"><div class="stat-label">有給の残り</div><div class="stat-value" style="font-size:18px;color:var(--ink-3)">未設定</div><div class="stat-note">ルールを決めたら表示</div></div>
      </div>
      <section class="card card-pad"><h2 class="card-title"><span class="mark"></span>月ごとの勤務時間と休み</h2>
        <div class="bars">${months.map((m) => `
          <div class="bar-col"><div class="bar-val">${m.hours}h</div><div class="bar" style="height:${Math.round(m.hours / maxH * 120)}px"></div>
          <div class="bar-m">${m.label}</div><div class="bar-off">出勤 ${m.days}日・休み ${m.off}日</div>${m.missing ? `<div class="bar-off" style="color:var(--warn)">押し忘れ ${m.missing}</div>` : ''}</div>`).join('')}</div>
      </section>`;
  }

  // AI の結果を表示する
  const aiDemo = '<p class="note-box">デモ表示です。Supabase につなぐと、ここに AI の答えが出ます。</p>';
  const aiList = (arr) => (arr && arr.length ? `<ul class="ai-list">${arr.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="empty">—</p>');
  async function runAI(btn, out, action, payload, renderFn) {
    btn.disabled = true; const old = btn.textContent; btn.textContent = '考え中…';
    out.innerHTML = '<p class="empty">AI が読んでいます（10〜20秒ほど）…</p>';
    try {
      const r = await Store.ai(action, payload);
      out.innerHTML = r && r.demo ? aiDemo : r && r.raw ? `<p>${esc(r.raw)}</p>` : renderFn(r);
    } catch (e) { out.innerHTML = `<p class="note-box">AI を使えませんでした: ${esc(e.message)}</p>`; }
    btn.disabled = false; btn.textContent = old;
  }
  function bindAI(id) {
    const sb = $('#aiSumBtn');
    if (sb) sb.addEventListener('click', () => runAI(sb, $('#aiSumOut'), 'summary', { staffId: id }, (r) => `
      <p class="ai-profile">${esc(r.profile || '')}</p>
      <div class="ai-cols"><div><b>強み</b>${aiList(r.strengths)}</div><div><b>次の面談で聞くとよいこと</b>${aiList(r.ask_next)}</div><div><b>まだ埋まっていない項目</b>${aiList(r.missing)}</div></div>
      <p class="ai-foot">AI のまとめです。判断は日本メンバーが行ってください。</p>`));
    const gb = $('#aiGiftBtn');
    if (gb) gb.addEventListener('click', () => runAI(gb, $('#aiGiftOut'), 'gift', { staffId: id }, (r) => `
      ${(r.ideas || []).map((g) => `<div class="ai-gift"><b>${esc(g.item)}</b> <span class="chip chip-gold">${esc(g.budget || '')}</span><div class="lr-sub">${esc(g.why || '')}</div></div>`).join('')}
      ${r.ask ? `<p class="ai-foot">本人に聞くとよいこと: ${esc(r.ask)}</p>` : ''}`));
  }

  // ---------- 画面: 休暇申請（管理者） ----------
  let leaveFilter = 'pending';
  const inboxErrBox = () => (inboxErr ? '<div class="note-box" data-inboxerr style="margin-bottom:16px;color:var(--warn)">読み込めませんでした。下の一覧は最新ではないかもしれません。インターネットを確かめて、画面を開き直してください。</div>' : '');
  function viewLeaves() {
    const rows = leaves.filter((r) => leaveFilter === 'all' || r.status === leaveFilter);
    const who = (sid) => byId(sid);
    return `
      <div class="page-head"><div><h1 class="page-title">休暇申請</h1><p class="page-sub">現場スタッフが自分の画面から出した申請です。承認・却下すると、本人の画面に結果が出ます。</p></div></div>
      ${inboxErrBox()}
      <div class="toolbar"><div class="seg">${[['pending', `承認待ち（${pendingCount()}）`], ['approved', '承認'], ['rejected', '却下'], ['cancelled', '取り消し'], ['all', 'すべて']].map(([k, l]) => `<button data-lf="${k}" class="${leaveFilter === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      ${rows.length ? `<div class="stack">${rows.map((r) => { const p = who(r.staff_id); return `
        <section class="card card-pad leave-row">
          <div class="leave-who">${p ? avatar(p, 'av-40') : ''}<div><b>${esc(p ? (p.nickname || p.nameEn) : r.staff_id)}</b><div class="lr-sub">${fmtDate(r.created_at ? isoLocalDay(r.created_at) : '')} に申請</div></div></div>
          <div class="leave-body">
            <div><b>${fmtDate(r.start_date)}${r.end_date !== r.start_date ? ' 〜 ' + fmtDate(r.end_date) : ''}</b>（${leaveSpan(r)}） ・ ${esc(LEAVE_KIND[r.kind] || r.kind)} ${leaveBadge(r.status)}</div>
            ${r.reason ? `<div class="lr-sub">理由: ${esc(r.reason)}</div>` : ''}
            ${r.admin_note ? `<div class="lr-sub">メモ: ${esc(r.admin_note)}</div>` : ''}
          </div>
          ${r.status === 'pending' ? `<div class="leave-act">
            <input data-note="${esc(r.id)}" placeholder="本人へのメモ（任意・英語かやさしい日本語で）">
            <button class="btn btn-gold btn-sm" data-dec="approved" data-id="${esc(r.id)}">承認</button>
            <button class="btn btn-sm" data-dec="rejected" data-id="${esc(r.id)}">却下</button></div>` : r.status === 'approved' ? `<div class="leave-act">
            <input data-note="${esc(r.id)}" placeholder="取り消す時の本人へのメモ（任意）">
            <button class="btn btn-sm" data-dec="cancelled" data-id="${esc(r.id)}">承認した休暇を取り消す</button></div>` : ''}
        </section>`; }).join('')}</div>` : '<div class="card card-pad empty">該当する申請はありません。</div>'}`;
  }
  function bindLeaves() {
    document.querySelectorAll('[data-lf]').forEach((b) => b.addEventListener('click', () => { leaveFilter = b.dataset.lf; route(); }));
    document.querySelectorAll('[data-dec]').forEach((b) => b.addEventListener('click', async () => {
      const raw = b.dataset.id; const id = isNaN(+raw) ? raw : +raw;
      const noteEl = document.querySelector(`[data-note="${CSS.escape(raw)}"]`);
      const pair = [...document.querySelectorAll(`[data-dec][data-id="${CSS.escape(raw)}"]`)];
      const cur = leaves.find((x) => String(x.id) === raw) || {}; const note = noteEl ? noteEl.value.trim() : '';
      if (b.dataset.dec === 'cancelled' && !confirm('承認した休暇を取り消しますか？（本人の画面には「取り消し」と出ます。本人には別に伝えてください）')) return;
      if (b.disabled) return; pair.forEach((x) => { x.disabled = true; });   // 連打で2回目が「更新できませんでした」になるのを防ぐ
      try {
        await Store.updateLeave(id, { status: b.dataset.dec, admin_note: b.dataset.dec === 'cancelled' ? (note || cur.admin_note || '') : note });
        inboxSeq++;   // この前に始まった読み直しの結果は捨てる
        leaves = leaves.map((x) => (String(x.id) === raw ? { ...x, status: b.dataset.dec, admin_note: b.dataset.dec === 'cancelled' ? (note || cur.admin_note || '') : note } : x));
        try { leaves = await Store.listLeave(); } catch (e3) { /* 更新はできている。一覧は手元の内容で出す */ }
        toast({ approved: '承認しました', rejected: '却下しました', cancelled: '取り消しました' }[b.dataset.dec]); updateBadge(); route();
      } catch (e) {
        alert('更新できませんでした: ' + e.message);
        try { leaves = await Store.listLeave(); updateBadge(); route(); } catch (e2) { pair.forEach((x) => { x.disabled = false; }); }   // 本人が取り消していた時などは、読み直して今の状態を出す
      }
    }));
  }
  function updateBadge() {
    const el = $('#leaveBadge'); if (el) { const n = pendingCount(); el.textContent = n; el.hidden = !n; }
    const sr = $('#srBadge'); if (sr) { const n = srLatestPending().length; sr.textContent = n; sr.hidden = !n; }
    updateAlertBadges();
  }

  // ---------- 画面: 自己申告（本人が送った「自分のこと」を確認して名鑑へ） ----------
  const REL_JA = { wife: '妻', husband: '夫', son: '息子', daughter: '娘', father: '父', mother: '母', brother_older: '兄', sister_older: '姉', brother_younger: '弟', sister_younger: '妹', sibling: '兄弟姉妹', grand: '祖父母', other: 'その他' };
  const SR_FIELDS = [
    ['nameKm', 'クメール語の名前'], ['nameEn', '英語の名前'], ['birthday', '生年月日'], ['birthplace', '生まれた州'], ['hometown', '村・区・郡'],
    ['phone', '電話'], ['homeLoc', '今の住まい（地図）'], ['villageLoc', '実家（地図）'], ['family', '家族'], ['emergency', '緊急連絡先'], ['likes', '好きなもの'], ['dream', '夢・これから'], ['school', '通った学校'], ['jobs', '前の仕事']
  ];
  const famText = (list) => (list || []).map((f) => `${REL_JA[f.relation] || f.relation || '家族'}${f.name ? ' ' + f.name : ''}${f.birthday ? '（' + bdText(f.birthday) + '）' : ''}${f.note ? '・' + f.note : ''}`).join('、');
  function srCurrent(p, key) {
    if (!p) return '';
    if (key === 'family') return famText((p.familyMembers || []).map((f) => ({ ...f, relation: Object.keys(REL_JA).find((k) => REL_JA[k] === f.relation) || f.relation })));
    if (key === 'emergency') return p.emergency && p.emergency.name ? `${p.emergency.name}（${p.emergency.relation || ''}）${p.emergency.phone || ''}` : '';
    if (key === 'dream') return ((p.dreams || []).slice(-1)[0] || {}).text || '';
    if (key === 'school') return (p.education || []).map((e) => e.school).join('、');
    if (key === 'jobs') return (p.careerBefore || []).map((c) => c.company).join('、');
    if (key === 'birthday') return p.birthday ? bdText(p.birthday) : '';
    if (key === 'homeLoc') return locInput(p.homeLocation);
    if (key === 'villageLoc') return locInput(p.villageLocation);
    return p[key] || '';
  }
  function srNew(d, key) {
    if (key === 'family') return famText(d.family);
    if (key === 'emergency') return d.emergency && (d.emergency.name || d.emergency.phone) ? `${d.emergency.name || ''}（${d.emergency.relation || ''}）${d.emergency.phone || ''}` : '';
    if (key === 'birthday') return d.birthday ? bdText(d.birthday) : '';
    if (key === 'homeLoc' || key === 'villageLoc') return locInput(d[key]);
    return d[key] || '';
  }
  // 2026-12-19: 同じ人の確認待ちが何件もある時は、いちばん新しい1件だけを出す（古い申告を反映して、新しい値を古い値で上書きしないため）。
  //   古い分は、新しい1件を反映・見送りした時に一緒に「見送り」にする
  const srTime = (r) => Date.parse(r.created_at) || 0;
  function srLatestPending() {
    const seen = new Set();
    return reports.filter((r) => r.status === 'pending').sort((a, b) => srTime(b) - srTime(a) || (b.id > a.id ? 1 : -1))
      .filter((r) => (seen.has(r.staff_id) ? false : (seen.add(r.staff_id), true)));
  }
  const srOlderPending = (r) => reports.filter((x) => x.status === 'pending' && x.staff_id === r.staff_id && String(x.id) !== String(r.id));
  // もう名鑑に入っている内容か（学校・前の仕事・家族は「足す」項目なので、同じものを2回足さない）
  const srNorm = (v) => String(v || '').trim();
  const srFamHas = (p, f) => (p.familyMembers || []).some((m) => m.relation === (REL_JA[f.relation] || 'その他') && srNorm(m.name) === srNorm(f.name) && srNorm(m.birthday) === srNorm(f.birthday));
  const srBirthdayCoarser = (p, d) => !!(p && p.birthday && d.birthday && String(p.birthday).length > String(d.birthday).length && String(p.birthday).indexOf(String(d.birthday)) === 0);
  function srAlready(p, d, key) {
    if (!p) return false;
    if (key === 'birthday') return srBirthdayCoarser(p, d);
    if (key === 'school') return (p.education || []).some((e) => srNorm(e.school) === srNorm(d.school));
    if (key === 'jobs') return (p.careerBefore || []).some((c) => srNorm(c.company) === srNorm(d.jobs));
    if (key === 'family') return (d.family || []).length > 0 && (d.family || []).every((f) => srFamHas(p, f));
    return false;
  }
  // 送った日時（UTC）を、見ている人の端末の日付にする（朝早い申請が前の日に見えないように）
  const isoLocalDay = (iso) => { const x = new Date(iso); return isNaN(x) ? String(iso || '').slice(0, 10) : ymdStr(x); };
  let srFilter = 'pending';
  function viewReports() {
    const latest = srLatestPending(); const latestIds = new Set(latest.map((r) => String(r.id)));
    const rows = srFilter === 'pending' ? latest : reports.filter((r) => srFilter === 'all' || r.status === srFilter);
    const st = { pending: ['確認待ち', 'badge-warn'], applied: ['反映済み', 'badge-ok'], dismissed: ['見送り', 'badge-mute'] };
    return `
      <div class="page-head"><div><h1 class="page-title">自己申告</h1><p class="page-sub">現場スタッフが自分の画面の「自分のこと」から送った内容です。名鑑に入れる項目を選んで「反映」してください。クメール語で書かれていることがあります。</p></div></div>
      ${inboxErrBox()}
      <div class="toolbar"><div class="seg">${[['pending', `確認待ち（${srLatestPending().length}）`], ['applied', '反映済み'], ['dismissed', '見送り'], ['all', 'すべて']].map(([k, l]) => `<button data-srf="${k}" class="${srFilter === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      ${rows.length ? `<div class="stack">${rows.map((r) => { const p = byId(r.staff_id); const d = r.data || {}; const act = r.status === 'pending' && latestIds.has(String(r.id)); const older = act ? srOlderPending(r).length : 0; return `
        <section class="card card-pad">
          <div class="leave-who">${p ? avatar(p, 'av-40') : ''}<div><b>${esc(p ? (p.nickname || p.nameEn) : r.staff_id)}</b> <span class="badge ${st[r.status][1]}">${st[r.status][0]}</span>${r.status === 'pending' && !act ? ' <span class="badge badge-mute">古い申告（新しい申告あり）</span>' : ''}<div class="lr-sub">${fmtDate(isoLocalDay(r.created_at))} に送信${older ? ` ・ これより古い申告が ${older}件あります（この申告を反映・見送りすると、一緒に見送りになります）` : ''}</div></div></div>
          <table class="sr-table"><thead><tr><th>項目</th><th>名鑑の今</th><th>申告の内容</th><th>${act ? '反映' : ''}</th></tr></thead><tbody>
          ${SR_FIELDS.map(([k, label]) => { const nv = srNew(d, k); if (!nv) return ''; const cv = srCurrent(p, k); const same = cv === nv || srAlready(p, d, k); return `
            <tr class="${same ? 'same' : ''}"><th>${label}</th><td class="cur">${esc(cv || '—')}</td><td class="new ${['nameKm'].includes(k) ? 'km' : ''}">${esc(nv)}</td>
            <td>${act ? `<input type="checkbox" data-sr="${esc(r.id)}" data-key="${k}" ${same ? '' : 'checked'}>` : ''}</td></tr>`; }).join('')}
          </tbody></table>
          ${act ? `<div class="sr-act"><button class="btn" data-srd="${esc(r.id)}">見送る</button><button class="btn btn-gold" data-sra="${esc(r.id)}">選んだ項目を名鑑に反映</button></div>` : ''}
        </section>`; }).join('')}</div>` : '<div class="card card-pad empty">該当する申告はありません。</div>'}`;
  }
  // 申告を名鑑のカルテに入れる（家族は、名前も誕生日も空の「同じ続柄」の行があればそこを埋め、なければ足す）
  function applyReport(p, d, keys) {
    const n = JSON.parse(JSON.stringify(p)); const today = ymdStr(todayYMD());
    keys.forEach((k) => {
      if (k === 'birthday' && srBirthdayCoarser(n, d)) return;   // 名鑑に年月日まであるのに、申告が年（年月）だけ → 上書きしない
      if (['nameKm', 'nameEn', 'birthday', 'birthplace', 'hometown', 'phone', 'likes'].includes(k)) n[k] = d[k];
      else if (k === 'homeLoc') { const v = safeLoc(d.homeLoc); if (v) n.homeLocation = v; }       // 読めないリンクの時は、今の場所を消さない
      else if (k === 'villageLoc') { const v = safeLoc(d.villageLoc); if (v) n.villageLocation = v; }
      else if (k === 'emergency') { const e0 = n.emergency || {}; n.emergency = { name: d.emergency.name || e0.name || '', relation: d.emergency.relation || e0.relation || '', phone: d.emergency.phone || e0.phone || '' }; }
      // 「足す」項目は、同じものがもう入っていれば足さない（同じ内容の申告を2回反映しても、名鑑に2行できない）
      else if (k === 'dream') { n.dreams = n.dreams || []; if (srNorm((n.dreams.slice(-1)[0] || {}).text) !== srNorm(d.dream)) n.dreams.push({ date: today, text: d.dream }); }
      else if (k === 'school') { n.education = n.education || []; if (!srAlready(n, d, 'school')) n.education.push({ period: '', school: d.school, note: '本人の申告' }); }
      else if (k === 'jobs') { n.careerBefore = n.careerBefore || []; if (!srAlready(n, d, 'jobs')) n.careerBefore.push({ period: '', company: d.jobs, duty: '本人の申告' }); }
      else if (k === 'family') {
        n.familyMembers = n.familyMembers || [];
        (d.family || []).forEach((f) => {
          const rel = REL_JA[f.relation] || 'その他';
          if (srFamHas(n, f)) return;   // 同じ続柄・名前・誕生日の人がもういる
          const sameName = srNorm(f.name) && n.familyMembers.find((m) => m.relation === rel && srNorm(m.name) === srNorm(f.name));
          if (sameName) { sameName.birthday = f.birthday || sameName.birthday || ''; return; }   // 同じ人の誕生日だけが新しくなった
          const slot = n.familyMembers.find((m) => m.relation === rel && !m.name && !m.birthday);
          if (slot) { slot.name = f.name || ''; slot.birthday = f.birthday || ''; slot.note = [slot.note, f.note, '本人の申告'].filter(Boolean).join('・'); }
          else n.familyMembers.push({ relation: rel, name: f.name || '', birthday: f.birthday || '', note: [f.note, '本人の申告'].filter(Boolean).join('・') });
        });
      }
    });
    return n;
  }
  // 同じ人の、これより古い確認待ちを「見送り」にする（失敗しても先へ進む。残った分は次に開いた時に出る）
  async function srDismissOlder(r) {
    inboxSeq++;
    for (const o of srOlderPending(r).filter((x) => srTime(x) <= srTime(r))) { try { await Store.setSelfReportStatus(o.id, 'dismissed'); } catch (e) { /* 次に開いた時にまた出る */ } }
  }
  function bindReports() {
    document.querySelectorAll('[data-srf]').forEach((b) => b.addEventListener('click', () => { srFilter = b.dataset.srf; route(); }));
    const idOf = (raw) => (isNaN(+raw) ? raw : +raw);
    document.querySelectorAll('[data-sra]').forEach((b) => b.addEventListener('click', async () => {
      const r = reports.find((x) => String(x.id) === b.dataset.sra); const p = r && byId(r.staff_id);
      if (!r || !p) { alert('スタッフが見つかりません。'); return; }
      const keys = [...document.querySelectorAll(`[data-sr="${CSS.escape(b.dataset.sra)}"]:checked`)].map((c) => c.dataset.key);
      if (!keys.length) { alert('反映する項目を選んでください。'); return; }
      b.disabled = true;
      if (await persist(applyReport(p, r.data || {}, keys))) {
        try { await Store.setSelfReportStatus(idOf(b.dataset.sra), 'applied'); } catch (e) { alert('名鑑には入りましたが、申告の状態を変えられませんでした: ' + e.message); }
        await srDismissOlder(r);
        reports = await Store.listSelfReports(); updateBadge(); toast('名鑑に反映しました'); route();
      } else b.disabled = false;
    }));
    document.querySelectorAll('[data-srd]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('この申告を見送りますか？（名鑑は変わりません）')) return;
      try { const r0 = reports.find((x) => String(x.id) === b.dataset.srd); await Store.setSelfReportStatus(idOf(b.dataset.srd), 'dismissed'); if (r0) await srDismissOlder(r0); reports = await Store.listSelfReports(); updateBadge(); route(); }
      catch (e) { alert('更新できませんでした: ' + e.message); }
    }));
  }

  // ---------- 画面: 個人カルテ ----------
  let profileTab = 'basic';
  // ---------- 会社の端末（2026-12-07） ----------
  const findMyBadge = (v) => v === 'オン' ? '<span class="badge badge-ok">オン</span>' : v === 'オフ' ? '<span class="badge badge-warn">オフ</span>' : `<span class="badge">${esc(v || '未確認')}</span>`;
  function deviceTable(rows, withWho) {
    if (!rows.length) return '<p class="empty">登録なし。「編集」の「会社の端末」から足せます。</p>';
    const sorted = [...rows].sort((a, b) => (!!a.returned - !!b.returned) || String(a.no || '').localeCompare(String(b.no || '')));
    return `<div class="table-wrap"><table class="tbl"><thead><tr><th>番号</th>${withWho ? '<th>持っている人</th>' : ''}<th>機種</th><th>シリアル</th><th>電話</th><th>Apple アカウント</th><th>「探す」</th><th>渡した日</th><th>メモ</th></tr></thead><tbody>
      ${sorted.map((r) => `<tr${r.returned ? ' style="opacity:.55"' : ''}><td><b>${esc(r.no || '—')}</b></td>${withWho ? `<td><a href="#/staff/${esc(r._id)}">${esc(r._who)}</a></td>` : ''}<td>${esc(r.model || '—')}</td><td class="num">${esc(r.serial || '—')}</td><td class="num">${esc(r.phone || '—')}</td><td>${esc(r.appleId || '—')}</td><td>${findMyBadge(r.findMy)}</td><td>${r.handed ? fmtDate(r.handed) : '—'}${r.returned ? `<div class="lr-sub">${fmtDate(r.returned)} に返却</div>` : ''}</td><td>${esc(r.note || '')}</td></tr>`).join('')}
      </tbody></table></div>`;
  }
  function viewDevices() {
    const rows = [];
    staff.forEach((p) => (p.devices || []).forEach((d) => rows.push({ ...d, _id: p.id, _who: p.nickname || p.nameEn })));
    const out = rows.filter((r) => !r.returned);
    // 同じ Apple アカウントが2台以上に入っていたら知らせる（「探す」で同じ人の物に見え、写真・連絡先も混ざる）
    const seen = {}; out.forEach((r) => { const k = String(r.appleId || '').trim().toLowerCase(); if (k) (seen[k] = seen[k] || []).push(r); });
    const dup = Object.keys(seen).filter((k) => seen[k].length > 1);
    const offOrUnknown = out.filter((r) => r.findMy !== 'オン');
    return `
      <div class="page-head"><h1 class="page-title">会社の端末</h1></div>
      <p class="page-sub">だれがどの端末を持っているか。返してもらった端末は薄く表示します。パスワードはここに書きません。</p>
      ${dup.length ? `<div class="memo" style="border-color:var(--warn);background:var(--warn-soft)"><b>同じ Apple アカウントが複数の端末に入っています:</b> ${dup.map((k) => `${esc(k)}（${seen[k].map((r) => esc(r.no || '番号なし') + '・' + esc(r._who)).join(' / ')}）`).join('、')}。1台に1つずつにしてください。</div>` : ''}
      ${offOrUnknown.length ? `<div class="memo"><b>「探す」がオンになっていない端末:</b> ${offOrUnknown.map((r) => esc(r.no || '番号なし') + '・' + esc(r._who)).join('、')}</div>` : ''}
      <section class="card card-pad" style="margin-top:12px">${deviceTable(rows, true)}</section>`;
  }

  function viewProfile(id) {
    const p = byId(id);
    if (!p) return `<div class="card card-pad">スタッフが見つかりません。<a href="#/staff">一覧へ戻る</a></div>`;
    const d = daysToBirthday(p.birthday);
    const langs = p.languages || {};
    const tabBtn = (k, label) => `<button data-tab="${k}" class="${profileTab === k ? 'on' : ''}">${label}</button>`;
    const panel = (k, html) => `<div class="tab-panel" data-panel="${k}" ${profileTab === k ? '' : 'hidden'}>${html}</div>`;

    const dreamsSorted = [...(p.dreams || [])].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const latestDream = dreamsSorted[0];
    const basic = `
      ${latestDream ? `<div class="dream-hero"><div class="dream-label">今後の夢・これからどうしたいか<span>${fmtDate(latestDream.date)} に聞いた</span></div><div class="dream-text">「${esc(latestDream.text)}」</div></div>` : ''}
      <div class="two-col">
        <section class="card card-pad"><h2 class="card-title"><span class="mark"></span>本人のこと</h2>
          <dl class="kv">
            <dt>クメール語表記</dt><dd class="km">${esc(p.nameKm || '—')}</dd>
            <dt>日本語の呼び名</dt><dd>${esc(p.nickname || '—')}</dd>
            <dt>英語表記</dt><dd>${esc(p.nameEn)}</dd>
            <dt>生年月日</dt><dd>${fmtDate(p.birthday)}（${age(p.birthday) ?? '—'}歳）</dd>
            <dt>出身地</dt><dd><b>${esc(p.birthplace || '—')}</b>${p.hometown ? ` ・ ${esc(p.hometown)}` : ''}</dd>
            <dt>家族のメモ</dt><dd>${esc(p.family || '—')}</dd>
            <dt>性別</dt><dd>${esc(p.gender || '—')}</dd>
          </dl></section>
        <section class="card card-pad"><h2 class="card-title"><span class="mark"></span>仕事のこと</h2>
          <dl class="kv">
            <dt>役職</dt><dd>${esc(p.role || '—')}</dd>
            <dt>雇用形態</dt><dd>${esc(p.employment || '—')}</dd>
            <dt>状態</dt><dd>${statusBadge(p.status)}</dd>
            <dt>入社日</dt><dd>${fmtDate(p.joinDate)}（勤続 ${tenure(p.joinDate)}）</dd>
            <dt>できる作業</dt><dd>${(p.skills || []).map((s) => `<span class="chip chip-gold">${esc(s)}</span>`).join('') || '—'}</dd>
            <dt>給与（月）</dt><dd>${salaryCheckNote(p)}${p.salary ? `<b>${esc(p.salary)}$</b>` : '—'}${(p.salaryHistory || []).length ? `<div class="lr-sub">${[...p.salaryHistory].sort((a, b) => (b.date || '').localeCompare(a.date || '')).map((h) => `${esc(h.date ? fmtDate(h.date) : '—')}〜 ${esc(h.amount)}$${h.note ? '（' + esc(h.note) + '）' : ''}`).join('<br>')}</div>` : ''}</dd>
          </dl></section>
        <section class="card card-pad"><h2 class="card-title"><span class="mark"></span>連絡先</h2>
          <dl class="kv">
            <dt>電話</dt><dd>${esc(p.phone || '—')}</dd>
            <dt>Telegram</dt><dd>${esc(p.telegram || '—')}</dd>
            <dt>住まい</dt><dd>${esc(p.address || '—')}</dd>
            <dt>緊急連絡先</dt><dd>${p.emergency && p.emergency.name ? `${esc(p.emergency.name)}（${esc(p.emergency.relation || '—')}）<br>${esc(p.emergency.phone || '')}` : '—'}</dd>
          </dl></section>
        <section class="card card-pad"><h2 class="card-title"><span class="mark"></span>ことば</h2>
          ${LANGS.map(([k, label]) => { const lv = +(langs[k] || 0); return `
            <div class="lang-bar"><span class="ln">${label}</span>
            <div class="dots">${[1, 2, 3].map((i) => `<i class="${i <= lv ? 'on' : ''}"></i>`).join('')}</div>
            <span class="lv">${LANG_LV[lv]}</span></div>`; }).join('')}
        </section>
      </div>
      <div class="two-col" style="margin-top:16px">
        <section class="card card-pad"><h2 class="card-title"><span class="mark"></span>今の住まい（地図）</h2>${locMap(p.homeLocation)}</section>
        <section class="card card-pad"><h2 class="card-title"><span class="mark"></span>実家（村）</h2>${locMap(p.villageLocation)}</section>
      </div>
      <section class="card card-pad" style="margin-top:16px"><h2 class="card-title"><span class="mark"></span>家族</h2>
        ${(p.familyMembers || []).length ? `<div class="fam-list">${p.familyMembers.map((f) => { const fd = daysToBirthday(f.birthday); return `
          <div class="fam-item">
            <span class="chip chip-gold">${esc(f.relation || '家族')}</span>
            <div class="fam-body"><b>${esc(f.name || '名前未確認')}</b> ・ ${esc(ageText(f.birthday))}
              <div class="lr-sub">${esc(bdText(f.birthday))}${fd != null && fd <= 60 ? ` ・ 誕生日まであと${fd}日` : ''}${f.note ? ` ・ ${esc(f.note)}` : ''}</div></div>
          </div>`; }).join('')}</div>` : '<p class="empty">まだ登録がありません。「編集」から、奥さん・子ども・両親などを1人ずつ足せます。</p>'}
      </section>
      <section class="card card-pad" style="margin-top:16px"><h2 class="card-title"><span class="mark"></span>会社の端末</h2>
        ${deviceTable(p.devices || [], false)}
      </section>`;

    const learn = `
      <div class="two-col">
        <section class="card card-pad"><h2 class="card-title"><span class="mark"></span>資格・免許・修了証</h2>
          ${(p.qualifications || []).length ? `<ul class="timeline">${p.qualifications.map((q) => `
            <li><div class="tl-date">${fmtDate(q.date)}</div><div class="tl-title">${esc(q.name)}</div>${q.note ? `<div class="tl-sub">${esc(q.note)}</div>` : ''}</li>`).join('')}</ul>`
            : '<p class="empty">登録なし</p>'}
        </section>
        <section class="card card-pad"><h2 class="card-title"><span class="mark"></span>学歴</h2>
          ${(p.education || []).length ? `<ul class="timeline">${p.education.map((e) => `
            <li><div class="tl-date">${esc(e.period || '—')}</div><div class="tl-title">${esc(e.school)}</div>${e.note ? `<div class="tl-sub">${esc(e.note)}</div>` : ''}</li>`).join('')}</ul>`
            : '<p class="empty">登録なし</p>'}
        </section>
      </div>
      <section class="card card-pad" style="margin-top:16px"><h2 class="card-title"><span class="mark"></span>社内の研修・教育の記録</h2>
        ${(p.trainings || []).length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>日付</th><th>内容</th><th>教えた人</th><th>結果</th></tr></thead><tbody>
          ${[...p.trainings].sort((a, b) => (b.date || '').localeCompare(a.date || '')).map((t) => `<tr><td>${fmtDate(t.date)}</td><td>${esc(t.title)}</td><td>${esc(t.by || '—')}</td><td>${t.result ? `<span class="chip chip-gold">${esc(t.result)}</span>` : '—'}</td></tr>`).join('')}
          </tbody></table></div>` : '<p class="empty">記録なし</p>'}
      </section>`;

    const career = `
      <section class="card card-pad"><h2 class="card-title"><span class="mark"></span>今後の夢・これからどうしていきたいか</h2>
        ${dreamsSorted.length ? dreamsSorted.map((d) => `<div class="memo"><div class="memo-meta">${fmtDate(d.date)} に聞いた</div>${esc(d.text)}</div>`).join('')
          : '<p class="empty">まだ聞けていません。面談のときに聞いて「編集」から書き足してください。</p>'}
      </section>
      <div class="two-col" style="margin-top:16px">
        <section class="card card-pad"><h2 class="card-title"><span class="mark"></span>入社してからの職務</h2>
          ${(p.careerAfter || []).length ? `<ul class="timeline">${[...p.careerAfter].sort((a, b) => (b.date || '').localeCompare(a.date || '')).map((c) => `
            <li><div class="tl-date">${fmtDate(c.date)}〜</div><div class="tl-title">${esc(c.role)}</div>${c.duty ? `<div class="tl-sub">${esc(c.duty)}</div>` : ''}</li>`).join('')}</ul>`
            : '<p class="empty">登録なし</p>'}
        </section>
        <section class="card card-pad"><h2 class="card-title"><span class="mark"></span>入社前の経歴</h2>
          ${(p.careerBefore || []).length ? `<ul class="timeline">${p.careerBefore.map((c) => `
            <li><div class="tl-date">${esc(c.period || '—')}</div><div class="tl-title">${esc(c.company)}</div>${c.duty ? `<div class="tl-sub">${esc(c.duty)}</div>` : ''}</li>`).join('')}</ul>`
            : '<p class="empty">登録なし</p>'}
        </section>
      </div>`;

    // 勤務・休み（中身は loadWork が後から入れる。本番=勤怠の写し、デモ=仮の数字）
    const myLeaves = leaves.filter((r) => r.staff_id === p.id && r.status !== 'cancelled');
    const workTab = `<div id="workBox"><p class="empty">読み込み中…</p></div>
      <section class="card card-pad" style="margin-top:16px"><h2 class="card-title"><span class="mark"></span>休暇申請の記録</h2>
        ${myLeaves.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>期間</th><th>種類</th><th>理由</th><th>結果</th></tr></thead><tbody>
          ${myLeaves.map((r) => `<tr><td>${fmtDate(r.start_date)}${r.end_date !== r.start_date ? '〜' + fmtDate(r.end_date) : ''}（${leaveSpan(r)}）</td><td>${esc(LEAVE_KIND[r.kind] || r.kind)}</td><td>${esc(r.reason || '—')}</td><td>${leaveBadge(r.status)}</td></tr>`).join('')}
          </tbody></table></div>` : '<p class="empty">申請はまだありません。</p>'}
      </section>`;

    // AI 要約（基本情報タブの上）
    const aiBox = `<section class="card card-pad ai-card" id="aiSummary">
        <div class="ai-head"><h2 class="card-title" style="margin:0"><span class="ai-mark">✦</span>AI のまとめ</h2>
        <button class="btn btn-sm btn-dark" id="aiSumBtn">カルテを要約する</button></div>
        <div id="aiSumOut" class="ai-out"><p class="empty">押すと、経歴・面談メモ・夢から人物像と「次の面談で聞くとよいこと」を出します。</p></div>
      </section>`;

    const bday = `
      <div class="two-col">
        <section class="card card-pad"><h2 class="card-title"><span class="mark"></span>次の誕生日</h2>
          ${p.birthday ? `<div class="bd-hero"><div class="bd-num">${d === 0 ? '今日！' : 'あと' + d + '日'}</div>
            <div>${fmtDate(p.birthday).replace(/^\d+年/, '')}<br><span style="color:var(--ink-3)">${age(p.birthday) + (d === 0 ? 0 : 1)}歳になります</span></div></div>` : '<p class="empty">誕生日が未登録です</p>'}
          <dl class="kv" style="margin-top:14px"><dt>好きなもの</dt><dd>${esc(p.likes || '未登録（会話で聞いておくとプレゼント選びに役立ちます）')}</dd></dl>
        </section>
        <section class="card card-pad"><h2 class="card-title"><span class="mark"></span>これまでのプレゼント</h2>
          ${(p.gifts || []).length ? `<ul class="timeline">${[...p.gifts].sort((a, b) => String(b.year).localeCompare(String(a.year))).map((g) => `<li><div class="tl-date">${esc(g.year)}年</div><div class="tl-title">${esc(g.item)}</div></li>`).join('')}</ul>` : '<p class="empty">まだありません。贈ったら「編集」から記録してください（同じ物を2回贈らないため）。</p>'}
        </section>
      </div>
      ${AI_ON ? `<section class="card card-pad ai-card" style="margin-top:16px">
        <div class="ai-head"><h2 class="card-title" style="margin:0"><span class="ai-mark">✦</span>AI のプレゼント案</h2>
        <button class="btn btn-sm btn-dark" id="aiGiftBtn">案を出す</button></div>
        <div id="aiGiftOut" class="ai-out"><p class="empty">好きなものと過去のプレゼントから、プノンペンで買える候補を出します。</p></div>
      </section>` : ''}`;

    // できごと・ケアの記録（病気・ケガ・お金の貸し借り・お祝い・家族のことなど。日本メンバーだけが見る）
    const evs = [...(p.events || [])].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const owed = evs.filter((e) => e.kind === 'お金の貸し借り' && (e.repay === '未返済' || e.repay === '一部返済'));
    const owedSum = owed.reduce((t, e) => t + (+e.amount || 0) - (+e.repaid || 0), 0);
    const evLink = (u) => (/^https:\/\//.test(u || '') ? ` <a href="${esc(u)}" target="_blank" rel="noopener">証拠を開く</a>` : '');
    const events = `
      <section class="card card-pad"><h2 class="card-title"><span class="mark"></span>できごと・ケアの記録</h2>
        <p class="page-sub" style="margin:-6px 0 12px">病気・ケガ、お金の貸し借り、お祝いや支援、家族のことなどを日付つきで残します。日本メンバーだけが見ます。</p>
        ${owed.length ? `<div class="memo" style="border-color:var(--warn);background:var(--warn-soft)"><b>返済待ちの貸付: ${owedSum.toFixed(2)}$</b>（${owed.length}件）</div>` : ''}
        ${evs.length ? `<ul class="timeline">${evs.map((e) => `
          <li><div class="tl-date">${fmtDate(e.date)}</div>
            <div class="tl-title"><span class="chip">${esc(e.kind || 'その他')}</span>${esc(e.title || '')}${e.amount ? ` <span class="chip chip-gold">${esc(e.amount)}$</span>` : ''}${e.repay ? ` ${e.repay === '返済済み' || e.repay === '返済なし' ? `<span class="badge badge-ok">${esc(e.repay)}</span>` : `<span class="badge badge-warn">${esc(e.repay)}${e.repaid ? '（' + esc(e.repaid) + '$ 返済）' : ''}</span>`}` : ''}</div>
            ${e.detail || e.link ? `<div class="tl-sub">${esc(e.detail || '')}${evLink(e.link)}</div>` : ''}</li>`).join('')}</ul>`
          : '<p class="empty">記録はまだありません。「編集」から書き足してください。</p>'}
      </section>`;

    const notes = `
      <section class="card card-pad"><h2 class="card-title"><span class="mark"></span>面談・気づきのメモ</h2>
        <p class="page-sub" style="margin:-6px 0 12px">日本メンバーだけが見るメモです。</p>
        ${(p.notes || []).length ? [...p.notes].sort((a, b) => (b.date || '').localeCompare(a.date || '')).map((n) => `
          <div class="memo"><div class="memo-meta">${n.kind ? `<span class="chip chip-gold">${esc(n.kind)}</span>` : ''}${fmtDate(n.date)} ・ ${esc(n.by || '—')}</div>${esc(n.text)}</div>`).join('') : '<p class="empty">メモはまだありません。</p>'}
        <div style="display:flex;gap:8px;margin-top:10px">
          <input id="quickNote" placeholder="メモを書き足す（例: 遅刻が続いたので声をかけた）" style="flex:1;border:1px solid var(--line-2);border-radius:8px;padding:8px 10px">
          <button class="btn btn-dark" id="quickNoteBtn">追加</button>
        </div>
        <div class="iv-start">
          <a class="btn btn-gold" href="#/interview/${esc(p.id)}">▶ 初回面談をはじめる</a>
          <span class="iv-start-note">${ivDraft(p.id) ? '書きかけの面談があります（続きから書けます）' : '質問が順に出ます。答えを書くと聞いた時刻も残ります。'}</span>
        </div>
      </section>`;

    return `
      <div class="crumb"><a href="#/staff">スタッフ一覧</a> ／ ${esc(p.nameEn)}</div>
      <div class="profile-head">
        ${avatar(p, 'av-big')}
        <div class="ph-main">
          <h1 class="ph-name">${esc(p.nameEn)}<span class="ph-nick">${esc(p.nickname || '')}</span></h1>
          ${p.nameKm ? `<div class="ph-km km">${esc(p.nameKm)}</div>` : ''}
          <div style="margin-top:8px">${statusBadge(p.status)} <span class="chip chip-gold">${esc(p.role)}</span><span class="chip">${esc(p.employment)}</span>${p.sample ? '<span class="badge badge-sample">サンプル</span>' : ''}</div>
          <div class="ph-facts">
            <span><b>年齢</b>${age(p.birthday) ?? '—'}歳</span>
            <span><b>誕生日</b>${fmtDate(p.birthday).replace(/^\d+年/, '')}${d != null && d <= 30 ? `（あと${d}日）` : ''}</span>
            <span><b>出身</b>${esc(p.birthplace || '—')}${p.hometown ? '・' + esc(p.hometown) : ''}</span>
            <span><b>入社</b>${fmtDate(p.joinDate)}</span>
            <span><b>勤続</b>${tenure(p.joinDate)}</span>
          </div>
        </div>
        <div class="ph-actions">
          <a class="btn btn-gold" href="#/edit/${esc(p.id)}">✎ 編集</a>
          <button class="btn" id="printBtn">印刷</button>
        </div>
      </div>
      <div data-train-card="${esc(p.id)}" style="margin-bottom:16px">${trainCard(p.id)}</div>
      <div class="tabs">${tabBtn('basic', '基本情報')}${tabBtn('career', '職務経歴・夢')}${tabBtn('learn', '資格・学び')}${tabBtn('work', '勤務・休み')}${tabBtn('bday', '誕生日・好きなもの')}${tabBtn('events', 'できごと・ケア')}${tabBtn('notes', '面談メモ')}</div>
      ${panel('basic', (AI_ON ? aiBox : '') + basic)}${panel('career', career)}${panel('learn', learn)}${panel('work', workTab)}${panel('bday', bday)}${panel('events', events)}${panel('notes', notes)}`;
  }
  function bindProfile(id) {
    document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => {
      profileTab = b.dataset.tab;
      document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
      document.querySelectorAll('.tab-panel').forEach((pnl) => { pnl.hidden = pnl.dataset.panel !== profileTab; });
    }));
    const pb = $('#printBtn'); if (pb) pb.addEventListener('click', () => window.print());
    const qb = $('#quickNoteBtn');
    if (qb) qb.addEventListener('click', async () => {
      const inp = $('#quickNote'); const text = inp.value.trim(); if (!text) return;
      const p = JSON.parse(JSON.stringify(byId(id))); p.notes = p.notes || [];
      p.notes.push({ date: ymdStr(todayYMD()), by: ME ? ME.displayName : '日本メンバー', text });
      if (await persist(p)) { toast('メモを追加しました'); route(); }
    });
    bindAI(id);
    loadWork(id);
  }

  // ---------- 画面: 面談（雛形に沿って聞きながら書く） ----------
  // 書きかけはこのタブの sessionStorage にだけ置く（読み込み直しても消えない・タブを閉じれば消える・端末に長く残さない）
  const IV_KEY = (id) => 'smStaff.iv.' + id;
  const ivDraft = (id) => { try { return JSON.parse(sessionStorage.getItem(IV_KEY(id)) || 'null'); } catch (e) { return null; } };
  const ivSave = (id, d) => { try { sessionStorage.setItem(IV_KEY(id), JSON.stringify(d)); } catch (e) { /* 書けなくても画面の入力は残る */ } };
  const ivClear = (id) => { try { sessionStorage.removeItem(IV_KEY(id)); } catch (e) { /* 無視 */ } };
  const hm = (d = new Date()) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  const IV_LANGS = ['クメール語', '日本語', '英語', 'まざっている'];
  let ivKm = false; // クメール語も出す（本人に画面を見せるとき）

  function viewInterview(id) {
    const p = byId(id); const T = (window.INTERVIEW_TEMPLATES || {}).first;
    if (!p || !T) return '<p class="empty">見つかりませんでした。</p>';
    const d = ivDraft(id) || { tpl: 'first', startedAt: new Date().toISOString(), answers: {}, memo: '', interviewer: ME ? ME.displayName : '', lang: 'クメール語' };
    ivSave(id, d);
    const hasKm = T.questions.every((q) => q.km);
    const say = (o, cls = '') => `<div class="iv-say ${cls}"><div class="iv-ja">${esc(o.ja)}</div><div class="iv-en">${esc(o.en)}</div>${hasKm && o.km ? `<div class="iv-km km" ${ivKm ? '' : 'hidden'}>${esc(o.km)}</div>` : ''}</div>`;
    return `
      <div class="crumb"><a href="#/staff">スタッフ一覧</a> ／ <a href="#/staff/${esc(p.id)}">${esc(p.nameEn)}</a> ／ ${esc(T.title)}</div>
      <div class="page-head iv-head"><div><h1 class="page-title">${esc(T.title)}：${esc(p.nickname || p.nameEn)}</h1>
        <p class="page-sub">はじめた時刻 ${hm(new Date(d.startedAt))}　答えを書くと、その質問を聞いた時刻が残ります。飛ばしてもかまいません。</p></div>
        <label class="iv-toggle ${hasKm ? '' : 'is-off'}"><input type="checkbox" id="ivKm" ${ivKm && hasKm ? 'checked' : ''} ${hasKm ? '' : 'disabled'}> クメール語も出す${hasKm ? '' : '（校閲待ち）'}</label>
      </div>
      <div class="iv-meta">
        <label class="field"><span>聞いた人</span><input id="ivWho" value="${esc(d.interviewer || '')}" placeholder="例: Daisuke・ロン君"></label>
        <label class="field"><span>答えの言語</span><select id="ivLang">${opts(IV_LANGS, d.lang || 'クメール語')}</select></label>
      </div>
      ${say(T.intro, 'iv-intro')}
      <ol class="iv-list">${T.questions.map((q, i) => { const a = d.answers[q.key] || {}; return `
        <li class="card card-pad iv-q" data-key="${esc(q.key)}">
          <div class="iv-qhead"><span class="iv-no">${i + 1}</span><b>${esc(q.label)}</b><span class="iv-at" data-at>${a.at ? esc(a.at) + ' に聞いた' : ''}</span></div>
          ${say(q)}
          ${q.care ? `<div class="iv-care">聞き方の注意：${esc(q.care)}</div>` : ''}
          <textarea class="iv-a" rows="3" placeholder="答えを書く">${esc(a.a || '')}</textarea>
        </li>`; }).join('')}
        <li class="card card-pad iv-q"><div class="iv-qhead"><span class="iv-no">＋</span><b>そのほか気づいたこと</b></div>
          <textarea id="ivMemo" rows="3" placeholder="表情・雰囲気・次に聞きたいことなど（日本メンバーだけが見ます）">${esc(d.memo || '')}</textarea></li>
      </ol>
      ${say(T.thanks, 'iv-intro')}
      <div class="iv-copy">
        ${!p.family ? '<label><input type="checkbox" id="ivCopyFamily" checked> 「家族」の答えを、カルテの「家族のメモ」にも写す</label>' : ''}
        <label><input type="checkbox" id="ivCopyDream" checked> 「夢」の答えを、カルテの「夢・これから」に今日の日付で足す</label>
      </div>
      <div class="form-actions iv-actions">
        <button class="btn" id="ivDiscard">書きかけを消す</button>
        <a class="btn" href="#/staff/${esc(p.id)}">あとで続ける</a>
        <button class="btn btn-gold" id="ivSaveBtn">面談メモとして保存</button>
      </div>`;
  }
  function bindInterview(id) {
    const p = byId(id); const T = (window.INTERVIEW_TEMPLATES || {}).first;
    if (!p || !T) return;
    const d = ivDraft(id);
    const km = $('#ivKm');
    if (km) km.addEventListener('change', () => { ivKm = km.checked; document.querySelectorAll('.iv-km').forEach((el) => { el.hidden = !ivKm; }); });
    document.querySelectorAll('.iv-q[data-key]').forEach((li) => {
      const ta = li.querySelector('textarea'); const key = li.dataset.key;
      ta.addEventListener('input', () => {
        const cur = d.answers[key] || {};
        // 聞いた時刻＝最初に書きはじめた時刻（あとで書き直しても変えない）
        if (!cur.at && ta.value.trim()) { cur.at = hm(); li.querySelector('[data-at]').textContent = cur.at + ' に聞いた'; }
        cur.a = ta.value; d.answers[key] = cur; ivSave(id, d);
      });
    });
    $('#ivMemo').addEventListener('input', (e) => { d.memo = e.target.value; ivSave(id, d); });
    $('#ivWho').addEventListener('input', (e) => { d.interviewer = e.target.value; ivSave(id, d); });
    $('#ivLang').addEventListener('change', (e) => { d.lang = e.target.value; ivSave(id, d); });
    $('#ivDiscard').addEventListener('click', () => {
      if (!confirm('書きかけの面談を消しますか？（保存した面談メモは消えません）')) return;
      ivClear(id); location.hash = '#/staff/' + id;
    });
    $('#ivSaveBtn').addEventListener('click', async () => {
      const answered = T.questions.filter((q) => ((d.answers[q.key] || {}).a || '').trim());
      if (!answered.length && !(d.memo || '').trim()) { toast('まだ何も書かれていません'); return; }
      const end = hm(); const start = hm(new Date(d.startedAt));
      const who = (d.interviewer || '').trim() || (ME ? ME.displayName : '日本メンバー');
      const lines = [`■ ${T.title}（${start}〜${end}）聞いた人: ${who}・答えの言語: ${d.lang || '—'}`];
      answered.forEach((q) => { const a = d.answers[q.key]; lines.push('', `【${q.label}】${a.at ? '（' + a.at + '）' : ''}`, a.a.trim()); });
      if ((d.memo || '').trim()) lines.push('', '【そのほか気づいたこと】', d.memo.trim());
      const n = JSON.parse(JSON.stringify(p)); const today = ymdStr(todayYMD());
      n.notes = n.notes || [];
      n.notes.push({
        date: today, by: ME ? ME.displayName : '日本メンバー', text: lines.join('\n'),
        kind: T.title, tpl: d.tpl, interviewer: who, lang: d.lang || '', startedAt: d.startedAt, endedAt: new Date().toISOString(),
        answers: answered.map((q) => ({ key: q.key, q: q.ja, a: d.answers[q.key].a.trim(), at: d.answers[q.key].at || '' })),
      });
      const ans = (k) => ((d.answers[k] || {}).a || '').trim();
      const cf = $('#ivCopyFamily'); if (cf && cf.checked && ans('family') && !n.family) n.family = ans('family');
      const cd = $('#ivCopyDream'); if (cd && cd.checked && ans('dream')) { n.dreams = n.dreams || []; n.dreams.push({ date: today, text: ans('dream') }); }
      if (await persist(n)) { ivClear(id); profileTab = 'notes'; lastProfile = id; toast('面談メモを保存しました'); location.hash = '#/staff/' + id; }
    });
  }

  // ---------- 画面: 編集 ----------
  let draft = null;
  // 新しい人の ID は本体シートと同じ「STAFF-00N」形式で、空いている次の番号にする
  const nextStaffId = () => {
    const nums = staff.map((p) => (/^STAFF-(\d+)$/.exec(p.id) || [])[1]).filter(Boolean).map(Number);
    return 'STAFF-' + String(Math.max(5, ...nums) + 1).padStart(3, '0');
  };
  const blankStaff = () => ({
    id: CLOUD ? nextStaffId() : uid(), sample: false, nameEn: '', nickname: '', nameKm: '', photo: null, gender: '', birthday: '', birthplace: '', hometown: '',
    careerBefore: [], careerAfter: [], dreams: [],
    address: '', phone: '', telegram: '', joinDate: '', role: 'スタッフ', employment: '試用期間', status: '在籍',
    skills: [], languages: { km: 3, en: 0, ja: 0 }, education: [], qualifications: [], trainings: [],
    family: '', emergency: { name: '', relation: '', phone: '' }, likes: '', gifts: [], notes: [], events: [], salary: '', salaryHistory: []
  });

  const opts = (list, val, empty) => (empty ? `<option value="">${empty}</option>` : '') + list.map((o) => `<option ${o === val ? 'selected' : ''}>${esc(o)}</option>`).join('');
  const inp = (key, label, val, type = 'text', extra = '') => `<label class="field ${extra}"><span>${label}</span><input data-k="${key}" type="${type}" value="${esc(val || '')}"></label>`;

  // 生年月日を「年・月・日」の3つの選択肢で選ぶ（カレンダーを何十年も戻らなくていいように）
  // 年だけ・年月だけでも保存できる（家族の年齢だけ分かっている場合など）。誕生日の通知は年月日がそろったときだけ
  const pad2 = (n) => String(n).padStart(2, '0');
  function bdPick(attrs, val, minYear) {
    const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(val || '');
    const y = m ? +m[1] : '', mo = m && m[2] ? +m[2] : '', d = m && m[3] ? +m[3] : '';
    const now = new Date().getFullYear(); const years = []; for (let i = now; i >= minYear; i--) years.push(i);
    const sel = (part, list, cur, label, unit) => `<select ${attrs} data-part="${part}" aria-label="${label}"><option value="">${label}</option>${list.map((v) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${v}${unit}</option>`).join('')}</select>`;
    return `<span class="bd-pick">${sel('y', years, y, '年', '年')}${sel('m', Array.from({ length: 12 }, (_, i) => i + 1), mo, '月', '月')}${sel('d', Array.from({ length: 31 }, (_, i) => i + 1), d, '日', '日')}</span>`;
  }
  function bdValue(box) {
    const [y, m, d] = ['y', 'm', 'd'].map((p) => box.querySelector(`[data-part="${p}"]`).value);
    if (!y) return '';
    if (!m) return y;
    return d ? `${y}-${pad2(m)}-${pad2(d)}` : `${y}-${pad2(m)}`;
  }
  const RELATIONS = ['妻', '夫', '息子', '娘', '父', '母', '兄', '姉', '弟', '妹', '兄弟姉妹', '祖父母', 'その他'];
  // 場所（住所がないので Google マップの位置で持つ）: { lat, lng } か { url }
  function parseLoc(text) {
    const t = String(text || '').trim(); if (!t) return null;
    let m = /^(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)$/.exec(t) || /@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/.exec(t) || /[?&]q=(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/.exec(t) || /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/.exec(t);
    if (m) return { lat: +m[1], lng: +m[2] };
    return /^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|(www\.|maps\.)?google\.[a-z.]+\/maps|maps\.google\.[a-z.]+\/)/.test(t) ? { url: t } : { url: '' };
  }
  // 申告などから来た場所を、数値の座標か Google マップのリンクだけに絞る（javascript: などのリンクを入れない）
  function safeLoc(l) {
    if (!l) return null;
    if (l.lat != null && isFinite(+l.lat) && isFinite(+l.lng)) return { lat: +(+l.lat).toFixed(6), lng: +(+l.lng).toFixed(6), acc: isFinite(+l.acc) ? Math.round(+l.acc) : undefined };
    const r = parseLoc(l.url); return hasLoc(r) ? r : null;
  }
  const hasLoc = (l) => !!(l && (l.lat != null || l.url));
  const locUrl = (l) => (l && l.lat != null ? `https://www.google.com/maps?q=${l.lat},${l.lng}` : (l && l.url) || '');
  const locInput = (l) => (l && l.lat != null ? `${l.lat},${l.lng}` : (l && l.url) || '');
  function locMap(l) {
    if (!hasLoc(l)) return '<p class="empty">未登録</p>';
    const link = `<a href="${esc(locUrl(l))}" target="_blank" rel="noopener">Google マップで開く</a>`;
    if (l.lat == null) return `<p>${link}（リンクで登録。地図を出すには、開いた先の座標を貼り直してください）</p>`;
    return `<iframe class="map" loading="lazy" referrerpolicy="no-referrer" src="https://maps.google.com/maps?q=${l.lat},${l.lng}&z=15&output=embed" title="地図"></iframe><p class="lr-sub">${link}${l.acc ? ` ・ 誤差 約${l.acc}m` : ''}</p>`;
  }

  // 繰り返し行（学歴・資格・研修・プレゼント・メモ）の定義
  const REPEATS = {
    familyMembers: { cls: 're-family', head: ['続柄', '名前', '生年月日（年だけでも可）', 'メモ（学校・仕事・好きなもの）'], cols: [['relation', 'select', ['', ...RELATIONS]], ['name', 'text', '名前'], ['birthday', 'bd', ''], ['note', 'text', '例: 小学2年・サッカーが好き']], blank: { relation: '', name: '', birthday: '', note: '' } },
    education: { cls: 're-edu', head: ['期間', '学校名', '備考'], cols: [['period', 'text', '2016–2019'], ['school', 'text', '学校名'], ['note', 'text', '卒業・中退など']], blank: { period: '', school: '', note: '' } },
    qualifications: { cls: 're-qual', head: ['資格・免許・修了証', '取得年月', '備考'], cols: [['name', 'text', '例: 運転免許'], ['date', 'month', ''], ['note', 'text', '']], blank: { name: '', date: '', note: '' } },
    trainings: { cls: 're-train', head: ['日付', '内容', '教えた人', '結果'], cols: [['date', 'date', ''], ['title', 'text', '例: GLASS 施工'], ['by', 'text', ''], ['result', 'select', ['', '受講', '合格', '要再研修']]], blank: { date: '', title: '', by: '', result: '受講' } },
    careerBefore: { cls: 're-career', head: ['期間', '勤め先・仕事', 'していたこと'], cols: [['period', 'text', '2020–2024'], ['company', 'text', '例: ガソリンスタンド'], ['duty', 'text', '例: 給油・洗車']], blank: { period: '', company: '', duty: '' } },
    careerAfter: { cls: 're-career', head: ['いつから', '役割・担当', 'したこと・成果'], cols: [['date', 'month', ''], ['role', 'text', '例: WASH 担当'], ['duty', 'text', '例: 月80台を担当']], blank: { date: '', role: '', duty: '' } },
    dreams: { cls: 're-dream', head: ['聞いた日', '夢・これからどうしたいか'], cols: [['date', 'date', ''], ['text', 'text', '例: 3年後に班長になって家族に家を建てたい']], blank: { date: '', text: '' } },
    salaryHistory: { cls: 're-salary', head: ['いつから', '月給（$）', 'メモ（昇給・入社時など）'], cols: [['date', 'month', ''], ['amount', 'number', '500'], ['note', 'text', '例: 昇給']], blank: { date: '', amount: '', note: '' } },
    gifts: { cls: 're-gift', head: ['年', '贈ったもの'], cols: [['year', 'text', '2026'], ['item', 'text', '']], blank: { year: String(new Date().getFullYear()), item: '' } },
    events: { cls: 're-event', head: ['日付', '種類', 'できごと', 'くわしく', '金額（$）', '返済', '返した額（$）', '証拠のリンク（Drive など）'], cols: [['date', 'date', ''], ['kind', 'select', ['病気・ケガ', 'お金の貸し借り', 'お祝い・支援', '家族のこと', '仕事のこと', 'その他']], ['title', 'text', '例: 帯状疱疹で通院・点滴'], ['detail', 'text', '例: ロン君が付き添い。14日分の薬'], ['amount', 'number', '100'], ['repay', 'select', ['', '返済なし', '未返済', '一部返済', '返済済み']], ['repaid', 'number', '0'], ['link', 'text', 'https://drive.google.com/...']], blank: { date: '', kind: '病気・ケガ', title: '', detail: '', amount: '', repay: '', repaid: '', link: '' } },
    // 会社が渡した端末（iPhone など）。2026-12-07 Daisuke「名鑑にも入れて・重要な情報だから」。パスワード・パスコードは書かない
    devices: { cls: 're-device', head: ['端末の番号', '機種', 'シリアル番号', '電話番号', 'Apple アカウント（メール）', '「探す」', '渡した日', '返してもらった日', 'メモ'], cols: [['no', 'text', 'SM-02'], ['model', 'text', '例: iPhone 12・64GB'], ['serial', 'text', ''], ['phone', 'tel', ''], ['appleId', 'text', '例: xxxx@icloud.com'], ['findMy', 'select', ['', 'オン', 'オフ', '未確認']], ['handed', 'date', ''], ['returned', 'date', ''], ['note', 'text', '例: 保証切れ・ケース付き']], blank: { no: '', model: '', serial: '', phone: '', appleId: '', findMy: '未確認', handed: '', returned: '', note: '' } },
    notes: { cls: 're-note', head: ['日付', '書いた人', 'メモ'], cols: [['date', 'date', ''], ['by', 'text', ''], ['text', 'text', '']], blank: { date: '', by: '', text: '' } }
  };
  function repeatBlock(key) {
    const def = REPEATS[key]; const rows = draft[key] || [];
    return `<div class="row-head ${def.cls}">${def.head.map((h) => `<span>${h}</span>`).join('')}<span></span></div>
      ${rows.map((r, i) => `<div class="row-edit ${def.cls}">
        ${def.cols.map(([c, type, ph]) => type === 'select'
          ? `<select data-r="${key}" data-i="${i}" data-c="${c}">${ph.map((o) => `<option value="${esc(o)}" ${r[c] === o ? 'selected' : ''}>${esc(o || '—')}</option>`).join('')}</select>`
          : type === 'bd' ? bdPick(`data-r="${key}" data-i="${i}" data-c="${c}"`, r[c], 1930)
          : `<input data-r="${key}" data-i="${i}" data-c="${c}" type="${type}" placeholder="${esc(ph)}" value="${esc(r[c] || '')}">`).join('')}
        <button type="button" class="x" data-del="${key}" data-i="${i}" title="この行を消す">×</button></div>`).join('')}
      <button type="button" class="btn btn-sm" data-add="${key}">＋ 行を追加</button>`;
  }

  function viewEdit(id) {
    const isNew = id === 'new';
    if (!draft || draft._for !== id) {
      const src = isNew ? blankStaff() : byId(id);
      if (!src) return `<div class="card card-pad">スタッフが見つかりません。</div>`;
      draft = JSON.parse(JSON.stringify(src)); draft._for = id;
    }
    const p = draft;
    return `
      <div class="crumb"><a href="#/staff">スタッフ一覧</a> ／ ${isNew ? '新規登録' : esc(p.nameEn) + ' の編集'}</div>
      <div class="page-head"><h1 class="page-title">${isNew ? 'スタッフを登録' : '情報を編集'}</h1></div>
      <form id="editForm" autocomplete="off">
        <section class="card card-pad form-sec"><h2 class="card-title"><span class="mark"></span>顔写真と名前</h2>
          <div class="photo-edit">
            <span id="photoPrev">${avatar(p, 'av-big')}</span>
            <div>
              <label class="btn"><input type="file" id="photoIn" accept="image/*" hidden>写真を選ぶ</label>
              ${p.photo ? '<button type="button" class="btn btn-sm" id="photoDel" style="margin-left:6px">写真を外す</button>' : ''}
              <p class="page-sub">正方形に近い、顔がはっきり写った写真がおすすめです（自動で小さくして保存します）。</p>
            </div>
          </div>
          ${isNew && CLOUD ? `<div class="form-grid">${inp('id', 'スタッフID（本体シート「スタッフマスター」と同じ番号）', p.id)}</div>` : ''}
          <div class="form-grid">
            <label class="field"><span>クメール語での表記（本人に書いてもらう）</span><input data-k="nameKm" class="km" value="${esc(p.nameKm || '')}"></label>
            ${inp('nickname', '日本語での呼び名', p.nickname)}
            ${inp('nameEn', '英語での表記（パスポートどおり）＊', p.nameEn)}
          </div>
        </section>

        <section class="card card-pad form-sec"><h2 class="card-title"><span class="mark"></span>本人のこと</h2>
          <div class="form-grid">
            <div class="field"><span>生年月日</span>${bdPick('data-k="birthday"', p.birthday, 1950)}</div>
            <label class="field"><span>出身地（州）</span><select data-k="birthplace">${opts(PROVINCES, p.birthplace, '—')}</select></label>
            ${inp('hometown', '出身の町・村', p.hometown)}
            <label class="field"><span>性別</span><select data-k="gender">${opts(GENDERS, p.gender, '—')}</select></label>
            ${inp('family', '家族のメモ（例: 両親は村で農業・妹2人）', p.family, 'text', 'span2')}
            ${inp('likes', '好きなもの・趣味（誕生日プレゼントの参考）', p.likes, 'text', 'span3')}
          </div>
        </section>

        <section class="card card-pad form-sec"><h2 class="card-title"><span class="mark"></span>家族（奥さん・子ども・両親など）</h2>
          <p class="page-sub" style="margin:-6px 0 10px">誕生日が分かれば、ホームと誕生日カレンダーに出ます。年齢だけ分かるときは「年」だけ選んでください。</p>
          ${repeatBlock('familyMembers')}
        </section>

        <section class="card card-pad form-sec"><h2 class="card-title"><span class="mark"></span>仕事のこと</h2>
          <div class="form-grid">
            <label class="field"><span>役職</span><select data-k="role">${opts(ROLES, p.role)}</select></label>
            <label class="field"><span>雇用形態</span><select data-k="employment">${opts(EMPLOYMENTS, p.employment)}</select></label>
            <label class="field"><span>状態</span><select data-k="status">${opts(STATUSES, p.status)}</select></label>
            ${inp('joinDate', '入社日', p.joinDate, 'date')}
            ${inp('salary', '月給（$）', p.salary, 'number')}
          </div>
          <div class="field"><span>給与の記録（昇給したら行を足す）</span>${repeatBlock('salaryHistory')}</div>
          <div class="field"><span>できる作業</span><div class="checks">
            ${SKILLS.map((s) => `<label><input type="checkbox" data-skill="${esc(s)}" ${(p.skills || []).includes(s) ? 'checked' : ''}>${esc(s)}</label>`).join('')}
          </div></div>
          <div class="form-grid">
            ${LANGS.map(([k, label]) => `<label class="field"><span>${label}</span><select data-lang="${k}">${LANG_LV.map((l, i) => `<option value="${i}" ${+((p.languages || {})[k] || 0) === i ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`).join('')}
          </div>
        </section>

        <section class="card card-pad form-sec"><h2 class="card-title"><span class="mark"></span>連絡先</h2>
          <div class="form-grid">
            ${inp('phone', '電話', p.phone, 'tel')}
            ${inp('telegram', 'Telegram', p.telegram)}
            ${inp('address', '住まい（地区まで）', p.address)}
            <label class="field span3"><span>今の住まいの場所（Google マップのリンク、または「緯度,経度」）</span><input data-loc="homeLocation" value="${esc(locInput(p.homeLocation))}" placeholder="11.5847,104.8991 / https://maps.app.goo.gl/..."></label>
            <label class="field span3"><span>実家（村）の場所</span><input data-loc="villageLocation" value="${esc(locInput(p.villageLocation))}" placeholder="11.5847,104.8991 / https://maps.app.goo.gl/..."></label>
            ${inp('em.name', '緊急連絡先の名前', p.emergency && p.emergency.name)}
            ${inp('em.relation', '続柄', p.emergency && p.emergency.relation)}
            ${inp('em.phone', '緊急連絡先の電話', p.emergency && p.emergency.phone, 'tel')}
          </div>
        </section>

        <section class="card card-pad form-sec"><h2 class="card-title"><span class="mark"></span>会社の端末（iPhone など）</h2>
          <p class="page-sub" style="margin:-6px 0 10px">会社が渡した端末を1台1行で残します。返してもらったら「返してもらった日」を入れます（行は消さない）。<b>パスワード・画面ロックのパスコードはここに書かないでください。</b></p>${repeatBlock('devices')}</section>

        <section class="card card-pad form-sec"><h2 class="card-title"><span class="mark"></span>今後の夢・これからどうしていきたいか</h2>
          <p class="page-sub" style="margin:-6px 0 10px">面談のたびに聞いた日を添えて書き足すと、気持ちの移り変わりが残ります。</p>${repeatBlock('dreams')}</section>
        <section class="card card-pad form-sec"><h2 class="card-title"><span class="mark"></span>職務経歴：入社前</h2>${repeatBlock('careerBefore')}</section>
        <section class="card card-pad form-sec"><h2 class="card-title"><span class="mark"></span>職務経歴：入社してから</h2>${repeatBlock('careerAfter')}</section>
        <section class="card card-pad form-sec"><h2 class="card-title"><span class="mark"></span>学歴</h2>${repeatBlock('education')}</section>
        <section class="card card-pad form-sec"><h2 class="card-title"><span class="mark"></span>資格・免許・修了証</h2>${repeatBlock('qualifications')}</section>
        <section class="card card-pad form-sec"><h2 class="card-title"><span class="mark"></span>研修・教育の記録</h2>${repeatBlock('trainings')}</section>
        <section class="card card-pad form-sec"><h2 class="card-title"><span class="mark"></span>誕生日プレゼントの記録</h2>${repeatBlock('gifts')}</section>
        <section class="card card-pad form-sec"><h2 class="card-title"><span class="mark"></span>できごと・ケアの記録</h2>
          <p class="page-sub" style="margin:-6px 0 10px">病気・ケガ、お金の貸し借り（返済の状況も）、お祝いや支援など。証拠（請求書・送金の控え）は Drive の「【共有禁止】SamuraiMotors_スタッフ書類」に置いてリンクを貼ります。</p>${repeatBlock('events')}</section>
        <section class="card card-pad form-sec"><h2 class="card-title"><span class="mark"></span>面談・気づきのメモ</h2>${repeatBlock('notes')}</section>

        <div class="form-foot">
          ${isNew ? '' : '<button type="button" class="btn btn-danger" id="delBtn" style="margin-right:auto">このスタッフを削除</button>'}
          <a class="btn" href="${isNew ? '#/staff' : '#/staff/' + esc(p.id)}" id="cancelBtn">やめる</a>
          <button type="submit" class="btn btn-gold">保存する</button>
        </div>
      </form>`;
  }

  // 画像を縮小して dataURL にする（localStorage の容量対策）
  function shrinkImage(file, max = 480) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => {
        const img = new Image();
        img.onload = () => {
          const s = Math.min(img.width, img.height);
          const sx = (img.width - s) / 2, sy = (img.height - s) / 2; // 中央で正方形に切る
          const size = Math.min(max, s);
          const c = document.createElement('canvas'); c.width = size; c.height = size;
          c.getContext('2d').drawImage(img, sx, sy, s, s, 0, 0, size, size);
          resolve(c.toDataURL('image/jpeg', 0.82));
        };
        img.onerror = reject; img.src = fr.result;
      };
      fr.onerror = reject; fr.readAsDataURL(file);
    });
  }

  function bindEdit(id) {
    const form = $('#editForm'); if (!form) return;
    const rerender = () => { const y = window.scrollY; $('#view').innerHTML = viewEdit(id); bindEdit(id); window.scrollTo(0, y); };

    form.addEventListener('input', (e) => {
      const el = e.target;
      if (el.dataset.k) {
        const k = el.dataset.k;
        if (el.dataset.part) { draft[k] = bdValue(el.closest('.bd-pick')); return; }
        if (k.startsWith('em.')) { draft.emergency = draft.emergency || {}; draft.emergency[k.slice(3)] = el.value; }
        else draft[k] = el.value;
      } else if (el.dataset.r) {
        draft[el.dataset.r][+el.dataset.i][el.dataset.c] = el.dataset.part ? bdValue(el.closest('.bd-pick')) : el.value;
      } else if (el.dataset.loc) {
        draft[el.dataset.loc] = parseLoc(el.value);
      } else if (el.dataset.lang) {
        draft.languages = draft.languages || {}; draft.languages[el.dataset.lang] = +el.value;
      } else if (el.dataset.skill) {
        const s = el.dataset.skill; draft.skills = draft.skills || [];
        draft.skills = el.checked ? [...new Set([...draft.skills, s])] : draft.skills.filter((x) => x !== s);
      }
    });
    form.addEventListener('click', (e) => {
      const add = e.target.closest('[data-add]'); const del = e.target.closest('[data-del]');
      if (add) { const k = add.dataset.add; draft[k] = draft[k] || []; draft[k].push({ ...REPEATS[k].blank }); rerender(); }
      if (del) { draft[del.dataset.del].splice(+del.dataset.i, 1); rerender(); }
    });
    $('#photoIn').addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try { draft.photo = await shrinkImage(f); rerender(); } catch (err) { alert('写真を読み込めませんでした。'); }
    });
    const pd = $('#photoDel'); if (pd) pd.addEventListener('click', () => { draft.photo = null; rerender(); });
    const cb = $('#cancelBtn'); if (cb) cb.addEventListener('click', () => { draft = null; });
    const db = $('#delBtn');
    if (db) db.addEventListener('click', async () => {
      if (!confirm(`${draft.nameEn} さんのデータを削除します。休暇申請と勤怠の記録も一緒に消え、元に戻せません。よろしいですか？\n（辞めた人は「状態: 退職」にすると記録が残ります）`)) return;
      const delId = draft.id; const next = staff.filter((x) => x.id !== delId);
      try { await Store.deleteStaff(delId, next); staff = next; draft = null; toast('削除しました'); location.hash = '#/staff'; }
      catch (err) { alert('削除できませんでした: ' + err.message); }
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!String(draft.nameEn || '').trim()) { alert('名前（英字）を入れてください。'); return; }
      const clean = JSON.parse(JSON.stringify(draft)); delete clean._for;
      // 空の行は保存しない
      clean.education = (clean.education || []).filter((r) => r.school || r.period);
      clean.qualifications = (clean.qualifications || []).filter((r) => r.name);
      clean.trainings = (clean.trainings || []).filter((r) => r.title);
      clean.gifts = (clean.gifts || []).filter((r) => r.item);
      clean.salaryHistory = (clean.salaryHistory || []).filter((r) => r.amount);
      clean.careerBefore = (clean.careerBefore || []).filter((r) => r.company || r.duty);
      clean.careerAfter = (clean.careerAfter || []).filter((r) => r.role || r.duty);
      clean.dreams = (clean.dreams || []).filter((r) => r.text);
      clean.familyMembers = (clean.familyMembers || []).filter((r) => r.relation || r.name || r.birthday || r.note);
      ['homeLocation', 'villageLocation'].forEach((k) => { if (clean[k] && !hasLoc(clean[k])) clean[k] = null; });
      // 2月30日のような、ない日付は止める
      const badDate = [clean.birthday, ...clean.familyMembers.map((r) => r.birthday)].find((s) => {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); if (!m) return false;
        const d = new Date(+m[1], +m[2] - 1, +m[3]); return d.getMonth() !== +m[2] - 1;
      });
      if (badDate) { alert(`${badDate} という日付はありません。日を選び直してください。`); return; }
      clean.notes = (clean.notes || []).filter((r) => r.text);
      clean.devices = (clean.devices || []).filter((r) => r.no || r.model || r.serial || r.phone || r.appleId);
      clean.events = (clean.events || []).filter((r) => r.title || r.detail || r.amount);
      const isNew = id === 'new';
      if (isNew && CLOUD) {
        clean.id = String(clean.id || '').trim().toUpperCase();
        if (!/^STAFF-\d{3,}$/.test(clean.id)) { alert('スタッフIDは「STAFF-006」のような形で入れてください。'); return; }
        if (byId(clean.id)) { alert(`${clean.id} はすでに使われています。別の番号にしてください。`); return; }
      }
      if (await persist(clean, isNew)) { draft = null; toast('保存しました'); location.hash = '#/staff/' + clean.id; }
    });
  }

  // ---------- 画面: 誕生日カレンダー ----------
  function viewBirthdays() {
    const act = active(); const nowM = todayYMD().getMonth();
    return `
      <div class="page-head"><div><h1 class="page-title">誕生日カレンダー</h1><p class="page-sub">在籍・休職中のスタッフと、その家族（奥さん・子どもなど）。プレゼントの準備に使ってください。</p></div></div>
      <div class="months">${Array.from({ length: 12 }, (_, m) => {
        const list = birthdayEvents(act).filter((e) => parseYMD(e.bd).getMonth() === m)
          .sort((a, b) => parseYMD(a.bd).getDate() - parseYMD(b.bd).getDate());
        return `<section class="card month ${m === nowM ? 'now' : ''}"><h3>${m + 1}月<span>${list.length ? list.length + '人' : ''}</span></h3>
          ${list.map((e) => `<a class="bd-item ${e.who ? 'is-family' : ''}" href="#/staff/${esc(e.p.id)}"><span class="d">${parseYMD(e.bd).getDate()}日</span>${avatar(e.p, 'av-40')}<span>${esc(e.p.nickname || e.p.nameEn)}${e.who ? `<span class="fam-tag">${esc(e.who)}</span>` : ''}<br><span style="font-size:11.5px;color:var(--ink-3)">${age(e.bd) + (daysToBirthday(e.bd) === 0 ? 0 : 1)}歳に</span></span></a>`).join('') || '<p class="empty">—</p>'}
        </section>`; }).join('')}</div>`;
  }

  // ---------- 画面: データと設定 ----------
  function viewSettings() {
    const nSample = staff.filter((p) => p.sample).length;
    if (CLOUD) return `
      <div class="page-head"><div><h1 class="page-title">データと設定</h1></div></div>
      <div class="note-box" style="margin-bottom:16px"><b>本番につながっています</b>
        <ul><li>データは Supabase に保存され、日本メンバーのログインでだけ見られます。</li>
        <li>自動バックアップがないため、週に1回「書き出す」で Google ドライブへ保管してください。</li></ul></div>
      <section class="card card-pad"><h2 class="card-title"><span class="mark"></span>バックアップ</h2>
        <p class="page-sub">個人情報を含みます。共有リンクの付いたフォルダには置かないでください。</p>
        <button class="btn btn-dark" id="exportBtn">書き出す（JSON）</button>
      </section>`;
    return `
      <div class="page-head"><div><h1 class="page-title">データと設定</h1></div></div>
      <div class="note-box" style="margin-bottom:16px"><b>試作版について</b>
        <ul>
          <li>いま入っている人物はすべて<b>架空のサンプル</b>です（${nSample}人）。</li>
          <li>入力したデータは<b>このパソコンのこのブラウザの中だけ</b>に保存されます。ほかの人やほかのパソコンからは見えません。</li>
          <li>本番では、日本メンバーごとのログインと閲覧権限を付け、データは暗号化されたクラウドの台帳に置きます。</li>
        </ul></div>
      <div class="settings-grid">
        <section class="card card-pad"><h2 class="card-title"><span class="mark"></span>サンプルを消す</h2>
          <p class="page-sub">本物のスタッフを入れる前に、架空のサンプルを消せます。</p>
          <button class="btn btn-danger" id="clearSample" ${nSample ? '' : 'disabled'}>サンプル ${nSample}人を消す</button>
          <button class="btn" id="restoreSample" style="margin-left:6px">サンプルを入れ直す</button>
        </section>
        <section class="card card-pad"><h2 class="card-title"><span class="mark"></span>バックアップ</h2>
          <p class="page-sub">ファイルに書き出して保管・別のパソコンへ移せます（個人情報を含むので扱いに注意）。</p>
          <button class="btn btn-dark" id="exportBtn">書き出す（JSON）</button>
          <label class="btn" style="margin-left:6px"><input type="file" id="importIn" accept="application/json,.json" hidden>読み込む</label>
        </section>
      </div>`;
  }
  function bindSettings() {
    const cs = $('#clearSample');
    if (cs) cs.addEventListener('click', () => {
      if (!confirm('サンプルの人物をすべて消します。よろしいですか？')) return;
      staff = staff.filter((p) => !p.sample); if (saveAllDemo()) { toast('サンプルを消しました'); route(); }
    });
    const rs = $('#restoreSample');
    if (rs) rs.addEventListener('click', () => {
      const ids = new Set(staff.map((p) => p.id));
      (window.SAMPLE_STAFF || []).forEach((s) => { if (!ids.has(s.id)) staff.push(JSON.parse(JSON.stringify(s))); });
      if (saveAllDemo()) { toast('サンプルを入れ直しました'); route(); }
    });
    $('#exportBtn').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify({ app: 'samurai-staff', version: 1, exportedAt: new Date().toISOString(), staff, leaves }, null, 2)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
      const t = todayYMD(); a.download = `staff_${t.getFullYear()}${String(t.getMonth() + 1).padStart(2, '0')}${String(t.getDate()).padStart(2, '0')}.json`;
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    const imp = $('#importIn');
    if (imp) imp.addEventListener('change', (e) => {
      const f = e.target.files[0]; if (!f) return;
      const fr = new FileReader();
      fr.onload = () => {
        try {
          const data = JSON.parse(fr.result); const list = Array.isArray(data) ? data : data.staff;
          if (!Array.isArray(list) || !list.every(isValidPerson)) throw new Error('形式');
          if (!confirm(`${list.length}人分のデータで置き換えます。いまのデータは消えます。よろしいですか？`)) return;
          staff = list; if (saveAllDemo()) { toast('読み込みました'); route(); }
        } catch (err) { alert('このファイルは読み込めません。'); }
      };
      fr.readAsText(f);
    });
  }

  // ---------- 使った記録（ログインと、開いたとき）2026-11-18 ----------
  // 端末のだいたいの種類（機種名までは分からない）。ホーム画面アプリかブラウザかも添える
  function deviceLabel() {
    const ua = navigator.userAgent || '';
    const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android'
      : /Macintosh/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'その他';
    const app = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone ? 'ホーム画面アプリ' : 'ブラウザ';
    return `${os}・${app}`;
  }
  function logAccess(event) { Store.logAccess(event, deviceLabel()); }
  // 30分以上閉じていて（裏に回していて）戻ってきたときも「開いた」と記録する
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
    if (ME && hiddenAt && Date.now() - hiddenAt >= 30 * 60 * 1000) logAccess('open');
    hiddenAt = 0;
  });

  // ---------- 入口（ポータル）2026-11-21: 役割ごとに、見てよい画面とシートへのタイルを並べる ----------
  // リンクは Supabase の portal_links から読む（役割に合うものだけが届く）。画面のファイルには行き先を書かない
  let portalRows = null;
  let portalToday = null, portalTodayAt = 0; // 今日の数字: null＝まだ／'none'＝出さない（デモ・読めない）／読めたもの
  function viewPortalToday() {
    if (portalToday === 'none') return '';
    if (portalToday === null) return '<h2 class="sec-head">今日</h2><div class="skeleton-row"><i></i><i></i><i></i><i></i></div>';
    const t = portalToday;
    return `<h2 class="sec-head">今日<small>プノンペン ${esc(String(t.at || ''))} 時点</small></h2>
      <div class="today-grid">${t.cards.map((c) => `
        <div class="today-card"><div class="today-head"><span class="today-ico">${esc(c.icon || '')}</span><b>${esc(c.title || '')}</b></div>
          ${(c.lines || []).slice(0, 12).map((l) => `<div class="today-line">${esc(l)}</div>`).join('')}</div>`).join('')}
      </div>`;
  }
  // ---------- ゲーム「Shine Quest」2026-12-25 Daisuke「どのくらいの人がやってくれてるか、パッと分かると嬉しい」 ----------
  let gameData = null, gameAt = 0; // null＝まだ／'none'＝読めない／読めたもの
  const GAME_SRC = { fb: 'Facebook', team: '社内の連絡', tg: 'Telegram', tgqr: 'Telegram の画像の QR', fbqr: 'Facebook の画像の QR', flyer: 'チラシの QR', qr: '画像の QR', direct: 'リンクを直接', tiktok: 'TikTok', copy: 'リンクのコピー', ig: 'Instagram', myshop: 'ゲームのシェア（自分の店）' };
  function viewGame() {
    if (gameData === null) return '<h2 class="sec-head">ゲーム</h2><div class="skeleton-row"><i></i><i></i><i></i></div>';
    const link = '<a href="https://shinequest.pages.dev/?lang=ja&src=staff" target="_blank" rel="noopener noreferrer">ゲームを開く ↗</a>';
    if (gameData === 'none') return `<h2 class="sec-head">ゲーム<small>数字を読めませんでした</small>${link}</h2>`;
    const src = (gameData.src || []).filter((s) => s.k !== 'note'); // note からの分は出さない（2026-12-25 Daisuke）
    const g = gameData, n = (v) => Number(v || 0).toLocaleString('ja-JP'), t = g.n.today, w = g.n.week, all = g.n.all, top = Math.max(1, ...g.days.map((d) => Number(d.n) || 0));
    const card = (ico, title, lines) => `<div class="today-card"><div class="today-head"><span class="today-ico">${ico}</span><b>${title}</b></div>${lines}</div>`;
    const line = (s) => `<div class="today-line">${s}</div>`;
    return `<h2 class="sec-head">ゲーム<small>Shine Quest・${esc(String(g.at || ''))} 時点</small>${link}</h2>
      <div class="today-grid">
        ${card('🎮', '遊んだ人', `<div class="game-big">${n(t.people)}<small>人（今日）</small></div>${line(`今週 ${n(w.people)}人・累計 ${n(all.people)}人`)}${line(`今週はじめて ${n(w.fresh)}人／別の日にも来た人 ${n(g.back)}人`)}${line(`遊んだ回数 今日 ${n(t.plays)}回・今週 ${n(w.plays)}回`)}`)}
        ${card('📈', 'この7日の人数', `<div class="game-bars" role="img" aria-label="${esc(g.days.map((d) => `${d.d} ${d.n}人`).join('、'))}">${g.days.map((d) => `<div><b>${n(d.n)}</b><i style="height:${Math.round((Number(d.n) || 0) / top * 64)}px"></i><small>${esc(String(d.d))}</small></div>`).join('')}</div>`)}
        ${card('📣', '広がり（今週）', `${line(`シェアを押した人 ${n(w.shares)}人`)}${line(`ページのフォロー案内を押した人 ${n(w.follows)}人`)}${line(`予約を押した人 ${n(w.books)}人`)}${line(`最高点 ${g.best ? n(g.best) + '点' : 'まだなし'}`)}`)}
        ${card('🚪', 'どこから来たか（今週）', src.length ? src.map((s) => line(`${esc(GAME_SRC[s.k] || String(s.k))} ${n(s.n)}人`)).join('') : line('まだ記録がありません'))}
      </div><p class="loc-note">人数はスマホの台数で数えています（同じ人でも、別のスマホやブラウザなら別の人）。1週間は月曜から。最後まで遊ばなかった回は、2日たつと数から消えます。</p>`;
  }
  async function loadGame() {
    if (gameAt && Date.now() - gameAt < 180000) return; // 3分に1回まで
    gameAt = Date.now();
    const who = ME; let t;
    try { t = await Store.gameStats(); } catch (e) { t = null; }
    if (ME !== who || !ME) return;
    gameData = t || (gameData && gameData !== 'none' ? gameData : 'none'); // 読めなかった時は前の数字を残す
    if (curPage() === 'portal') route();
  }
  // ---------- ホームのいちばん上「対応が必要」2026-12-09 ----------
  // Daisuke「無入金は赤だな」。入金待ち・在庫（GAS の alerts）＋ 休暇の承認待ち・自己申告・新しい要望（名鑑の中の数）を、
  // 急ぐもの（赤）→ 気にしておくもの（黄）→ 大丈夫（緑）の順に並べる。大丈夫なものは小さくまとめて、赤を目立たせる
  function localAlerts() {
    if (!ME || ME.role !== 'admin') return [];
    const out = [];
    const lv = pendingCount();
    if (lv) out.push({ key: 'leaves', icon: '✉', title: '休暇の承認待ち', tone: 'warn', summary: `${lv}件`, href: '#/leaves', lines: [] });
    const sr = srLatestPending().length;
    if (sr) out.push({ key: 'reports', icon: '✎', title: '自己申告の確認待ち', tone: 'warn', summary: `${sr}件`, href: '#/reports', lines: [] });
    const fb = (window.FeedbackBox && FeedbackBox.newCount) ? FeedbackBox.newCount() : 0;
    if (fb) out.push({ key: 'feedback', icon: '✉︎', title: '新しい要望', tone: 'warn', summary: `${fb}件`, href: '#/feedback', lines: [] });
    return out;
  }
  const TONE_RANK = { alert: 0, warn: 1, ok: 2 };
  function allAlerts() {
    const remote = (portalToday && portalToday !== 'none' && Array.isArray(portalToday.alerts)) ? portalToday.alerts : [];
    return remote.concat(localAlerts()).slice().sort((a, b) => (TONE_RANK[a.tone] ?? 1) - (TONE_RANK[b.tone] ?? 1));
  }
  // ホームの在庫カード：少ない品目を写真つきで（2026-12-12 Daisuke「トップの少ない品目は文字だけ。写真を入れてほしい」）
  // 在庫の画面と同じ portal_inventory を使う。まだ読めていない時・読めない時は、今までどおり文字の行を出す
  function invLowHtml() {
    if (!invData || invData === 'error' || !Array.isArray(invData.items)) return '';
    const low = invData.items.filter((x) => x.low);
    if (!low.length) return '';
    return `<ul class="alert-lines alert-inv">${low.slice(0, 8).map((x) => `<li>
        <span class="ai-ph">${/^https:\/\//.test(String(x.photo || '')) ? `<img src="${esc(x.photo)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '📦'}</span>
        <span class="ai-name">${esc(x.name)}</span>
        <span class="ai-num">${x.count === null ? '未計数' : `${esc(String(x.count))}${esc(x.unit)}`}<small>／ライン ${esc(String(x.line))}</small></span>
      </li>`).join('')}</ul>`;
  }
  function viewAlerts() {
    if (portalToday === null) return '<h2 class="sec-head">対応が必要</h2><div class="skeleton-row"><i></i><i></i></div>';
    const list = allAlerts();
    const hot = list.filter((a) => a.tone !== 'ok'), calm = list.filter((a) => a.tone === 'ok');
    const card = (a) => {
      const tag = a.href ? 'a' : 'div';
      return `<${tag} class="alert-card tone-${esc(a.tone || 'warn')}"${a.href ? ` href="${esc(safeUrl(a.href))}"` : ''}>
        <div class="alert-top"><span class="alert-ico">${esc(a.icon || '')}</span><span class="alert-title">${esc(a.title || '')}</span>${a.href ? '<span class="alert-go">›</span>' : ''}</div>
        <div class="alert-sum">${esc(a.summary || '')}</div>
        ${a.key === 'inventory' && invLowHtml() ? invLowHtml() : ((a.lines || []).length ? `<ul class="alert-lines">${a.lines.slice(0, 8).map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : '')}
      </${tag}>`;
    };
    return `<h2 class="sec-head">対応が必要${hot.length ? `<span class="sec-count">${hot.length}</span>` : ''}</h2>
      ${hot.length ? `<div class="alert-grid">${hot.map(card).join('')}</div>` : '<div class="all-clear">✓ いま急いで対応が必要なものはありません</div>'}
      ${calm.length ? `<div class="calm-row">${calm.map((a) => `<span class="calm-chip">${esc(a.icon || '')} ${esc(a.title)}：${esc(a.summary || '')}</span>`).join('')}</div>` : ''}`;
  }
  // メニューのバッジ（ホームの赤い数・在庫の少ない数）
  function updateAlertBadges() {
    const hot = allAlerts().filter((a) => a.tone === 'alert').length;
    const inv = (portalToday && portalToday !== 'none' && Array.isArray(portalToday.alerts)) ? portalToday.alerts.find((a) => a.key === 'inventory') : null;
    const invLow = inv && inv.tone === 'alert';
    const set = (id, n, show) => { const el = document.getElementById(id); if (!el) return; if (n != null) el.textContent = n; el.hidden = !show; };
    set('alertBadge', hot, hot > 0); set('tbAlert', null, hot > 0);
    set('invBadge', '!', !!invLow); set('tbInv', null, !!invLow);
    set('tbLeave', null, ME && ME.role === 'admin' && pendingCount() > 0);
  }
  async function loadPortalToday() {
    if (portalTodayAt && Date.now() - portalTodayAt < 180000) return; // 3分に1回まで
    portalTodayAt = Date.now();
    const who = ME; let t;
    try { t = await Store.portalToday(); } catch (e) { t = null; }
    if (ME !== who || !ME) return;
    portalToday = t || (portalToday && portalToday !== 'none' ? portalToday : 'none'); // 読めなかった時は前の表示を残す
    updateAlertBadges();
    if (curPage() === 'portal') route();
  }
  // ---------- 入口の「みんなの場所」2026-12-07: 最後に打刻した場所を地図に出す（全部・経営だけ） ----------
  // Daisuke「日本の人ならみんなの位置を見たい」「近いチームが磨きの応援に行ける」。リアルタイムの動きは Apple の「探す」で見る
  let portalLoc = null, portalLocAt = 0, teamMap = null; // null＝まだ／'none'＝出さない／読めたもの
  const LEAFLET = { js: 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js', jsSri: 'sha384-cxOPjt7s7Iz04uaHJceBmS+qpjv2JkIHNVcuOrM+YHwZOmJGBXI00mdUXEq65HTH',
    css: 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css', cssSri: 'sha384-sHL9NAb7lN7rfvG5lfHpm643Xkcjzp4jFvuavGOndn6pjVqS6ny56CAt3nsEVT4H' };
  let leafletP = null;
  function loadLeaflet() {
    if (window.L) return Promise.resolve(window.L);
    if (leafletP) return leafletP;
    leafletP = new Promise((ok, ng) => {
      // 見た目（CSS）と本体（JS）の両方が届いてから描く。CSS より先に描くと、名前の札が印から離れる
      let n = 0; const done = () => { if (++n === 2) ok(window.L); };
      const fail = () => { leafletP = null; ng(new Error('地図を読めませんでした')); };
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = LEAFLET.css; l.integrity = LEAFLET.cssSri; l.crossOrigin = 'anonymous';
      l.onload = done; l.onerror = fail; document.head.appendChild(l);
      const s = document.createElement('script'); s.src = LEAFLET.js; s.integrity = LEAFLET.jsSri; s.crossOrigin = 'anonymous';
      s.onload = done; s.onerror = fail; document.head.appendChild(s);
    });
    return leafletP;
  }
  const locAgo = (p) => {
    const pp = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Phnom_Penh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    if (p.date === pp) return '今日';
    const days = Math.round((Date.parse(pp) - Date.parse(p.date)) / 86400000);
    return days === 1 ? 'きのう' : `${days}日前`;
  };
  function viewPortalLoc() {
    if (!CLOUD || !ME || (ME.role !== 'admin' && ME.role !== 'exec') || portalLoc === 'none') return '';
    if (portalLoc === null) return '<h2 class="portal-sec">📍 みんなの場所</h2><p class="portal-today-wait">読み込み中…</p>';
    const ps = portalLoc.people || [];
    return `<h2 class="portal-sec">📍 みんなの場所（最後に打刻した場所・${esc(String(portalLoc.at || ''))} 時点）</h2>
      ${ps.length ? `<div id="loc-map" class="loc-map" role="img" aria-label="スタッフの最後の打刻場所の地図"></div>
      <div class="loc-list">${ps.map((p, i) => `
        <a class="loc-row" href="https://www.google.com/maps?q=${encodeURIComponent(p.lat + ',' + p.lng)}" target="_blank" rel="noopener noreferrer" data-loc="${i}">
          <span class="loc-dot ${p.working ? 'is-work' : ''}"></span>
          <b>${esc(p.name)}</b>
          <span>${p.working ? '仕事中（出勤）' : (p.kind === 'out' ? '退勤' : '出勤')}・${esc(locAgo(p))} ${esc(p.time || '')}</span>
          <span class="portal-out">↗</span>
        </a>`).join('')}</div>` : `<p class="empty">直近${esc(String(portalLoc.days || 14))}日に位置つきの打刻がありません。</p>`}
      <p class="loc-note">出勤・退勤ボタンを押した場所です。今どこにいるか（動いている場所）は、iPhone の「探す」→「人を探す」で見てください。</p>`;
  }
  async function drawLocMap() {
    const el = document.getElementById('loc-map');
    if (!el || !portalLoc || portalLoc === 'none' || !(portalLoc.people || []).length) return;
    let L; try { L = await loadLeaflet(); } catch (e) { el.textContent = '地図を読めませんでした（下の一覧から Google マップで開けます）'; return; }
    if (!document.body.contains(el)) return;
    if (teamMap) { try { teamMap.remove(); } catch (e) { /* 前の地図は捨てる */ } }
    teamMap = L.map(el, { scrollWheelZoom: false });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(teamMap);
    const pts = [], marks = [];
    portalLoc.people.forEach((p) => {
      const m = L.circleMarker([p.lat, p.lng], { radius: 9, weight: 2, color: '#fff', fillColor: p.working ? '#c8102e' : '#6b7280', fillOpacity: 0.95 }).addTo(teamMap);
      m.bindTooltip(p.name, { permanent: true, direction: 'top', offset: [0, -8] });
      pts.push([p.lat, p.lng]); marks.push(m);
    });
    if (pts.length === 1) teamMap.setView(pts[0], 15); else teamMap.fitBounds(pts, { padding: [30, 30], maxZoom: 16 });
    document.querySelectorAll('[data-loc]').forEach((a) => a.addEventListener('mouseenter', () => { const m = marks[+a.dataset.loc]; if (m) m.openTooltip(); }));
  }
  async function loadPortalLoc() {
    if (!CLOUD || !ME || (ME.role !== 'admin' && ME.role !== 'exec')) return;
    if (portalLocAt && Date.now() - portalLocAt < 120000) { drawLocMap(); return; } // 2分に1回まで読み直す
    portalLocAt = Date.now();
    const who = ME; let t;
    try { t = await Store.portalLocations(); } catch (e) { t = null; }
    if (ME !== who || !ME) return;
    portalLoc = t || (portalLoc && portalLoc !== 'none' ? portalLoc : 'none');
    if (curPage() === 'portal') route();
  }
  const ROLE_LABEL = { admin: '全部', exec: '経営', member: 'メンバー' };
  const safeUrl = (u) => (/^https:\/\//.test(u) || /^#\//.test(u)) ? u : '#/portal';
  // ---------- ホーム（旧「入口」）2026-12-09 作り直し ----------
  // 上から「あいさつ → 対応が必要（赤） → 今日の数字 → みんなの場所 → よく使うリンク」。
  // 毎日開いて、まず「今やること」が目に入る順にした（数字の一覧より先に、赤いもの）
  function greet() {
    const h = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Tokyo', hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
    return h < 4 ? 'おつかれさまです' : h < 11 ? 'おはようございます' : h < 18 ? 'こんにちは' : 'おつかれさまです';
  }
  function todayLabel() {
    return new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', month: 'long', day: 'numeric', weekday: 'short' }).format(new Date());
  }
  function viewPortal() {
    const name = ME ? String(ME.displayName || '').replace(/（.*?）$/, '') : '';
    let head = `<section class="hero">
        <div><p class="hero-date">${esc(todayLabel())}・Samurai Motors</p>
          <h1 class="hero-title">${esc(greet())}、${esc(name)}さん</h1></div>
        <span class="role-chip">${esc(ROLE_LABEL[ME && ME.role] || '')}</span>
      </section>`;
    head += viewAlerts();
    head += viewPortalToday();
    head += viewGame();
    // 2026-12-09 Daisuke「数字とか経営者が必要なやつを最初に、その下にスタッフがどこにいるかの地図。スクロールして下に行けばいい」→ 地図はタイルの下
    const tail = viewPortalLoc();
    if (portalRows === null) return head + '<h2 class="sec-head">リンク</h2><div class="skeleton-row"><i></i><i></i><i></i></div>' + tail;
    if (portalRows === 'error') return head + '<p class="empty">リンクを読めませんでした。通信を確かめて、もう一度開いてください。</p>' + tail;
    if (!portalRows.length) return head + tail;
    const sections = [];
    portalRows.forEach((r) => { let s = sections.find((x) => x.name === r.section); if (!s) sections.push(s = { name: r.section, rows: [] }); s.rows.push(r); });
    return head + sections.map((s) => `
      <h2 class="sec-head">${esc(s.name)}</h2>
      <div class="portal-grid">${s.rows.map((r) => { const u = safeUrl(String(r.url || '')); const out = u.startsWith('https://'); const num = tileNum(r); return `
        <a class="portal-tile${num ? ' has-num' : ''}" href="${esc(u)}"${out ? ' target="_blank" rel="noopener noreferrer"' : ''}${num && r.note ? ` title="${esc(r.note)}"` : ''}>
          <span class="portal-ico">${esc(r.icon || '•')}</span>
          <span class="portal-txt"><b>${esc(r.title)}</b>${num ? `<strong class="portal-num">${esc(num.v)}</strong>${num.s ? `<small>${esc(num.s)}</small>` : ''}` : (r.note ? `<small>${esc(r.note)}</small>` : '')}</span>
          ${out ? '<span class="portal-out">↗</span>' : ''}
        </a>`; }).join('')}
      </div>`).join('') + tail;
  }
  // ---------- タイルの数字 2026-12-09 ----------
  // Daisuke「数字で置けるものは数字を置いてもらった方が分かりやすい。パッと詳細を見たかったら飛ぶ」
  // どのタイルにどの数字を出すかは portal_links の metric（合言葉）で決める。数字は v7-operations の窓口 portal_tiles が、
  // 役割を確かめて見せてよい分だけ返す。読めない・まだ無い時は、今までどおり ひとこと（note）を出す
  let portalTiles = null, portalTilesAt = 0; // null＝まだ／'none'＝出さない／読めたもの
  function tileNum(r) {
    const k = String(r.metric || '');
    if (!k) return null;
    if (k === 'leaves') { // 休暇の承認待ちは、名鑑がもう読んでいる（全部の人だけ）
      if (!ME || ME.role !== 'admin') return null;
      const n = pendingCount();
      return { v: n ? `承認待ち ${n}件` : '承認待ち なし', s: '' };
    }
    const t = portalTiles && portalTiles !== 'none' && portalTiles.tiles ? portalTiles.tiles[k] : null;
    return t && t.v ? { v: String(t.v).slice(0, 40), s: String(t.s || '').slice(0, 60) } : null;
  }
  async function loadPortalTiles() {
    if (portalTiles === 'none' || (portalTilesAt && Date.now() - portalTilesAt < 180000)) return; // 3分に1回まで
    portalTilesAt = Date.now();
    const who = ME; let t;
    try { t = await Store.portalTiles(); } catch (e) { t = null; }
    if (ME !== who || !ME) return;
    portalTiles = t || (portalTiles && portalTiles !== 'none' ? portalTiles : 'none'); // 読めなかった時は前の表示を残す
    if (portalTiles !== 'none' && curPage() === 'portal') route();
  }
  async function bindPortal() {
    if (portalRows !== null) return;
    const who = ME; let rows;
    try { rows = await Store.listPortalLinks(); }
    catch (e) { rows = 'error'; }
    if (ME !== who || !ME) return; // 読んでいる間にログアウト・入り直しがあったら捨てる
    portalRows = rows;
    if (curPage() === 'portal') route();
  }

  // ---------- 在庫（洗車用品）2026-12-09 Daisuke「在庫のボタンほしいな」 ----------
  // 読むだけ。数を入れるのは現場の棚卸し（現場アプリ）。少ないもの（ライン以下）を上に赤で出す
  let invData = null, invAt = 0, invFilter = 'all'; // null＝まだ／'error'＝読めない／読めたもの
  function viewInventory() {
    const head = `<div class="page-head"><div><h1 class="page-title">在庫</h1>
      <p class="page-sub">洗車用品の数です。数は金曜の棚卸し（現場アプリ）で入ります。少ないライン以下は赤になります。</p></div></div>`;
    if (invData === null) return head + '<div class="skeleton-list"><i></i><i></i><i></i><i></i></div>';
    if (invData === 'error') return head + '<div class="card card-pad empty">在庫を読めませんでした。通信を確かめて、もう一度開いてください。</div>';
    const items = invData.items || [];
    const low = items.filter((x) => x.low).length;
    const unknown = items.filter((x) => x.count === null).length;
    const shown = invFilter === 'low' ? items.filter((x) => x.low) : items;
    const lc = invData.lastCounted ? fmtDate(invData.lastCounted) : '—';
    const bar = (x) => {
      if (x.count === null) return '<div class="inv-bar is-none"><i style="width:0"></i></div>';
      const full = Math.max(x.line * 2, x.count, 1);
      return `<div class="inv-bar ${x.low ? 'is-low' : ''}"><i style="width:${Math.round(Math.min(1, x.count / full) * 100)}%"></i><b style="left:${Math.round(x.line / full * 100)}%" title="少ないライン"></b></div>`;
    };
    return head + `
      <div class="inv-summary">
        <div class="inv-stat ${low ? 'tone-alert' : 'tone-ok'}"><span>少ない品目</span><b>${low}</b></div>
        <div class="inv-stat"><span>品目</span><b>${items.length}</b></div>
        <div class="inv-stat ${invData.countedThisWeek ? '' : 'tone-warn'}"><span>最後の棚卸し</span><b class="inv-date">${esc(lc)}</b><small>${invData.countedThisWeek ? '今週は数えました' : '今週はまだです'}</small></div>
      </div>
      <div class="seg" role="tablist">
        <button class="seg-btn ${invFilter === 'all' ? 'on' : ''}" data-invf="all">すべて（${items.length}）</button>
        <button class="seg-btn ${invFilter === 'low' ? 'on' : ''}" data-invf="low">少ないものだけ（${low}）</button>
      </div>
      ${shown.length ? `<div class="card inv-list">${shown.map((x) => `
        <div class="inv-row ${x.low ? 'is-low' : ''}">
          <div class="inv-ph">${/^https:\/\//.test(String(x.photo || '')) ? `<img src="${esc(x.photo)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-zoom="${esc(x.photo)}" data-cap="${esc(x.name)}">` : '<span>📦</span>'}</div>
          <div class="inv-name"><b>${esc(x.name)}</b><small>少ないライン ${esc(String(x.line))}${esc(x.unit)}${x.counted ? `・${esc(fmtDate(x.counted))} に数えた` : ''}</small></div>
          ${bar(x)}
          <div class="inv-count">${x.count === null ? '<span class="inv-na">未計数</span>' : `<b>${esc(String(x.count))}</b><small>${esc(x.unit)}</small>`}${x.low ? '<span class="badge badge-alert">補充</span>' : ''}</div>
        </div>`).join('')}</div>` : '<div class="card card-pad empty">少ない品目はありません。</div>'}
      ${unknown ? `<p class="inv-note">「未計数」は、まだ棚卸しで数えていない品目です。</p>` : ''}
      <p class="inv-note">${esc(String(invData.at || ''))} 時点（数分ごとに読み直します）</p>`;
  }
  function bindInventory() {
    document.querySelectorAll('[data-invf]').forEach((b) => b.addEventListener('click', () => { invFilter = b.dataset.invf; route(); }));
    // 写真を押すと大きく見る（2026-12-12 Daisuke「写真があるとすぐ分かって助かる」）
    document.querySelectorAll('.inv-ph img[data-zoom]').forEach((im) => {
      im.addEventListener('error', () => { im.replaceWith(Object.assign(document.createElement('span'), { textContent: '📦' })); });
      im.addEventListener('click', () => {
        const box = document.createElement('div'); box.className = 'inv-zoom'; box.setAttribute('role', 'dialog');
        box.innerHTML = `<figure><img src="${esc(im.dataset.zoom)}" alt="" referrerpolicy="no-referrer"><figcaption>${esc(im.dataset.cap || '')}</figcaption></figure>`;
        const close = () => { box.remove(); document.removeEventListener('keydown', onKey); };
        const onKey = (e) => { if (e.key === 'Escape') close(); };
        box.addEventListener('click', close); document.addEventListener('keydown', onKey);
        document.body.appendChild(box);
      });
    });
    loadInventory();
  }
  async function loadInventory() {
    if (invAt && Date.now() - invAt < 120000 && invData !== 'error') return; // 2分に1回まで
    invAt = Date.now();
    const who = ME; let d;
    try { d = await Store.portalInventory(); } catch (e) { d = 'error'; }
    if (ME !== who || !ME) return;
    invData = d || 'error';
    if (curPage() === 'inventory' || curPage() === 'portal') route();
  }

  // ---------- 訪問・提携先の一覧 2026-12-17 Daisuke「最新の見やすいリストを生成できるように」 ----------
  // 元は SAMURAI SCOUT の記録（店マスター・営業ログ・ヒアリングメモ・Bot連携）。開くたびに最新を読む。
  // 「社外用の PDF」は見本（2026-12-16 の訪問・提携先一覧）と同じ形。メモ・反応・日にちは入れず、年月だけにする
  let ptData = null, ptAt = 0, ptState = 'all', ptType = '', ptSort = 'state', ptQ = '', ptAdv = '';
  const PT_STATE = { partner: ['提携中', 'Partner'], onboarding: ['提携準備中', 'Onboarding'], visited: ['訪問済み', 'Visited'] };
  const PT_TYPE = [['中古車販売', 'Used cars', 'car'], ['整備・修理', 'Repair', 'fix'], ['パーツ', 'Parts', 'part'], ['タイヤ', 'Tires', 'tire'],
    ['板金・塗装', 'Body & paint', 'body'], ['飲食店', 'Restaurant', 'food'], ['レジデンス', 'Residence', 'home']];
  const PT_REACT = { A: 'デモ決定', B: '興味あり', C: '保留', D: '断り' };
  const PT_RANK = { partner: 0, onboarding: 1, visited: 2 };
  const ptTypeInfo = (t) => PT_TYPE.find((x) => x[0] === t) || [t, t === 'その他' ? 'Other' : '', 'etc'];
  function ptTypeTag(types, en) {
    const list = types.length ? types : ['その他'];
    const e = list.map((t) => ptTypeInfo(t)[1]).filter(Boolean);
    return `<span class="pt-type pt-${ptTypeInfo(list[0])[2]}">${esc(list.join('・'))}${en && e.length ? ` / ${esc(e.join(', '))}` : ''}</span>`;
  }
  const ptStateTag = (s, en) => `<span class="pt-state is-${s}">${PT_STATE[s][0]}${en ? ` / ${PT_STATE[s][1]}` : ''}</span>`;
  function ptSorted(rows, how) {
    const type = (s) => { const i = PT_TYPE.findIndex((x) => x[0] === s.types[0]); return i < 0 ? 99 : i; };
    const name = (a, b) => a.name.localeCompare(b.name);
    const recent = (a, b) => (b.lastVisit || '').localeCompare(a.lastVisit || '') || name(a, b);
    const by = {
      state: (a, b) => PT_RANK[a.state] - PT_RANK[b.state] || type(a) - type(b) || recent(a, b),
      recent,
      oldest: (a, b) => (a.lastVisit || '9999').localeCompare(b.lastVisit || '9999') || name(a, b),
      name
    };
    return rows.slice().sort(by[how] || by.state);
  }
  const ptDemos = (s) => s.demos || [];
  // 施工の中身。無料デモは1台ずつ、有料は件数のまとめ（元は現場アプリの作業記録）
  function ptJobsHtml(s) {
    const demos = ptDemos(s).map((d) => `<li><span class="pt-demo">無料デモ</span> ${esc(fmtDate(d.date))}${d.car ? `・${esc(d.car)}` : ''}<br>${esc((d.what || []).join('／') || '内容の記録なし')}</li>`).join('');
    const p = s.paid;
    const paid = p ? `<li><span class="pt-paid">有料</span> ${Number(p.count)}台（最後 ${esc(fmtDate(p.last))}）<br>${p.what.map((w) => `${esc(w.name)} ${Number(w.n)}台`).join('／')}</li>` : '';
    return demos || paid ? `<ul class="pt-jobs">${demos}${paid}</ul>` : '';
  }
  // 提携店との Telegram グループの様子（会話を読んでまとめたもの。確かめた日も必ず出す）
  function ptGroupHtml(g) {
    if (!g) return '';
    const line = (k, v) => v ? `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>` : '';
    return `<div class="pt-group"><b>💬 グループの様子</b><dl>${line('今', g.now)}${line('次にやること', g.next)}${line('入金', g.pay)}</dl>
      <small>${g.last ? `最後の会話 ${esc(fmtDate(g.last))}・` : ''}${g.checked ? `${esc(fmtDate(g.checked))} に確かめた内容` : ''}</small></div>`;
  }
  function ptFiltered() {
    const q = ptQ.trim().toLowerCase();
    return ptSorted(ptData.shops.filter((s) => (ptState === 'all' || (ptState === 'follow' ? s.follow : ptState === 'demo' ? ptDemos(s).length > 0 : s.state === ptState)) &&
      (!ptAdv || s.advice === ptAdv) && (!ptType || s.types.includes(ptType)) && (!q || (s.name + ' ' + s.memo + ' ' + (s.group ? `${s.group.now} ${s.group.next} ${s.group.pay}` : '') + ' ' + pnFor(s).map((n) => n.body).join(' ')).toLowerCase().includes(q))), ptSort);
  }
  function ptRowsHtml() {
    const rows = ptFiltered();
    if (!rows.length) return '<div class="card card-pad empty">あてはまる会社はありません。</div>';
    return `<p class="pt-count">${rows.length}社</p><div class="card pt-list">${rows.map((s, i) => `
      <div class="pt-row is-${s.state}" data-shop="${esc(s.id)}">
        <span class="pt-no">${i + 1}</span>
        <div class="pt-main"><b>${esc(s.name)}</b><span class="pt-tags">${ptTypeTag(s.types)}${s.reaction && s.state !== 'partner' ? `<span class="pt-react">反応：${esc(PT_REACT[s.reaction] || s.reaction)}</span>` : ''}</span>
          ${s.advice && ptData.advice && ptData.advice[s.advice] ? `<p class="pt-adv">💡 ${esc(ptData.advice[s.advice])}</p>` : ''}
          ${ptGroupHtml(s.group)}
          ${ptJobsHtml(s)}
          ${s.next ? `<p class="pt-next">➡️ ${esc(s.next)}${s.due ? `（${esc(fmtDate(s.due))}）` : ''}</p>` : ''}
          ${s.memo ? `<p class="pt-memo" data-memo title="押すと全部読めます">${esc(s.memo)}</p>` : ''}</div>
        <div class="pt-side">${ptStateTag(s.state)}
          <span class="pt-date">${s.lastVisit ? `${esc(fmtDate(s.lastVisit))}<small class="${s.follow ? 'is-long' : ''}">${s.days > 0 ? `${s.days}日前` : '今日'}</small>` : '訪問の記録なし'}</span>
          ${s.lat !== null && s.lng !== null ? `<button type="button" class="pt-link" data-onmap="${esc(s.id)}">上の地図で見る</button><a href="https://www.google.com/maps?q=${Number(s.lat)},${Number(s.lng)}" target="_blank" rel="noopener noreferrer">Google マップ ↗</a>` : ''}</div>
        <div class="pn" data-pn="${esc(s.id)}"><div class="pn-list">${pnListHtml(s)}</div><div class="pn-form">${pnFormHtml(s)}</div></div>
      </div>`).join('')}</div>`;
  }
  // 見込み客の全体の様子と、次の一手ごとの数。押すとその会社だけに絞る
  const PT_ADV = { setup: '提携の準備が途中', boss: '決める人の返事待ち', overflow: '自社に作業する人がいる', demo: '無料デモのあと', wait: '「連絡する」と言われたまま', nonote: '話の記録がない', other: '話の続きがある' };
  function ptAdviceHtml() {
    if (!ptData.advice) return '';
    const leads = ptData.shops.filter((s) => s.advice);
    if (!leads.length) return '';
    const n = (f) => leads.filter(f).length;
    const rows = Object.keys(PT_ADV).map((k) => [k, n((s) => s.advice === k)]).filter((x) => x[1] && ptData.advice[x[0]]);
    return `<section class="card pt-advice"><h2>見込み客の次の一手</h2>
      <p class="pt-fact">まだ提携していない会社を、次にやるとよいことで分けました。押すと、その会社だけが出ます。</p>
      <p class="pt-fact">見込み ${leads.length}社のうち、訪問が1回だけ <b>${n((s) => s.visits <= 1)}社</b>・話の記録がない <b>${n((s) => !s.memo)}社</b>・${Number(ptData.followDays) || 30}日以上あいている <b>${n((s) => s.follow)}社</b></p>
      ${rows.map(([k, c]) => `<button class="pt-advrow ${ptAdv === k ? 'on' : ''}" data-adv="${k}" aria-pressed="${ptAdv === k}"><b>${c}社</b><span><strong>${PT_ADV[k]}</strong><small>💡 ${esc(ptData.advice[k])}</small></span></button>`).join('')}</section>`;
  }
  // 使い方は、はじめは開いておく。閉じたら、次からは閉じたまま
  function ptGuideOpen() { try { return localStorage.getItem('pt_guide_v1') !== 'closed'; } catch (e) { return true; } }
  function viewPartners() {
    const top = (act) => `<div class="page-head"><div><h1 class="page-title">訪問・提携先</h1>
      <p class="page-sub">営業で訪問した会社と、提携した会社の一覧です。スタッフが営業アプリ（SAMURAI SCOUT）に記録すると、自動でここに出ます。</p></div>${act || ''}</div>`;
    if (ptData === null) return top() + '<div class="skeleton-list"><i></i><i></i><i></i><i></i></div>';
    if (ptData === 'error') return top() + '<div class="card card-pad empty">一覧を読めませんでした。通信を確かめて、もう一度開いてください。</div>';
    const n = (f) => ptData.shops.filter(f).length;
    const chip = (k, label, c) => `<button class="pt-chip is-${k} ${ptState === k ? 'on' : ''}" data-pts="${k}" aria-pressed="${ptState === k}"><span>${label}</span><b>${c}</b></button>`;
    const held = ptData.shops.filter((s) => s.extHold);
    return top('<div class="ph-actions"><button class="btn btn-gold" id="ptPrint">社外用の PDF・印刷</button></div>') + `
      <details class="card pt-guide" id="ptGuide" ${ptGuideOpen() ? 'open' : ''}><summary>はじめての方へ（この画面の見かた）</summary>
        <h3>会社の状態</h3>
        <dl>
          <div><dt>${ptStateTag('partner')}</dt><dd>提携が始まっている会社。お店との連絡用の Telegram グループがつながっていて、いつでも依頼を受けられます。</dd></div>
          <div><dt>${ptStateTag('onboarding')}</dt><dd>提携の話は進んでいる会社。連絡用のグループの登録がまだなので、終わると「提携中」に変わります。</dd></div>
          <div><dt>${ptStateTag('visited')}</dt><dd>訪問してサービスを紹介した会社。提携はまだ決まっていません。</dd></div>
          <div><dt><span class="pt-state is-follow">もう一度訪問</span></dt><dd>提携中と「断り」をのぞいて、最後の訪問から${Number(ptData.followDays) || 30}日以上たった会社。毎週月曜の朝、この中から最大8社を Telegram の管理グループにお知らせします。</dd></div>
        </dl>
        <h3>お客さんの反応（訪問したスタッフが選びます）</h3>
        <p>A デモ決定＝試しに1台作業する約束ができた ／ B 興味あり ／ C 保留＝返事待ち ／ D 断り</p>
        <h3>施工の記録</h3>
        <p><span class="pt-demo">無料デモ</span> お試しで無料で作業した車。日にち・車・やったこと（洗車・ガラスなど）が出ます。<br><span class="pt-paid">有料</span> お金をいただいた作業。台数と中身のまとめです。<br>現場アプリでお店を選んで記録した作業が、自動で出ます。お店を選んでいない作業は出ません。</p>
        <h3>グループの様子</h3>
        <p>提携中の会社との Telegram グループの会話を読んで、今の状況・次にやること・入金をまとめたものです。「○日に確かめた内容」より後の会話は、まだ入っていません。</p>
        <h3>みんなのメモと地図</h3>
        <ul><li>会社ごとの「メモを書く」で、話したことを残せます。種類は「メモ」「決まったこと」「やること」の3つ</li><li>書いたメモは、この画面を開いているほかの人にも、10秒ほどで自動で出ます。見えるのは管理者と経営だけです</li><li>地図のピンの番号は、一覧の番号と同じです。「3番の会社」と言えば、みんなが同じ会社を見られます</li></ul>
        <h3>できること</h3>
        <ul><li>上の数字を押すと、その状態の会社だけが出ます</li><li>「見込み客の次の一手」を押すと、同じ手を打つとよい会社だけが出ます</li><li>灰色の小さい文は訪問のメモ。押すと全部読めます</li><li>「社外用の PDF・印刷」には、メモ・反応・グループの様子・施工の記録・地図は入りません</li></ul>
      </details>
      <div class="pt-chips">${chip('all', 'すべて', ptData.shops.length)}${chip('partner', '提携中', n((s) => s.state === 'partner'))}${chip('onboarding', '提携準備中', n((s) => s.state === 'onboarding'))}${chip('visited', '訪問済み', n((s) => s.state === 'visited'))}${chip('follow', 'もう一度訪問', n((s) => s.follow))}${chip('demo', '無料デモ済み', n((s) => ptDemos(s).length > 0))}</div>
      ${ptAdviceHtml()}
      <div class="pt-tools">
        <input id="ptQ" type="search" placeholder="会社名・メモでさがす" aria-label="会社名・メモでさがす" value="${esc(ptQ)}">
        <select id="ptType" aria-label="業種"><option value="">業種：すべて</option>${PT_TYPE.filter((t) => ptData.shops.some((s) => s.types.includes(t[0]))).map((t) => `<option ${ptType === t[0] ? 'selected' : ''}>${esc(t[0])}</option>`).join('')}</select>
        <select id="ptSort" aria-label="並べ替え">${[['state', '状態の順'], ['recent', '最近訪問した順'], ['oldest', '長く訪問していない順'], ['name', '名前の順']].map(([k, l]) => `<option value="${k}" ${ptSort === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      </div>
      <div id="ptMapBox"></div>
      <div id="pnAll">${pnAllHtml()}</div>
      <div id="ptRows">${ptRowsHtml()}</div>
      <p class="inv-note">${esc(String(ptData.at || ''))}（プノンペン）時点。「もう一度訪問」は、提携中・断りをのぞいて、最後の訪問から${Number(ptData.followDays) || 30}日以上たった会社です。</p>
      ${held.length ? `<p class="inv-note">社外用の PDF には、${esc(held.map((s) => s.name).join('・'))} を入れません（名前を出す前に、先方の承認が要るため）。</p>` : ''}`;
  }
  // 社外用の紙（A4 横）。画面には出さず、印刷のときだけ出す
  function ptPrintHtml() {
    const rows = ptSorted(ptData.shops.filter((s) => !s.extHold), 'state');
    const n = (k) => rows.filter((s) => s.state === k).length;
    const [y, m, d] = String(ptData.date).split('-').map(Number);
    const en = `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`;
    const ym = (v) => v ? `${Number(v.slice(0, 4))}年${Number(v.slice(5, 7))}月` : '—';
    return `<h1>SAMURAI MOTORS　プノンペンで訪問・提携した会社一覧</h1>
      <p class="pp-sub">Companies SAMURAI MOTORS has visited and partnered with in Phnom Penh（${y}年${m}月${d}日時点 / as of ${en}）</p>
      <div class="pp-top"><table class="pp-sum"><thead><tr><th>状態 / Status</th><th>社数 / Companies</th></tr></thead><tbody>
        ${Object.keys(PT_STATE).map((k) => `<tr><td>${ptStateTag(k, true)}</td><td><b>${n(k)}</b></td></tr>`).join('')}<tr class="pp-total"><td>合計 / Total</td><td><b>${rows.length}</b></td></tr></tbody></table>
        <div class="pp-legend"><p class="pp-lh">業種の色 / Type colors</p><p class="pp-tags">${PT_TYPE.filter((t) => rows.some((s) => s.types[0] === t[0])).map((t) => ptTypeTag([t[0]], true)).join('')}</p>
          <p class="pp-note">提携中：連絡用のグループがつながり、依頼を受けられる相手。<br>提携準備中：提携の話は進んでいて、グループの登録がまだの相手。<br>訪問済み：訪問してサービスを紹介した相手（提携はまだ）。社名は各社の表記どおりです。<br>Partner = our shared contact group is set up and we can take requests. Onboarding = partnership in progress, group not set up yet. Visited = we have introduced our services; not a partner yet.</p></div></div>
      <table class="pp-tbl"><thead><tr><th>No</th><th>会社名 / Company</th><th>業種 / Type</th><th>状態 / Status</th><th>最終訪問 / Last visit</th></tr></thead><tbody>
        ${rows.map((s, i) => `<tr class="is-${s.state}"><td>${i + 1}</td><td>${esc(s.name)}</td><td>${ptTypeTag(s.types, true)}</td><td>${ptStateTag(s.state, true)}</td><td>${ym(s.lastVisit)}</td></tr>`).join('')}</tbody></table>`;
  }
  function ptPrint() {
    const old = $('#ptPaper'); if (old) old.remove();
    const paper = document.createElement('div'); paper.id = 'ptPaper'; paper.innerHTML = ptPrintHtml();
    const page = document.createElement('style'); page.textContent = '@page{size:A4 landscape;margin:12mm 12mm 14mm;}';
    paper.appendChild(page); document.body.appendChild(paper); document.body.classList.add('pt-printing');
    const title = document.title; document.title = `SAMURAI MOTORS 訪問・提携先一覧（社外用）${ptData.date}`; // PDF の名前になる
    // iPhone は印刷の画面を開いた直後に afterprint が来るので、紙は消さずに残す（次に作る時・画面を移った時に消す）
    window.addEventListener('afterprint', () => { document.title = title; }, { once: true });
    window.print();
  }
  function ptPaperClear() { document.body.classList.remove('pt-printing'); const p = $('#ptPaper'); if (p) p.remove(); }
  function bindPartners() {
    const redraw = () => { $('#ptRows').innerHTML = ptRowsHtml(); ptMapDraw(); };
    document.querySelectorAll('[data-pts]').forEach((b) => b.addEventListener('click', () => { ptState = b.dataset.pts; ptAdv = ''; if (ptState === 'follow') ptSort = 'oldest'; route(); }));
    document.querySelectorAll('[data-adv]').forEach((b) => b.addEventListener('click', () => { ptAdv = ptAdv === b.dataset.adv ? '' : b.dataset.adv; if (ptAdv) { ptState = 'all'; ptSort = 'oldest'; } const y = window.scrollY; route(); window.scrollTo(0, y); }));
    const on = (sel, ev, fn) => { const el = $(sel); if (el) el.addEventListener(ev, fn); };
    on('#ptQ', 'input', (e) => { ptQ = e.target.value; redraw(); });
    on('#ptType', 'change', (e) => { ptType = e.target.value; redraw(); });
    on('#ptSort', 'change', (e) => { ptSort = e.target.value; redraw(); });
    on('#ptPrint', 'click', ptPrint);
    on('#ptGuide', 'toggle', (e) => { try { localStorage.setItem('pt_guide_v1', e.target.open ? 'open' : 'closed'); } catch (x) { /* 覚えられなくても使える */ } });
    on('#ptRows', 'click', (e) => { const m = e.target.closest('[data-memo]'); if (m) m.classList.toggle('open'); });
    bindPartnerNotes();
    ptMapMount();
    loadPartners();
  }
  async function loadPartners() {
    if (ptAt && Date.now() - ptAt < 120000 && ptData !== 'error') return; // 2分に1回まで
    ptAt = Date.now();
    const who = ME; let d;
    try { d = await Store.portalPartners(); } catch (e) { d = null; }
    if (ME !== who || !ME) return;
    if (!d && ptData && ptData !== 'error') return; // 読み直しに失敗した時は、前の一覧を残す
    ptData = d || 'error';
    const a = document.activeElement;
    if (curPage() !== 'partners' || (a && (a === $('#ptQ') || a.closest('.pn-form')))) return; // 文字を打っている間は描き直さない
    route();
  }

  // ---------- 訪問・提携先の「みんなのメモ」 2026-12-17 Daisuke「画面を見ながら話すので、この会社はこうだ、とメモを取れるように」 ----------
  // 置き場所は Supabase の partner_notes（管理者・経営だけ）。開いている間は10秒ごとに、変わった分だけ読む
  const PN_KIND = { note: ['📝', 'メモ'], decided: ['✅', '決まったこと'], todo: ['📌', 'やること'] };
  let pnRows = new Map(), pnState = '', pnSince = '', pnBusy = false, pnAgain = false, pnTimer = 0, pnAllOpen = false;
  const pnDraft = {}; // 会社ごとの書きかけ { open, kind, text }。描き直しても消さない
  const pnLive = () => [...pnRows.values()].filter((n) => !n.hidden);
  // 二重登録をまとめた時に残る番号が変わることがある → その番号の会社が一覧に無い時だけ、名前で結ぶ
  function pnFor(s) {
    if (!pnRows.size) return [];
    const ids = new Set(ptData.shops.map((x) => x.id));
    return pnLive().filter((n) => n.shop_id === s.id || (!ids.has(n.shop_id) && n.shop_name === s.name)).sort((a, b) => a.created_at.localeCompare(b.created_at));
  }
  const pnShop = (n) => ptData.shops.find((s) => s.id === n.shop_id) || ptData.shops.find((s) => s.name === n.shop_name);
  const pnYmd = (iso) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' });
  function pnItemHtml(n, shop) {
    const k = PN_KIND[n.kind] || PN_KIND.note;
    return `<li class="pn-item is-${n.kind} ${n.done ? 'is-done' : ''}">
      ${shop ? `<button type="button" class="pt-link pn-go" data-pngo="${esc(shop.id)}">${esc(shop.name)}</button>` : ''}
      <span class="pn-kind">${k[0]} ${k[1]}</span><p>${esc(n.body)}</p>
      <small>${esc(n.display_name)}・${esc(fmtTZ(n.created_at, 'Asia/Tokyo'))}${n.done ? `・済み（${esc(n.done_by)}）` : ''}
        ${n.kind === 'todo' ? `<button type="button" class="pt-link" data-pndone="${n.id}">${n.done ? 'まだに戻す' : '済みにする'}</button>` : ''}
        ${n.mine || (ME && ME.role === 'admin') ? `<button type="button" class="pt-link" data-pnhide="${n.id}">取り消す</button>` : ''}</small></li>`;
  }
  function pnListHtml(s) { const list = pnFor(s); return list.length ? `<ul class="pn-items">${list.map((n) => pnItemHtml(n)).join('')}</ul>` : ''; }
  function pnFormHtml(s) {
    const d = pnDraft[s.id] || {};
    if (!d.open) return '<button type="button" class="pn-open" data-pnopen>＋ メモを書く</button>';
    const kind = d.kind || 'note';
    return `<div class="pn-kinds" role="group" aria-label="メモの種類">${Object.keys(PN_KIND).map((k) => `<button type="button" data-pnkind="${k}" class="${k === kind ? 'on' : ''}" aria-pressed="${k === kind}">${PN_KIND[k][0]} ${PN_KIND[k][1]}</button>`).join('')}</div>
      <textarea rows="2" maxlength="1000" aria-label="${esc(s.name)}のメモ" placeholder="例：社長は午前中なら会える">${esc(d.text || '')}</textarea>
      <div class="pn-act"><button type="button" class="btn btn-gold" data-pnsend>残す</button><button type="button" class="pt-link" data-pnclose>閉じる</button></div>`;
  }
  // 全部の会社のメモをまとめて見る所。終わっていない「やること」を先に、あとは新しい順
  function pnAllHtml() {
    if (pnState === 'error') return '<div class="card pn-all"><p class="pt-fact">みんなのメモを読めませんでした。通信を確かめてください。自動でもう一度読みます。</p></div>';
    const all = pnLive().filter(pnShop), today = pnYmd(new Date().toISOString());
    const open = all.filter((n) => n.kind === 'todo' && !n.done), td = all.filter((n) => pnYmd(n.created_at) === today);
    const rest = all.filter((n) => !open.includes(n)).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 50);
    return `<details class="card pn-all" ${pnAllOpen ? 'open' : ''}><summary>みんなのメモ（今日 ${td.length}件・終わっていないやること ${open.length}件）</summary>
      ${all.length ? `${td.length ? '<button type="button" class="btn" data-pncopy>今日のメモをコピー</button>' : ''}<ul class="pn-items">${open.concat(rest).map((n) => pnItemHtml(n, pnShop(n))).join('')}</ul>`
        : '<p class="pt-fact">まだメモはありません。会社の「メモを書く」から書くと、ここにまとまります。</p>'}</details>`;
  }
  function pnCopyText() {
    const today = pnYmd(new Date().toISOString()), by = new Map();
    pnLive().filter((n) => pnShop(n) && pnYmd(n.created_at) === today).sort((a, b) => a.created_at.localeCompare(b.created_at))
      .forEach((n) => { const name = pnShop(n).name; by.set(name, (by.get(name) || []).concat(`${(PN_KIND[n.kind] || PN_KIND.note).join(' ')}：${n.body}${n.done ? '（済み）' : ''}`)); });
    return `訪問・提携先のメモ（${today}）\n` + [...by].map(([name, l]) => `\n■ ${name}\n${l.join('\n')}`).join('\n');
  }
  // 書きかけの欄には触らず、メモの表示だけ入れ替える
  function pnPaint() {
    if (curPage() !== 'partners' || !ptData || ptData === 'error') return;
    document.querySelectorAll('[data-pn]').forEach((el) => { const s = ptData.shops.find((x) => x.id === el.dataset.pn); if (s) el.querySelector('.pn-list').innerHTML = pnListHtml(s); });
    const all = $('#pnAll'); if (all) all.innerHTML = pnAllHtml();
  }
  async function loadPartnerNotes() {
    if (pnBusy) { pnAgain = true; return; } // 読んでいる途中に頼まれたら、終わってからもう一度読む
    pnBusy = true;
    const who = ME; let list = null;
    try { list = await Store.listPartnerNotes(pnSince); } catch (e) { /* 下で扱う */ }
    pnBusy = false;
    if (pnAgain) { pnAgain = false; if (ME) setTimeout(loadPartnerNotes, 0); }
    if (ME !== who || !ME) return;
    const before = pnState; let changed = false;
    if (!list) { if (!pnRows.size) pnState = 'error'; } else {
      pnState = 'ok';
      list.forEach((n) => { const o = pnRows.get(n.id); if (!o || o.updated_at !== n.updated_at) { pnRows.set(n.id, n); changed = true; } });
      const max = Math.max(0, ...[...pnRows.values()].map((n) => Date.parse(n.updated_at)));
      pnSince = max ? new Date(max - 30000).toISOString() : ''; // 同じ時に書かれた分を落とさないよう、少し重ねて読む
    }
    if (changed || before !== pnState) pnPaint();
  }
  function pnGo(id, write) { // その会社の行へ。しぼり込みで隠れていたら外す
    const find = () => [...document.querySelectorAll('[data-shop]')].find((e) => e.dataset.shop === id);
    if (write) pnDraft[id] = { ...(pnDraft[id] || {}), open: true };
    if (!find()) { ptState = 'all'; ptAdv = ''; ptType = ''; ptQ = ''; route(); }
    const row = find(); if (!row) return;
    if (write) row.querySelector('.pn-form').innerHTML = pnFormHtml(ptData.shops.find((s) => s.id === id));
    row.scrollIntoView({ block: 'center' });
    row.classList.add('is-hit'); setTimeout(() => row.classList.remove('is-hit'), 2000);
    if (write) row.querySelector('textarea').focus({ preventScroll: true });
  }
  async function pnSend(box, shop) {
    const d = pnDraft[shop.id], btn = box.querySelector('[data-pnsend]');
    if (!d || !String(d.text || '').trim() || btn.disabled) { box.querySelector('textarea').focus(); return; }
    const sent = d.text, who = ME;
    btn.disabled = true;
    try { await Store.addPartnerNote({ shopId: shop.id, shopName: shop.name, kind: d.kind || 'note', body: sent }); } catch (e) { btn.disabled = false; toast('残せませんでした。文はそのままです。もう一度押してください'); return; }
    if (ME !== who || !ME) return;
    // 送っている間に続きを打っていたら、その続きは残す。欄は作り直さない（日本語の変換中でも途切れないように）
    const now = pnDraft[shop.id] || {}, text = String(now.text || '');
    const rest = text === sent ? '' : text.startsWith(sent) ? text.slice(sent.length).replace(/^\s+/, '') : text;
    pnDraft[shop.id] = { ...now, text: rest };
    btn.disabled = false;
    const t = [...document.querySelectorAll('[data-pn]')].filter((e) => e.dataset.pn === shop.id).map((e) => e.querySelector('textarea'))[0];
    if (t && t.value !== rest) t.value = rest;
    const b2 = t && t.closest('.pn-form').querySelector('[data-pnsend]'); if (b2) b2.disabled = false;
    toast('残しました'); loadPartnerNotes();
  }
  function bindPartnerNotes() {
    const page = [$('#ptRows'), $('#pnAll')].filter(Boolean);
    page.forEach((el) => el.addEventListener('click', async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const box = b.closest('[data-pn]'), shop = box && ptData.shops.find((s) => s.id === box.dataset.pn), d = b.dataset;
      const form = (patch) => { pnDraft[shop.id] = { ...(pnDraft[shop.id] || {}), ...patch }; box.querySelector('.pn-form').innerHTML = pnFormHtml(shop); const t = box.querySelector('textarea'); if (t) t.focus({ preventScroll: true }); };
      if ('pnopen' in d) return form({ open: true });
      if ('pnclose' in d) return form({ open: false });
      if (d.pnkind) return form({ kind: d.pnkind });
      if ('pnsend' in d) return pnSend(box, shop);
      if (d.pngo) return pnGo(d.pngo);
      if (d.onmap) return ptMapShow(d.onmap);
      if ('pncopy' in d) { try { await navigator.clipboard.writeText(pnCopyText()); toast('コピーしました'); } catch (x) { toast('コピーできませんでした'); } return; }
      const id = Number(d.pndone || d.pnhide); if (!id) return;
      if (d.pnhide && !confirm('このメモを取り消しますか？（みんなの画面から消えます）')) return;
      b.disabled = true;
      try { await Store.updatePartnerNote(id, d.pnhide ? { hidden: true } : { done: !pnRows.get(id).done }); } catch (x) { b.disabled = false; toast('変えられませんでした。もう一度押してください'); return; }
      loadPartnerNotes();
    }));
    const rows = $('#ptRows');
    if (rows) {
      rows.addEventListener('input', (e) => { const box = e.target.closest('[data-pn]'); if (box) pnDraft[box.dataset.pn] = { ...(pnDraft[box.dataset.pn] || { open: true }), text: e.target.value }; });
      rows.addEventListener('keydown', (e) => { const box = e.target.closest('[data-pn]'); if (box && e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) { e.preventDefault(); pnSend(box, ptData.shops.find((s) => s.id === box.dataset.pn)); } });
    }
    const all = $('#pnAll'); if (all) all.addEventListener('toggle', (e) => { pnAllOpen = e.target.open; }, true);
    if (!pnTimer) pnTimer = setInterval(() => { if (ME && curPage() === 'partners' && !document.hidden) loadPartnerNotes(); }, 10000);
    loadPartnerNotes();
  }

  // ---------- 訪問・提携先の地図 2026-12-17 Daisuke「地図一覧の図も載せてほしい」 ----------
  // 部品は SAMURAI SCOUT と同じ（Leaflet＋OpenStreetMap）。この画面を開いた時だけ読む。ピンの番号＝一覧の番号
  let ptMapEl = null, ptMap = null, ptPins = null, ptMapKey = '', ptLeaflet = null;
  function ptLoadLeaflet() {
    if (window.L) return Promise.resolve();
    if (!ptLeaflet) ptLeaflet = new Promise((ok, ng) => {
      const add = (tag, attrs) => { const e = document.createElement(tag); Object.assign(e, attrs, { crossOrigin: '' }); document.head.appendChild(e); return e; };
      add('link', { rel: 'stylesheet', href: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css', integrity: 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=' });
      const s = add('script', { src: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js', integrity: 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=' });
      s.onload = ok; s.onerror = () => { ptLeaflet = null; s.remove(); ng(new Error('leaflet')); };
    });
    return ptLeaflet;
  }
  async function ptMapMount() {
    const box = $('#ptMapBox'); if (!box) return;
    if (!ptMapEl) {
      ptMapEl = document.createElement('section'); ptMapEl.className = 'card pt-map';
      ptMapEl.innerHTML = '<h2>会社の地図</h2><p class="pt-fact" id="ptMapNote">地図を読み込み中…</p><div id="ptMapCanvas"></div>';
    }
    box.appendChild(ptMapEl); // 画面を描き直しても、同じ地図を使い回す（見ていた場所が戻らないように）
    const who = ME;
    try { await ptLoadLeaflet(); } catch (e) { const t = $('#ptMapNote'); if (t) t.textContent = '地図を読み込めませんでした。通信を確かめて、この画面を開き直してください。'; return; }
    if (ME !== who || !ptMapEl || !ptMapEl.isConnected) return;
    if (!ptMap) {
      ptMap = L.map(ptMapEl.querySelector('#ptMapCanvas'), { minZoom: 6, maxZoom: 19, scrollWheelZoom: false }).setView([11.556374, 104.928207], 12);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors', maxZoom: 19 }).addTo(ptMap);
      ptPins = L.layerGroup().addTo(ptMap);
    }
    ptMap.invalidateSize(); ptMapDraw();
  }
  function ptMapDraw() {
    if (!ptMap || !ptData || ptData === 'error') return;
    const rows = ptFiltered(), on = rows.map((s, i) => ({ s, no: i + 1 })).filter((x) => x.s.lat !== null && x.s.lng !== null);
    const key = on.map((x) => x.no + x.s.id + x.s.state).join('|');
    if (key === ptMapKey) return;
    ptMapKey = key; ptPins.clearLayers();
    on.forEach(({ s, no }) => {
      const m = L.marker([s.lat, s.lng], { title: s.name, zIndexOffset: s.state === 'partner' ? 2000 : s.state === 'onboarding' ? 1000 : 0,
        icon: L.divIcon({ className: '', iconSize: [28, 28], iconAnchor: [14, 14], html: `<span class="pt-pin is-${s.state}">${no}</span>` }) });
      m.ptId = s.id;
      m.bindPopup(() => {
        const d = document.createElement('div'); d.className = 'pt-pop';
        d.innerHTML = `<b>${no}. ${esc(s.name)}</b><p>${ptStateTag(s.state)} ${s.lastVisit ? `最後の訪問 ${esc(fmtDate(s.lastVisit))}` : ''}</p><p>みんなのメモ ${pnFor(s).length}件</p><div><button type="button" class="btn">一覧で見る</button><button type="button" class="btn btn-gold">メモを書く</button></div>`;
        d.querySelectorAll('button').forEach((b, i) => b.addEventListener('click', () => pnGo(s.id, i === 1)));
        return d;
      });
      ptPins.addLayer(m);
    });
    $('#ptMapNote').textContent = `${on.length}社。ピンの番号は下の一覧と同じです。${rows.length > on.length ? `位置の記録がない${rows.length - on.length}社は出ません。` : ''}`;
    if (on.length) ptMap.fitBounds(on.map((x) => [x.s.lat, x.s.lng]), { padding: [24, 24], maxZoom: 15 });
  }
  function ptMapShow(id) {
    if (!ptMap) { toast('地図を読み込めていません'); return; }
    ptPins.eachLayer((m) => { if (m.ptId === id) { ptMapEl.scrollIntoView({ block: 'start' }); ptMap.setView(m.getLatLng(), 16, { animate: false }); m.openPopup(); } });
  }
  // ログイン・ログアウトの時に、前の人の分を残さない
  function ptExtraClear() {
    pnRows = new Map(); pnState = ''; pnSince = ''; pnAllOpen = false; Object.keys(pnDraft).forEach((k) => delete pnDraft[k]);
    clearInterval(pnTimer); pnTimer = 0;
    if (ptMap) ptMap.remove();
    if (ptMapEl) ptMapEl.remove();
    ptMap = null; ptMapEl = null; ptPins = null; ptMapKey = '';
  }

  let accessRows = null; // 管理者の「使った記録」画面で読んだもの
  const fmtTZ = (iso, tz) => new Intl.DateTimeFormat('ja-JP', { timeZone: tz, month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  function viewAccess() {
    if (!CLOUD) return `<div class="page-head"><div><h1 class="page-title">使った記録</h1></div></div><p class="empty">デモでは記録しません。</p>`;
    if (accessRows === null) return `<div class="page-head"><div><h1 class="page-title">使った記録</h1></div></div><p class="empty">読み込み中…</p>`;
    if (accessRows === 'error') return `<div class="page-head"><div><h1 class="page-title">使った記録</h1></div></div><p class="empty">記録を読めませんでした。通信を確かめて、もう一度このページを開いてください（表の用意がまだの可能性もあります）。</p>`;
    const names = new Map(staff.map((p) => [p.id, p.nickname || p.nameEn || p.id]));
    const who = (r) => esc(names.get(r.staff_id) || r.login_id || '（不明）');
    const ev = (e) => e === 'login' ? '<span class="badge badge-ok">ログイン</span>' : '<span class="badge">開いた</span>';
    return `
      <div class="page-head"><div><h1 class="page-title">使った記録</h1>
        <p class="page-sub">ログインしたときと、名鑑を開いたとき（30分以上閉じていて開き直したときも）の記録です。新しい順に最大300件。記録は画面から直すことも消すこともできません。</p></div></div>
      ${accessRows.length ? `<div class="card table-wrap"><table class="tbl"><thead><tr><th>日本時間</th><th>プノンペン</th><th>だれ</th><th>何を</th><th>端末</th></tr></thead><tbody>
        ${accessRows.map((r) => `<tr><td class="num">${esc(fmtTZ(r.created_at, 'Asia/Tokyo'))}</td><td class="num">${esc(fmtTZ(r.created_at, 'Asia/Phnom_Penh'))}</td><td>${who(r)}</td><td>${ev(r.event)}</td><td>${esc(r.device)}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="empty">まだ記録はありません。</p>'}`;
  }
  async function bindAccess() {
    if (!CLOUD || accessRows !== null) return;
    try { accessRows = await Store.listAccessLog(300); }
    catch (e) { accessRows = 'error'; }
    if ((location.hash.replace(/^#\/?/, '') || 'home') === 'access') route();
  }

  // ---------- ルーター ----------
  // 経営・メンバーはホームと在庫だけ（名鑑の画面には入れない。データも RLS で読めない）
  // 訪問・提携先と発信は、全部と経営だけ（窓口・表も同じ守り）
  const OPEN_PAGES = ['portal', 'inventory'];
  const canOpen = (page) => OPEN_PAGES.includes(page) || ((page === 'partners' || page === 'sns') && ME.role === 'exec');
  function curHash() {
    const h = location.hash.replace(/^#\/?/, '') || 'portal';
    return (ME && ME.role !== 'admin' && !canOpen(h.split('/')[0])) ? 'portal' : h;
  }
  const curPage = () => curHash().split('/')[0];
  const PAGE_TITLE = { portal: 'ホーム', home: '名鑑のまとめ', staff: 'スタッフ', edit: 'カルテの編集', interview: '面談', leaves: '休暇申請', reports: '自己申告',
    devices: '会社の端末', birthdays: '誕生日', access: '使った記録', feedback: '要望ボックス', settings: 'データと設定', inventory: '在庫', partners: '訪問・提携先', sns: '発信' };
  // スマホ: メニュー（左の帯）を引き出しとして開け閉めする
  function setDrawer(open) {
    document.body.classList.toggle('drawer-open', open);
    $('#scrim').hidden = !open;
    $('#menuBtn').setAttribute('aria-expanded', String(open));
  }
  $('#menuBtn').addEventListener('click', () => setDrawer(!document.body.classList.contains('drawer-open')));
  $('#tabMenu').addEventListener('click', () => setDrawer(true));
  $('#scrim').addEventListener('click', () => setDrawer(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('drawer-open')) setDrawer(false); });
  // 休暇申請・自己申告は、開くたびに読み直す（名鑑を開いたままだと、あとから来た申請が出なかった・2026-12-19）
  let inboxAt = 0; let inboxBusy = false; let inboxSeq = 0;
  async function refreshInbox() {
    if (inboxBusy || !ME || ME.role !== 'admin' || Date.now() - inboxAt < 15000) return;
    inboxBusy = true;
    try {
      const sig = () => JSON.stringify([leaves.map((r) => [r.id, r.status]), reports.map((r) => [r.id, r.status])]);
      const before = sig();
      const seq = inboxSeq;
      const got = await Promise.all([Store.listLeave(), Store.listSelfReports()]);
      if (seq !== inboxSeq) return;   // 読んでいる間に承認や反映をした → 古い結果なので使わない
      leaves = got[0]; reports = got[1]; inboxAt = Date.now(); const wasErr = inboxErr; inboxErr = false; document.querySelectorAll('[data-inboxerr]').forEach((el) => el.remove());
      const typing = [...document.querySelectorAll('[data-note]')].some((el) => el.value.trim());   // メモを書いている途中なら、画面は描き直さない
      if (sig() !== before || wasErr) { updateBadge(); const pg = curHash().split('/')[0]; if ((pg === 'leaves' || pg === 'reports') && !typing) route(); }
    } catch (e) { if (!inboxErr) { inboxErr = true; const pg = curHash().split('/')[0]; if (pg === 'leaves' || pg === 'reports') { const box = $('#view .page-head'); if (box) box.insertAdjacentHTML('afterend', inboxErrBox()); } } } finally { inboxBusy = false; }
  }
  function route() {
    const h = curHash();
    const [page, id] = h.split('/');
    if (page === 'leaves' || page === 'reports' || page === 'portal') refreshInbox();
    if (page !== 'edit') draft = null;
    setDrawer(false);
    if (page !== 'partners') ptPaperClear();
    const view = $('#view');
    const navKey = page === 'edit' || page === 'interview' ? 'staff' : page;
    document.querySelectorAll('#nav a').forEach((a) => { const on = a.dataset.nav === navKey; a.classList.toggle('active', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    const tabKey = ['staff', 'home', 'birthdays', 'devices'].includes(navKey) ? 'staff' : ['leaves', 'reports'].includes(navKey) ? 'leaves' : navKey;
    document.querySelectorAll('#tabbar [data-tab]').forEach((a) => a.classList.toggle('active', a.dataset.tab === tabKey));
    $('#topbarTitle').textContent = PAGE_TITLE[page] || '';
    if (page === 'staff' && id) { view.innerHTML = viewProfile(id); bindProfile(id); }
    else if (page === 'staff') { view.innerHTML = viewStaff(); bindStaff(); }
    else if (page === 'edit') { view.innerHTML = viewEdit(id || 'new'); bindEdit(id || 'new'); }
    else if (page === 'interview' && id) { view.innerHTML = viewInterview(id); bindInterview(id); }
    else if (page === 'birthdays') { view.innerHTML = viewBirthdays(); }
    else if (page === 'devices') { view.innerHTML = viewDevices(); }
    else if (page === 'leaves') { view.innerHTML = viewLeaves(); bindLeaves(); }
    else if (page === 'reports') { view.innerHTML = viewReports(); bindReports(); }
    else if (page === 'settings') { view.innerHTML = viewSettings(); bindSettings(); }
    else if (page === 'portal') { if (portalRows === 'error' && route._last !== h) portalRows = null; view.innerHTML = viewPortal(); bindPortal(); loadPortalToday(); loadGame(); loadPortalTiles(); loadPortalLoc(); drawLocMap(); if (invData === null) loadInventory(); }
    else if (page === 'access') { if (route._last !== h) accessRows = null; view.innerHTML = viewAccess(); bindAccess(); }
    else if (page === 'feedback') { FeedbackBox.render(view, () => curPage() === 'feedback'); } // 要望ボックス（管理者だけ・2026-12-09）
    else if (page === 'inventory') { view.innerHTML = viewInventory(); bindInventory(); }
    else if (page === 'sns') { SnsBoard.render(view, () => curPage() === 'sns'); } // 発信（Facebook リール・2026-12-25）
    else if (page === 'partners') { view.innerHTML = viewPartners(); bindPartners(); }
    else { view.innerHTML = viewHome(); }
    if (route._last !== h) { window.scrollTo(0, 0); route._last = h; }
  }
  let lastProfile = null;
  window.addEventListener('hashchange', () => {
    const m = /^#\/staff\/(.+)$/.exec(location.hash);
    if (m && m[1] !== lastProfile) { profileTab = 'basic'; lastProfile = m[1]; }
    route();
  });

  // ---------- ログインと画面の振り分け ----------
  // 管理者（日本メンバー）→ 名鑑の画面／現場スタッフ → 休暇申請だけの画面
  async function enter(me, event) {
    ME = me;
    if (event) logAccess(event); // 'login'＝ID とパスワードで入った／'open'＝ログインしたまま開いた
    $('#login').hidden = true;
    if (me.role === 'staff') {
      FeedbackChat.unmount(); // 現場スタッフの画面には侍を出さない
      $('#app').hidden = true; $('#staffApp').hidden = false;
      await StaffScreen.render(me, $('#staffApp'), signOut);
      return;
    }
    $('#staffApp').hidden = true;
    const portalOnly = me.role !== 'admin'; // 経営・メンバー: 入口だけ
    document.body.classList.toggle('portal-only', portalOnly);
    document.querySelectorAll('.nav-exec').forEach((a) => { a.hidden = me.role !== 'admin' && me.role !== 'exec'; });
    portalRows = null; portalToday = null; portalTodayAt = 0; gameData = null; gameAt = 0; portalLoc = null; portalLocAt = 0; portalTiles = null; portalTilesAt = 0; invData = null; invAt = 0; SnsBoard.reset(); ptData = null; ptAt = 0; ptQ = ''; ptAdv = ''; ptPaperClear(); ptExtraClear();
    if (!portalOnly) { try { await load(); } catch (e) { alert('データを読めませんでした: ' + e.message); } }
    $('#whoami').textContent = me.displayName;
    $('#app').hidden = false; if (!portalOnly) updateBadge(); route();
    FeedbackChat.mount(me); // 右下の侍（日本側の admin / exec / member だけ。中で役割を確かめる）
    if (!portalOnly) FeedbackBox.refreshBadge().then(() => { updateAlertBadges(); if (curPage() === 'portal') route(); });
    loadPortalToday(); // どの画面から入っても、メニューの赤い印を出すために読む
  }
  async function signOut() {
    FeedbackChat.unmount(); FeedbackBox.reset(); setDrawer(false);
    await Store.signOut(); ME = null; staff = []; leaves = []; draft = null; portalRows = null; portalToday = null; portalTodayAt = 0; gameData = null; gameAt = 0; portalLoc = null; portalLocAt = 0; portalTiles = null; portalTilesAt = 0; invData = null; invAt = 0; SnsBoard.reset(); ptData = null; ptAt = 0; ptQ = ''; ptAdv = ''; ptPaperClear(); ptExtraClear(); document.body.classList.remove('portal-only');
    ['alertBadge', 'invBadge', 'tbAlert', 'tbInv', 'tbLeave'].forEach((id) => { const el = document.getElementById(id); if (el) el.hidden = true; });
    // 共用のパソコンで他人のデータが画面の裏に残らないよう、描いたものを消す
    $('#view').innerHTML = ''; $('#staffApp').innerHTML = ''; $('#loginPw').value = '';
    $('#app').hidden = true; $('#staffApp').hidden = true; showLogin();
  }
  function showLogin() {
    $('#login').hidden = false;
    StaffScreen.renderLogin($('#login'));
    $('#loginDemo').hidden = CLOUD; // デモのときだけ「試しに入る」ボタンを出す
    $('#loginNote').textContent = CLOUD ? '日本メンバーと現場スタッフで、入ったあとの画面が分かれます。' : 'いまはデモです（データはこのブラウザだけ・人物は架空）。下のボタンで画面を試せます。';
  }
  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('#loginErr'); err.hidden = true;
    try { await enter(await Store.signIn($('#loginId').value, $('#loginPw').value), 'login'); }
    catch (x) { err.textContent = x.code === 'NETWORK' ? StaffScreen.Tplain('load_error') : x.code === 'BAD_LOGIN' ? StaffScreen.loginFailedText() : (x.message || StaffScreen.loginFailedText()); err.hidden = false; }
  });
  document.querySelectorAll('[data-demo]').forEach((b) => b.addEventListener('click', async () => enter(await Store.demoSignIn(b.dataset.demo))));
  $('#logoutBtn').addEventListener('click', signOut);

  (async () => {
    let me = null; let net = false;
    try { me = await Store.currentUser(); } catch (e) { me = null; net = e.code === 'NETWORK'; }
    // ログインは残っているのに電波で読めなかった時は、ログイン画面ではなく「もう一度」を出す
    const showNet = async () => {
      await StaffScreen.loadKm();
      document.body.innerHTML = `<div class="login"><div class="login-card"><p class="login-err">${StaffScreen.T('load_error')}</p><button type="button" class="btn btn-gold btn-block" id="netRetry" style="margin-top:12px">${StaffScreen.T('retry')}</button></div></div>`;
      $('#netRetry').addEventListener('click', () => window.location.reload());
    };
    if (Store.configError) { document.body.innerHTML = `<div class="login"><div class="login-card"><p class="login-err">${esc(Store.configError)}</p></div></div>`; return; }
    if (net) { await showNet(); return; }
    if (me) { try { await enter(me, 'open'); } catch (e) { await showNet(); } } else showLogin();
  })();
})();
