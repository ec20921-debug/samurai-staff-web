// =============================================================
// データの出し入れ（Supabase につながっていれば本番、なければ試作のデモ）
//   本番: config.js に Supabase の URL と anon key が入っているとき
//   デモ: それ以外。データはこのブラウザの localStorage だけ（架空のサンプル）
// =============================================================
(function () {
  'use strict';
  const cfg = window.STAFF_APP_CONFIG || {};
  const configured = !!(cfg.supabaseUrl && cfg.supabaseAnonKey);
  // 設定があるのに部品が読めないときは、黙ってデモにせず止める（本番のつもりで手元に保存してしまうのを防ぐ）
  const configError = configured && !window.supabase ? '本番への接続部品を読み込めませんでした。通信を確かめて、ページを読み込み直してください。' : '';
  const cloud = configured && !!window.supabase;
  const sb = cloud ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;
  const EMAIL_DOMAIN = cfg.emailDomain || 'staff.samurai-motors.invalid';

  const LS = { staff: 'smStaff.v1', leave: 'smStaff.leave.v1', me: 'smStaff.demoMe', feedback: 'smStaff.feedback.v1', partnerNotes: 'smStaff.partnerNotes.v1' };
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const ssGet = (k) => { try { return JSON.parse(sessionStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const ssSet = (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 無視 */ } };
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const fail = (e) => { throw new Error((e && e.message) || String(e)); };

  // 通信の失敗（電波が悪い・サーバーが返事をしない）か。ID やパスワードの間違いと分けて扱う
  const isNetErr = (e) => !!e && (e.name === 'AuthRetryableFetchError' || e.status === 0 || e.status >= 500 || /failed to fetch|load failed|networkerror|timeout/i.test(String(e.message || '')));
  const netFail = () => { const e = new Error('読み込めませんでした。インターネットを確かめて、もう一度お試しください。'); e.code = 'NETWORK'; throw e; };

  // 1人分として使える形か
  const isValidPerson = (p) => p && typeof p === 'object' && typeof p.id === 'string' && typeof p.nameEn === 'string';

  // 2026-12-19: 読んだ時の内容と更新日時を覚えておき、保存の時に「読んだあとで、ほかの人が変えていないか」を確かめる
  const staffBase = {};   // { id: { person, at } }
  const setBase = (person, at) => { staffBase[person.id] = { person: clone(person), at: at || null }; };
  const stable = (v) => (Array.isArray(v) ? '[' + v.map(stable).join(',') + ']'
    : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}' : JSON.stringify(v === undefined ? null : v));
  const conflict = (base, theirs, at) => { const e = new Error('ほかの人が先にこのスタッフの内容を変えています'); e.code = 'CONFLICT'; e.base = base; e.theirs = theirs; e.at = at; throw e; };

  // デモ用: 現場スタッフとして入ったときの「自分」
  const DEMO_STAFF_ME = { role: 'staff', displayName: 'Vanna（デモ）', staffId: 's2', loginId: 'demo-staff' };
  const DEMO_ADMIN_ME = { role: 'admin', displayName: '日本メンバー（デモ）', staffId: null, loginId: 'demo-admin' };
  // デモ用: 経営・メンバーとして入ったとき（侍のチャットを試すため・2026-12-09）
  const DEMO_ROLE_ME = {
    exec: { role: 'exec', displayName: '経営（デモ）', staffId: null, loginId: 'demo-exec' },
    member: { role: 'member', displayName: 'メンバー（デモ）', staffId: null, loginId: 'demo-member' },
  };
  const demoMe = (r) => r === 'staff' ? DEMO_STAFF_ME : (DEMO_ROLE_ME[r] || DEMO_ADMIN_ME);

  // デモ用: 入口の「今日」と「対応が必要」、在庫（2026-12-09・人も会社も数字も架空）
  // デモ: 訪問・提携先（架空の店名）
  const DEMO_PARTNERS = { ok: true, date: '2026-12-17', at: '12/17 14:00', followDays: 30,
    advice: { setup: 'その場でいっしょに、グループの登録まで終わらせる', boss: '決める人に会える日と時間を聞いて、その日に行く', wait: '連絡を待たずに、こちらから行く。試す車を1台と、日にちを決める', nonote: '決める人・困っていること・車の台数を聞いて、メモに残す' },
    shops: [
    ['Demo Auto One', ['中古車販売'], 'partner', '2026-10-06', 72, 'A', '紹介の話が進んでいる'],
    ['Demo Residence', ['レジデンス'], 'partner', '', null, '', '', true],
    ['Demo Garage', ['整備・修理', 'パーツ'], 'onboarding', '2026-10-16', 62, 'B', '社長を連れてきてよいと言われた'],
    ['Demo Restaurant', ['飲食店'], 'onboarding', '2026-12-02', 15, 'A', ''],
    ['ហាងសាកល្បង Demo', ['中古車販売'], 'visited', '2026-12-17', 0, 'C', '上司に相談してから返事をくれる'],
    ['Demo Tire & Parts', ['タイヤ'], 'visited', '2026-09-09', 99, 'A', ''],
    ['Demo Paint Shop', ['板金・塗装'], 'visited', '2026-08-20', 119, 'D', 'うちには職人がいる'],
    ['Demo Parts Center', ['パーツ'], 'visited', '2026-07-28', 142, 'A', '必要になったら連絡すると言っていた']
  ].map((r, i) => ({ id: 'D-' + i, name: r[0], types: r[1], state: r[2], lastVisit: r[3], days: r[4], visits: r[3] ? 1 : 0, reaction: r[5], memo: r[6], next: '', due: '',
    lat: r[3] ? 11.58 + i / 1000 : null, lng: r[3] ? 104.9 : null, extHold: !!r[7],
    demos: i === 2 ? [{ date: '2026-09-28', car: 'Demo Sedan', what: ['洗車', 'ガラスコーティング（3面＋ドアミラー）'] }] : i === 0 ? [{ date: '2026-12-09', car: 'Demo SUV', what: ['ヘッドライト磨き（SAMURAI MAGIC）'] }] : [],
    paid: i === 0 ? { count: 12, last: '2026-12-15', what: [{ name: 'ボディ磨き', n: 10 }, { name: '洗車', n: 2 }] } : null,
    group: i === 0 ? { now: '3台を磨いて完了。次の2台の話が出ている', next: '2台の日にちを決める', pay: '3台・75$ が入金待ち', last: '2026-12-16', checked: '2026-12-17' } : null,
    advice: r[2] === 'partner' || r[5] === 'D' ? '' : r[2] === 'onboarding' ? 'setup' : !r[6] ? 'nonote' : /上司/.test(r[6]) ? 'boss' : 'wait', follow: r[2] !== 'partner' && r[5] !== 'D' && r[4] >= 30 })) };
  const DEMO_INVENTORY = { ok: true, at: '12/9 14:00', lastCounted: '2026-12-05', countedThisWeek: true, items: [
    { id: 'D-01', name: 'マイクロファイバークロス', count: 3, unit: '枚', line: 10, low: true, counted: '2026-12-05' },
    { id: 'D-02', name: 'ボディシャンプー', count: 1, unit: '本', line: 2, low: true, counted: '2026-12-05' },
    { id: 'D-03', name: 'ガラスクリーナー', count: 6, unit: '本', line: 2, low: false, counted: '2026-12-05' },
    { id: 'D-04', name: 'タイヤワックス', count: 4, unit: '本', line: 2, low: false, counted: '2026-12-05' },
    { id: 'D-05', name: '純水カートリッジ', count: 2, unit: '個', line: 1, low: false, counted: '2026-12-05' },
    { id: 'D-06', name: 'スポンジ', count: null, unit: '個', line: 5, low: false, counted: '' },
  ] };
  const DEMO_GAME = { at: '10:15', best: 6820, back: 41, n: { today: { people: 18, plays: 63, fresh: 9, shares: 4, follows: 6, books: 1 }, week: { people: 74, plays: 310, fresh: 52, shares: 19, follows: 23, books: 3 }, all: { people: 126, plays: 540, fresh: 126, shares: 31, follows: 38, books: 5 } },
    days: [['12/19', 8], ['12/20', 11], ['12/21', 9], ['12/22', 16], ['12/23', 21], ['12/24', 30], ['12/25', 18]].map(([d, n]) => ({ d, n })), src: [{ k: 'fb', n: 44 }, { k: 'direct', n: 21 }, { k: 'flyer', n: 9 }] };
  // 発信（Facebook リール）の見本。題名も数字も架空
  function demoSns() {
    const D = 864e5, now = Date.now(), iso = (d, h) => { const t = new Date(now + d * D + 7 * 3600e3); return `${t.toISOString().slice(0, 10)}T${String(h).padStart(2, '0')}:00+07:00`; };
    const T = ['車が主役の夜', '30秒で分かる洗車', '泡の海', '白い車・黒い車', '朝いちの1台', '雨あがり', 'ガラスの向こう', 'タイヤの足もと', '洗う前・洗った後', '街を走るバイク'], L = ['SOFT99・オレンジ', '漫画', '高級感', 'SOFT99・白黒', 'ポップ'];
    const reels = Array.from({ length: 24 }, (_, i) => { const early = i > 9, direct = i % 4 === 3, plays = early && !direct ? 9 + (i * 7) % 17 : 120 + (i * 97) % 310; return { id: `demo${i}`, post: direct ? '' : `D${i}`, title: T[i % T.length], when: iso(-i - 1, i % 3 ? 18 : 8), kind: direct ? 'direct' : 'auto',
      early: early && !direct, gone: i === 6, look: direct ? '' : L[i % L.length], plays, avg: 3.2 + (i * 13 % 40) / 10, len: 18, r3: null, follow: i % 5 ? 0 : 2, react: 4, link: 'https://www.facebook.com/', img: '' }; });
    return { at: new Date(now).toISOString(), goal: 200, days: 45, early_note: '灰色は、比べられない前の時期の投稿です（見本）。', measured: iso(-2, 0).slice(0, 10), next_run: iso(5, 0).slice(0, 10), visible: { yes: 31, all: 31 }, days_ahead: 7,
      followers: Array.from({ length: 12 }, (_, i) => ({ d: iso((i - 11) * 7 - 1, 0).slice(0, 10), n: 104 + i * 3 - (i % 4 === 2 ? 3 : 0) })), reels,
      next: Array.from({ length: 7 }, (_, i) => ({ post: `N${i}`, title: T[(i + 3) % T.length], when: iso(i + 1, 18), look: L[i % L.length], img: '' })) };
  }
  function demoToday(me) {
    const money = me.role === 'admin' || me.role === 'exec';
    const alerts = [];
    if (money) alerts.push({ key: 'payment', icon: '💵', title: '入金待ち', tone: 'alert', summary: '5台・85$',
      lines: ['サンプル自動車　4台・70$（12/3〜12/8）', '個人のお客様（Bot 予約）　1台・15$（12/7）'] });
    alerts.push({ key: 'inventory', icon: '📦', title: '在庫', tone: 'alert', summary: '少ない 2品目', href: '#/inventory',
      lines: ['マイクロファイバークロス　3枚（ライン 10）', 'ボディシャンプー　1本（ライン 2）'] });
    const cards = [];
    if (money) cards.push({ icon: '💰', title: '売上', lines: ['合計: $65.00', 'ジョブ: 4件（完了 3 / キャンセル 0）'] });
    cards.push({ icon: '🕘', title: '出勤', lines: ['Vanna　7:02〜', 'Sokha　7:55〜'] });
    cards.push({ icon: '🧹', title: 'そうじ', lines: ['（Vanna）10/10 か所・38分'] });
    cards.push({ icon: '📚', title: '日本語', lines: ['（Vanna）', 'きのう：22分・48問'] });
    return { ok: true, date: '2026-12-09', at: '14:00', cards, alerts };
  }

  // デモ用: 入口のタイル（行き先は名鑑の中の画面だけ）
  const DEMO_PORTAL = [
    { section: '名鑑', title: '名鑑ホーム', note: '誕生日・新しい人', url: '#/home', icon: '◆' },
    { section: '名鑑', title: 'スタッフ一覧', note: '', url: '#/staff', icon: '◉' },
    { section: '名鑑', title: '休暇申請', note: '承認する', url: '#/leaves', icon: '✉', metric: 'leaves' },
    { section: '数字（デモ・架空）', title: '入金待ち', note: '作業は終わって まだ入金されていないもの', url: '#/portal', icon: '💵', metric: 'pay_wait' },
    { section: '数字（デモ・架空）', title: '週の売上', note: '日曜〜土曜', url: '#/portal', icon: '📈', metric: 'week_sales' },
    { section: '数字（デモ・架空）', title: '数字がまだ無いタイル', note: 'ひとことがそのまま出る', url: '#/portal', icon: '🗒', metric: 'none_yet' },
  ];
  // デモ用: 現場スタッフの「使い方」（行き先は見本のアドレス）
  const DEMO_GUIDES = [['fieldjob', '🚗'], ['field', '🕘'], ['scout', '🏪'], ['osouji', '🧹'], ['nihongo', '📚'], ['nyumon', '🎓'], ['dojo', '🥋'], ['staff', '👤'], ['map', '🗺️']]
    .map(([k, icon]) => ({ title: k, note: '', url: 'https://example.com/' + k, icon, metric: 'guide_' + k }));
  // デモ用の架空の数字（本番では v7-operations の窓口 portal_tiles が返す）
  const DEMO_TILES = { ok: true, at: '12:00', tiles: { pay_wait: { v: '123$・5台', s: '1/2 から・2社' }, week_sales: { v: '今週 45$・2台', s: '先週 67$・3台' } } };

  const Store = {
    mode: cloud ? 'cloud' : 'demo',
    configError,

    // ---------- ログイン ----------
    async currentUser() {
      if (!cloud) return ssGet(LS.me);
      const { data, error } = await sb.auth.getSession();
      if (error && isNetErr(error)) netFail();   // 通行証の更新が電波で失敗しただけ
      if (!data.session) return null;
      return Store._loadMe();
    },
    async _loadMe() {
      // 管理者は全員分の行が読めるので、必ず自分の user_id で絞る
      const { data: u, error: ue } = await sb.auth.getUser();
      if (ue && isNetErr(ue)) netFail();
      if (!u || !u.user) fail('ログインが切れました');
      const { data, error } = await sb.from('app_users').select('login_id, display_name, role, staff_id').eq('user_id', u.user.id).maybeSingle();
      if (error) netFail();   // 読めなかっただけの時はログアウトさせない（電波が悪い所で開くと、ログインし直しになっていた・2026-12-19）
      if (!data) { await sb.auth.signOut(); fail('このIDは名鑑に登録されていません'); }
      return { role: data.role, displayName: data.display_name, staffId: data.staff_id, loginId: data.login_id };
    },
    async signIn(loginId, password) {
      const id = String(loginId || '').trim().toLowerCase();
      if (!cloud) { // デモ: ID が staff ならスタッフ画面、exec / member ならその役割、それ以外は管理者画面
        const me = demoMe(id);
        ssSet(LS.me, me); return me;
      }
      // 「suzuki」のような ID でも、メールアドレスそのものでも入れる
      const email = id.includes('@') ? id : `${id}@${EMAIL_DOMAIN}`;
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error && isNetErr(error)) netFail();
      if (error) { const e = new Error('IDかパスワードが違います'); e.code = 'BAD_LOGIN'; throw e; }
      return Store._loadMe();
    },
    async demoSignIn(role) { if (cloud) fail('本番ではデモで入れません'); const me = demoMe(role); ssSet(LS.me, me); return me; },
    async signOut() {
      if (cloud) {
        let r; try { r = await sb.auth.signOut(); } catch (e) { r = { error: e }; }
        // 電波が切れていると、部品はこの端末の通行証を消さない（読み直すと前の人のまま入れてしまう）。この名鑑の分だけ、必ず消す
        if (r && r.error) { const k = `sb-${new URL(cfg.supabaseUrl).hostname.split('.')[0]}-auth-token`; [k, k + '-code-verifier'].forEach((x) => localStorage.removeItem(x)); }
      }
      ssSet(LS.me, null);
    },

    // ---------- スタッフ（名鑑）: 管理者だけ ----------
    async loadStaff() {
      if (!cloud) {
        const data = lsGet(LS.staff, null);
        const list = Array.isArray(data) ? data.filter(isValidPerson) : clone(window.SAMPLE_STAFF || []);
        list.forEach((p) => setBase(p)); return list;
      }
      const { data, error } = await sb.from('staff').select('id, profile, updated_at').order('id');
      if (error) fail(error);
      return (data || []).map((r) => { const p = { ...r.profile, id: r.id }; setBase(p, r.updated_at); return p; }).filter(isValidPerson);
    },
    // isNew=true のときは新規だけ（同じ ID がすでにあれば失敗させ、上書きしない）
    // merged = 食い違いをまとめて保存する時の「相手の版」{ person, at }。保存できるまで、覚えている内容は進めない（途中で通信が切れて、次の保存で相手の変更を消さないように）
    async saveStaff(person, all, isNew, merged) {
      const base = merged || staffBase[person.id];
      if (!cloud) {
        const saved = lsGet(LS.staff, null); const now = Array.isArray(saved) ? saved.find((x) => x && x.id === person.id) : null;
        if (!isNew && base && now && stable(now) !== stable(base.person)) conflict(clone(base.person), clone(now), null);
        // ほかの人の分は、いま保存されている内容を残す
        const list = Array.isArray(saved) ? all.map((x) => (x.id === person.id ? person : saved.find((y) => y && y.id === x.id) || x)) : all;
        if (!lsSet(LS.staff, list)) fail('保存できませんでした（写真が大きすぎる可能性があります）');
        setBase(person); return;
      }
      const profile = clone(person);
      if (isNew) {
        const { data, error } = await sb.from('staff').insert({ id: person.id, business: 'motors', profile }).select('updated_at');
        if (error) fail(error.code === '23505' ? `${person.id} はすでに使われています。別の番号にしてください` : error);
        setBase(person, data && data[0] && data[0].updated_at); return;
      }
      let q = sb.from('staff').update({ profile }).eq('id', person.id);
      if (base && base.at) q = q.eq('updated_at', base.at);   // 読んだ時から変わっていなければ保存する
      const { data, error } = await q.select('updated_at');
      if (error) fail(error);
      if (data && data.length) { setBase(person, data[0].updated_at); return; }
      const cur = await sb.from('staff').select('id, profile, updated_at').eq('id', person.id);
      if (cur.error) fail(cur.error);
      const row = cur.data && cur.data[0];
      if (!row) fail('保存できませんでした（このスタッフが見つかりません）');
      conflict(base ? clone(base.person) : {}, { ...row.profile, id: row.id }, row.updated_at);
    },
    async deleteStaff(id, all) {
      if (!cloud) { lsSet(LS.staff, all); return; }
      const { error } = await sb.from('staff').delete().eq('id', id);
      if (error) fail(error);
    },
    saveAllDemo(all) { if (!cloud) { const ok = lsSet(LS.staff, all); if (ok) all.forEach((p) => setBase(p)); return ok; } return false; },

    // ---------- 休暇申請 ----------
    async listLeave(staffId) {
      if (!cloud) {
        const all = lsGet(LS.leave, window.SAMPLE_LEAVE ? clone(window.SAMPLE_LEAVE) : []);
        return (staffId ? all.filter((r) => r.staff_id === staffId) : all).sort((a, b) => b.created_at.localeCompare(a.created_at));
      }
      let q = sb.from('leave_requests').select('*').order('created_at', { ascending: false });
      if (staffId) q = q.eq('staff_id', staffId);
      const { data, error } = await q;
      if (error) fail(error);
      return data || [];
    },
    async createLeave(req) {
      if (!cloud) {
        const all = lsGet(LS.leave, window.SAMPLE_LEAVE ? clone(window.SAMPLE_LEAVE) : []);
        all.push({ ...req, id: Date.now(), status: 'pending', admin_note: '', created_at: new Date().toISOString() });
        lsSet(LS.leave, all); return null;
      }
      const { data, error } = await sb.from('leave_requests').insert(req).select('id');
      if (error) fail(error);
      return data && data[0] ? data[0].id : null;   // 管理グループへの知らせ（notifyLeave）に使う番号
    },
    // 休暇申請を管理グループ（Telegram）へ知らせる（2026-12-19）。窓口（v7-operations）が通行証を確かめ、申請の行を読み直して送る。
    // 同じ申請は窓口側で2回送らない。失敗しても申請は保存済みなので、ここでは何も投げない（true=送れた／送り済み）
    async notifyLeave(id) {
      try {
        if (!cloud || !cfg.opsUrl || id === null || id === undefined) return false;
        const { data } = await sb.auth.getSession();
        if (!data || !data.session) return false;
        const res = await fetch(cfg.opsUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action: 'leave_notify', id: id, token: data.session.access_token, apikey: cfg.supabaseAnonKey }) });
        const j = await res.json();
        return !!(j && j.ok);
      } catch (e) { return false; }
    },
    async updateLeave(id, patch) {
      if (!cloud) {
        const all = lsGet(LS.leave, window.SAMPLE_LEAVE ? clone(window.SAMPLE_LEAVE) : []);
        const r = all.find((x) => x.id === id); if (r) Object.assign(r, patch, patch.status && patch.status !== 'cancelled' ? { decided_at: new Date().toISOString() } : {});
        lsSet(LS.leave, all); return;
      }
      const { data, error } = await sb.from('leave_requests').update(patch).eq('id', id).select('id');
      if (error) fail(error);
      if (!data || !data.length) fail('更新できませんでした（状態が変わっている可能性があります。画面を読み込み直してください）');
    },

    // ---------- 自己申告（本人が「自分のこと」を送る → 日本メンバーが確認して名鑑へ反映） ----------
    async listSelfReports(staffId) {
      if (!cloud) {
        const all = lsGet('smStaff.self.v1', []);
        return (staffId ? all.filter((r) => r.staff_id === staffId) : all).sort((a, b) => b.created_at.localeCompare(a.created_at));
      }
      let q = sb.from('self_reports').select('*').order('created_at', { ascending: false });
      if (staffId) q = q.eq('staff_id', staffId);
      const { data, error } = await q;
      if (error) fail(error);
      return data || [];
    },
    async createSelfReport(staffId, data) {
      if (!cloud) {
        const all = lsGet('smStaff.self.v1', []);
        all.push({ id: Date.now(), staff_id: staffId, data, status: 'pending', created_at: new Date().toISOString() });
        lsSet('smStaff.self.v1', all); return;
      }
      const { error } = await sb.from('self_reports').insert({ staff_id: staffId, data });
      if (error) fail(error);
    },
    async setSelfReportStatus(id, status) {
      if (!cloud) {
        const all = lsGet('smStaff.self.v1', []); const r = all.find((x) => x.id === id);
        if (r) { r.status = status; r.reviewed_at = new Date().toISOString(); }
        lsSet('smStaff.self.v1', all); return;
      }
      const { data, error } = await sb.from('self_reports').update({ status }).eq('id', id).select('id');
      if (error) fail(error);
      if (!data || !data.length) fail('更新できませんでした');
    },

    // ---------- 使った記録（ログインと、開いたとき）2026-11-18 ----------
    // 記録に失敗しても画面は止めない（表がまだ無い・電波が弱いなど）
    async logAccess(event, device) {
      if (!cloud) return;
      try {
        const { error } = await sb.from('access_log').insert({ event, device: String(device || '').slice(0, 120) });
        if (error) console.warn('使った記録を残せませんでした', error.message);
      } catch (e) { console.warn('使った記録を残せませんでした', e && e.message); }
    },
    // 管理者だけ読める（RLS）。新しい順に最大 limit 件
    async listAccessLog(limit) {
      if (!cloud) return [];
      const { data, error } = await sb.from('access_log').select('login_id, staff_id, event, device, created_at')
        .order('created_at', { ascending: false }).limit(limit || 300);
      if (error) fail(error);
      return data || [];
    },

    // ---------- 入口（ポータル）のリンク。自分の役割に出してよいものだけが届く（RLS）2026-11-21 ----------
    async listPortalLinks() {
      if (!cloud) return clone(DEMO_PORTAL);
      const { data, error } = await sb.from('portal_links').select('section, title, note, url, icon, metric').order('sort').order('id');
      if (error) fail(error);
      return data || [];
    },

    // ---------- 現場スタッフの「使い方」（アプリの説明動画）2026-12-19 ----------
    // 同じ portal_links の、roles に staff が入った行だけが RLS で届く
    async listStaffGuides() {
      if (!cloud) return clone(DEMO_GUIDES);
      const { data, error } = await sb.from('portal_links').select('title, note, url, icon, metric').like('metric', 'guide\\_%').order('sort').order('id');
      if (error) fail(error);
      return data || [];
    },

    // ---------- 入口の「今日」（売上・出勤・そうじ・日本語）2026-11-22 ----------
    // v7-operations（GAS）に、ログイン中の通行証を付けて聞く。GAS 側が Supabase に役割を確かめ、役割に合う分だけ返す。
    // 通行証は1時間で切れる。送る先は自社の窓口（config.js の opsUrl）だけ
    async portalToday() {
      if (!cloud) return demoToday(ssGet(LS.me) || {}); // デモ: 架空の数字（画面の形を確かめる用）
      if (!cfg.opsUrl) return null;
      const { data } = await sb.auth.getSession();
      if (!data || !data.session) return null;
      const res = await fetch(cfg.opsUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'portal_today', token: data.session.access_token, apikey: cfg.supabaseAnonKey }) });
      const j = await res.json();
      if (!j || !j.ok || !Array.isArray(j.cards)) fail((j && j.error) || '読めませんでした');
      return j;
    },

    // ---------- ゲーム「Shine Quest」の数字 2026-12-25（合計だけ。1人ずつの記録は返らない） ----------
    async gameStats() {
      if (!cloud) return DEMO_GAME;
      if (!cfg.gameUrl) return null;
      const res = await fetch(cfg.gameUrl + '/rest/v1/rpc/sq_stats', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg.gameKey }, body: '{}' });
      const j = res.ok ? await res.json() : null;
      return j && j.n && j.n.today && j.n.week && j.n.all && Array.isArray(j.days) ? j : null;
    },

    // ---------- 在庫（洗車用品）2026-12-09 ----------
    // v7-operations の窓口が役割を確かめ、日本側の全員（全部・経営・メンバー）に返す。読むだけ（数えるのは現場アプリの棚卸し）
    async portalInventory() {
      if (!cloud) return DEMO_INVENTORY;
      if (!cfg.opsUrl) return null;
      const { data } = await sb.auth.getSession();
      if (!data || !data.session) return null;
      const res = await fetch(cfg.opsUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'portal_inventory', token: data.session.access_token, apikey: cfg.supabaseAnonKey }) });
      const j = await res.json();
      if (!j || !j.ok || !Array.isArray(j.items)) fail((j && j.error) || '読めませんでした');
      return j;
    },

    // ---------- 発信（Facebook リール）2026-12-25・supabase/sns_dashboard.sql ----------
    // 表の RLS で、全部・経営だけが読める。書くのは社内の道具（毎日1回と金曜の測定のあと）
    async snsBoard() {
      if (!cloud) return demoSns();
      const { data, error } = await sb.from('sns_dashboard').select('data').eq('id', 1).maybeSingle();
      if (error) fail(error);
      return data && data.data && Array.isArray(data.data.reels) ? data.data : null;
    },

    // ---------- 訪問・提携先の一覧 2026-12-17 ----------
    // v7-operations の窓口（portal_partners）が役割を確かめ、全部・経営だけに返す。読むだけ（記録するのは SAMURAI SCOUT）
    async portalPartners() {
      if (!cloud) return clone(DEMO_PARTNERS);
      if (!cfg.opsUrl) return null;
      const { data } = await sb.auth.getSession();
      if (!data || !data.session) return null;
      const res = await fetch(cfg.opsUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'portal_partners', token: data.session.access_token, apikey: cfg.supabaseAnonKey }) });
      const j = await res.json();
      if (!j || !j.ok || !Array.isArray(j.shops)) fail((j && j.error) || '読めませんでした');
      return j;
    },

    // ---------- 訪問・提携先の「みんなのメモ」2026-12-17・supabase/partner_notes.sql ----------
    // だれ・いつはデータベース側で入れる。since を渡すと、それより後に変わった分だけ読む
    async listPartnerNotes(since) {
      if (!cloud) { const me = ssGet(LS.me) || {}; return lsGet(LS.partnerNotes, []).map((r) => ({ ...r, mine: r.login_id === me.loginId })); }
      const { data: s } = await sb.auth.getSession();
      if (!s || !s.session) fail('ログインが切れました');
      const out = [];
      for (let from = 0; ; from += 1000) { // 1回に読めるのは1000行まで
        let q = sb.from('partner_notes').select('id, shop_id, shop_name, kind, body, done, done_by, hidden, user_id, display_name, created_at, updated_at').order('id').range(from, from + 999);
        if (since) q = q.gte('updated_at', since);
        const { data, error } = await q;
        if (error) fail(error);
        out.push(...data.map(({ user_id, ...r }) => ({ ...r, mine: user_id === s.session.user.id })));
        if (data.length < 1000) return out;
      }
    },
    async addPartnerNote(n) {
      const row = { shop_id: n.shopId, shop_name: String(n.shopName || '').slice(0, 200), kind: n.kind, body: String(n.body || '').trim().slice(0, 1000) };
      if (!row.body) fail('メモが空です');
      if (!cloud) {
        const me = ssGet(LS.me) || {}, all = lsGet(LS.partnerNotes, []), at = new Date().toISOString();
        all.push({ ...row, id: Date.now(), done: false, done_by: '', hidden: false, login_id: me.loginId, display_name: me.displayName, created_at: at, updated_at: at });
        if (!lsSet(LS.partnerNotes, all)) fail('保存できませんでした'); return;
      }
      const { error } = await sb.from('partner_notes').insert(row);
      if (error) fail(error);
    },
    async updatePartnerNote(id, patch) { // done（済み）か hidden（取り消し）だけ
      if (!cloud) {
        const all = lsGet(LS.partnerNotes, []), r = all.find((x) => x.id === id);
        if (r) Object.assign(r, patch, 'done' in patch ? { done_by: patch.done ? (ssGet(LS.me) || {}).displayName : '' } : {}, { updated_at: new Date().toISOString() });
        lsSet(LS.partnerNotes, all); return;
      }
      const { data, error } = await sb.from('partner_notes').update(patch).eq('id', id).select('id');
      if (error) fail(error);
      if (!data || !data.length) fail('更新できませんでした');
    },

    // ---------- 入口の「タイルの数字」2026-12-09（入金待ち・週の売上 など。portal_today と同じ守り＝窓口が役割を確かめて、見せてよい分だけ返す） ----------
    async portalTiles() {
      if (!cloud) return clone(DEMO_TILES);
      if (!cfg.opsUrl) return null;
      const { data } = await sb.auth.getSession();
      if (!data || !data.session) return null;
      const res = await fetch(cfg.opsUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'portal_tiles', token: data.session.access_token, apikey: cfg.supabaseAnonKey }) });
      const j = await res.json();
      if (!j || !j.ok || !j.tiles || typeof j.tiles !== 'object') return null; // 窓口がまだの時・見られない役割は、数字なし（ひとことを出す）
      return j;
    },

    // ---------- 入口の「みんなの場所」（最後に打刻した位置。v7-operations の窓口が役割を確かめ、全部・経営だけに返す）2026-12-07 ----------
    async portalLocations() {
      if (!cloud) return { ok: true, at: '14:00', days: 14, people: [ // 見本（架空の人・プノンペンの公園と市場の場所）
        { name: 'ワナ', lat: 11.5564, lng: 104.9282, working: true, kind: 'in', date: new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Phnom_Penh' }).format(new Date()), time: '7:02' },
        { name: 'ソカ', lat: 11.5696, lng: 104.9210, working: true, kind: 'in', date: new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Phnom_Penh' }).format(new Date()), time: '7:55' }] };
      if (!cfg.opsUrl) return null;
      const { data } = await sb.auth.getSession();
      if (!data || !data.session) return null;
      const res = await fetch(cfg.opsUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'portal_locations', token: data.session.access_token, apikey: cfg.supabaseAnonKey }) });
      const j = await res.json();
      if (!j || !j.ok || !Array.isArray(j.people)) return null; // 見られない役割・窓口がまだの時は、何も出さない
      return j;
    },

    // ---------- 学習（教育アプリ NYUMON の進み具合。v7-operations の窓口が、名鑑のログインで役割を確かめて返す） ----------
    async trainingProgress() {
      if (!cloud || !cfg.opsUrl) return null;
      const { data } = await sb.auth.getSession();
      if (!data || !data.session) return null;
      const res = await fetch(cfg.opsUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'training_progress', token: data.session.access_token, apikey: cfg.supabaseAnonKey }) });
      const j = await res.json();
      if (!j || !j.ok || !j.people) return null; // 見られない役割・まだ窓口が無いときは、何も出さない
      return j;
    },

    // ---------- 要望（侍のチャット）2026-12-09・supabase/feedback.sql ----------
    // だれ・いつ・役割はデータベース側で入れる。画面から送るのは page / body / why / need だけ
    async createFeedback(fb) {
      const row = { page: String(fb.page || '').slice(0, 200), body: String(fb.body || '').trim().slice(0, 2000),
        why: String(fb.why || '').trim().slice(0, 1000), need: fb.need === 'must' ? 'must' : 'nice' };
      if (!row.body) fail('本文が空です');
      if (!cloud) {
        const me = ssGet(LS.me) || {};
        const all = lsGet(LS.feedback, []);
        all.push({ ...row, id: Date.now(), login_id: me.loginId, display_name: me.displayName, role: me.role,
          status: 'new', admin_note: '', created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
        if (!lsSet(LS.feedback, all)) fail('保存できませんでした'); return;
      }
      const { error } = await sb.from('feedback').insert(row);
      if (error) fail(/wait a moment/.test(error.message || '') ? '少し待ってから、もう一度送ってください' : error);
    },
    // 自分が送った分（状態まで。管理者メモは返さない）
    async listMyFeedback() {
      if (!cloud) {
        const me = ssGet(LS.me) || {};
        return lsGet(LS.feedback, []).filter((r) => r.login_id === me.loginId)
          .map(({ admin_note, ...r }) => r).sort((a, b) => b.created_at.localeCompare(a.created_at));
      }
      const { data: u } = await sb.auth.getUser();
      if (!u || !u.user) fail('ログインが切れました');
      const { data, error } = await sb.from('feedback').select('id, page, body, why, need, status, created_at, updated_at')
        .eq('user_id', u.user.id).order('created_at', { ascending: false }).limit(100);
      if (error) fail(error);
      return data || [];
    },
    // 管理者: 全員分（管理者メモつき）。管理者でなければ空が返る
    async listAllFeedback() {
      if (!cloud) return lsGet(LS.feedback, []).slice().sort((a, b) => b.created_at.localeCompare(a.created_at));
      const { data, error } = await sb.rpc('feedback_admin_list', { lim: 500 });
      if (error) fail(error);
      return data || [];
    },
    async updateFeedback(id, patch) {
      const p = {};
      if (patch.status) p.status = patch.status;
      if (patch.admin_note != null) p.admin_note = String(patch.admin_note).slice(0, 1000);
      if (!cloud) {
        const all = lsGet(LS.feedback, []); const r = all.find((x) => x.id === id);
        if (r) Object.assign(r, p, { updated_at: new Date().toISOString() });
        lsSet(LS.feedback, all); return;
      }
      const { data, error } = await sb.from('feedback').update(p).eq('id', id).select('id');
      if (error) fail(error);
      if (!data || !data.length) fail('更新できませんでした');
    },

    // ---------- 給与の照合結果（毎日 23 時に GAS が書く。管理者だけ読める） ----------
    async listSalaryChecks() {
      if (!cloud) return [];
      const { data, error } = await sb.from('salary_checks').select('*');
      if (error) fail(error);
      return data || [];
    },

    // ---------- 勤怠（本体シートの写し） ----------
    async attendance(staffId, fromYMD) {
      if (!cloud) return null; // デモは画面側で仮の数字を作る
      const { data, error } = await sb.from('attendance_daily').select('work_date, clock_in, clock_out, work_minutes')
        .eq('staff_id', staffId).gte('work_date', fromYMD).order('work_date');
      if (error) fail(error);
      return data || [];
    },

    // ---------- AI ----------
    async ai(action, payload) {
      if (!cloud) return { demo: true };
      const { data, error } = await sb.functions.invoke('ai', { body: { action, ...payload } });
      if (error) {
        let msg = error.message;
        try { const b = await error.context.json(); if (b && b.error) msg = b.error; } catch (e) { /* 無視 */ }
        fail(msg);
      }
      if (data && data.error) fail(data.error);
      return data.result;
    }
  };
  window.Store = Store;
})();
