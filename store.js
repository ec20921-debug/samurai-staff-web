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

  const LS = { staff: 'smStaff.v1', leave: 'smStaff.leave.v1', me: 'smStaff.demoMe' };
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const ssGet = (k) => { try { return JSON.parse(sessionStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const ssSet = (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 無視 */ } };
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const fail = (e) => { throw new Error((e && e.message) || String(e)); };

  // 1人分として使える形か
  const isValidPerson = (p) => p && typeof p === 'object' && typeof p.id === 'string' && typeof p.nameEn === 'string';

  // デモ用: 現場スタッフとして入ったときの「自分」
  const DEMO_STAFF_ME = { role: 'staff', displayName: 'Vanna（デモ）', staffId: 's2', loginId: 'demo-staff' };
  const DEMO_ADMIN_ME = { role: 'admin', displayName: '日本メンバー（デモ）', staffId: null, loginId: 'demo-admin' };

  // デモ用: 入口のタイル（行き先は名鑑の中の画面だけ）
  const DEMO_PORTAL = [
    { section: '名鑑', title: '名鑑ホーム', note: '誕生日・新しい人', url: '#/home', icon: '◆' },
    { section: '名鑑', title: 'スタッフ一覧', note: '', url: '#/staff', icon: '◉' },
    { section: '名鑑', title: '休暇申請', note: '承認する', url: '#/leaves', icon: '✉', metric: 'leaves' },
    { section: '数字（デモ・架空）', title: '入金待ち', note: '作業は終わって まだ入金されていないもの', url: '#/portal', icon: '💵', metric: 'pay_wait' },
    { section: '数字（デモ・架空）', title: '週の売上', note: '日曜〜土曜', url: '#/portal', icon: '📈', metric: 'week_sales' },
    { section: '数字（デモ・架空）', title: '数字がまだ無いタイル', note: 'ひとことがそのまま出る', url: '#/portal', icon: '🗒', metric: 'none_yet' },
  ];
  // デモ用の架空の数字（本番では v7-operations の窓口 portal_tiles が返す）
  const DEMO_TILES = { ok: true, at: '12:00', tiles: { pay_wait: { v: '123$・5台', s: '1/2 から・2社' }, week_sales: { v: '今週 45$・2台', s: '先週 67$・3台' } } };

  const Store = {
    mode: cloud ? 'cloud' : 'demo',
    configError,

    // ---------- ログイン ----------
    async currentUser() {
      if (!cloud) return ssGet(LS.me);
      const { data } = await sb.auth.getSession();
      if (!data.session) return null;
      return Store._loadMe();
    },
    async _loadMe() {
      // 管理者は全員分の行が読めるので、必ず自分の user_id で絞る
      const { data: u } = await sb.auth.getUser();
      if (!u || !u.user) fail('ログインが切れました');
      const { data, error } = await sb.from('app_users').select('login_id, display_name, role, staff_id').eq('user_id', u.user.id).maybeSingle();
      if (error || !data) { await sb.auth.signOut(); fail(error || 'このIDは名鑑に登録されていません'); }
      return { role: data.role, displayName: data.display_name, staffId: data.staff_id, loginId: data.login_id };
    },
    async signIn(loginId, password) {
      const id = String(loginId || '').trim().toLowerCase();
      if (!cloud) { // デモ: ID が staff ならスタッフ画面、それ以外は管理者画面
        const me = id === 'staff' ? DEMO_STAFF_ME : DEMO_ADMIN_ME;
        ssSet(LS.me, me); return me;
      }
      // 「suzuki」のような ID でも、メールアドレスそのものでも入れる
      const email = id.includes('@') ? id : `${id}@${EMAIL_DOMAIN}`;
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) { const e = new Error('IDかパスワードが違います'); e.code = 'BAD_LOGIN'; throw e; }
      return Store._loadMe();
    },
    async demoSignIn(role) { if (cloud) fail('本番ではデモで入れません'); const me = role === 'staff' ? DEMO_STAFF_ME : DEMO_ADMIN_ME; ssSet(LS.me, me); return me; },
    async signOut() { if (cloud) await sb.auth.signOut(); ssSet(LS.me, null); },

    // ---------- スタッフ（名鑑）: 管理者だけ ----------
    async loadStaff() {
      if (!cloud) {
        const data = lsGet(LS.staff, null);
        return Array.isArray(data) ? data.filter(isValidPerson) : clone(window.SAMPLE_STAFF || []);
      }
      const { data, error } = await sb.from('staff').select('id, profile').order('id');
      if (error) fail(error);
      return (data || []).map((r) => ({ ...r.profile, id: r.id })).filter(isValidPerson);
    },
    // isNew=true のときは新規だけ（同じ ID がすでにあれば失敗させ、上書きしない）
    async saveStaff(person, all, isNew) {
      if (!cloud) { if (!lsSet(LS.staff, all)) fail('保存できませんでした（写真が大きすぎる可能性があります）'); return; }
      const profile = clone(person);
      if (isNew) {
        const { error } = await sb.from('staff').insert({ id: person.id, business: 'motors', profile });
        if (error) fail(error.code === '23505' ? `${person.id} はすでに使われています。別の番号にしてください` : error);
        return;
      }
      const { data, error } = await sb.from('staff').update({ profile }).eq('id', person.id).select('id');
      if (error) fail(error);
      if (!data || !data.length) fail('保存できませんでした（このスタッフが見つかりません）');
    },
    async deleteStaff(id, all) {
      if (!cloud) { lsSet(LS.staff, all); return; }
      const { error } = await sb.from('staff').delete().eq('id', id);
      if (error) fail(error);
    },
    saveAllDemo(all) { if (!cloud) return lsSet(LS.staff, all); return false; },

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
        lsSet(LS.leave, all); return;
      }
      const { error } = await sb.from('leave_requests').insert(req);
      if (error) fail(error);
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

    // ---------- 入口の「今日」（売上・出勤・そうじ・日本語）2026-11-22 ----------
    // v7-operations（GAS）に、ログイン中の通行証を付けて聞く。GAS 側が Supabase に役割を確かめ、役割に合う分だけ返す。
    // 通行証は1時間で切れる。送る先は自社の窓口（config.js の opsUrl）だけ
    async portalToday() {
      if (!cloud || !cfg.opsUrl) return null;
      const { data } = await sb.auth.getSession();
      if (!data || !data.session) return null;
      const res = await fetch(cfg.opsUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'portal_today', token: data.session.access_token, apikey: cfg.supabaseAnonKey }) });
      const j = await res.json();
      if (!j || !j.ok || !Array.isArray(j.cards)) fail((j && j.error) || '読めませんでした');
      return j;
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
      if (!cloud || !cfg.opsUrl) return null;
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
