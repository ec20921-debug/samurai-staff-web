// =============================================================
// 現場スタッフ用の画面（タブ3つ）
//   ① 休みの申請 … 自分の申請と結果だけ見られる
//   ② 自分のこと … 時間のあるときに、名前・誕生日・出身・家族などを入れて送る（自己申告）
//      送った内容は「確認待ち」で保存され、日本メンバーが確認して名鑑に反映する
//   ③ 使い方 … アプリの説明動画を開く（2026-12-19 Daisuke「分からなくなったら説明動画を見れば分かるように」）
//      リンクは portal_links（roles に staff が入った行）から読む。画面のファイルには書かない。何の動画かは metric の合言葉（guide_◯◯）で決める
// - 名鑑（ほかの人のカルテ）は見られない
// - 文言は クメール語／英語／日本語。クメール語は Panha 校閲済み（i18n/km.json・km_me.json と各 review.md）
// =============================================================
(function () {
  'use strict';
  const EN = {
    hello: 'Hello, {name}', request_title: 'Request a day off', from: 'From', to: 'To', type: 'Type',
    type_dayoff: 'Day off', type_sick: 'Sick', type_family: 'Family matter', type_other: 'Other',
    part: 'How long', part_full: 'Full day', part_am: 'Morning off', part_pm: 'Afternoon off',
    reason: 'Reason (optional)', send: 'Send request', sent_ok: 'Request sent. Please wait for approval.',
    need_dates: 'Please choose the dates.', bad_range: 'The end date is before the start date.',
    my_requests: 'Your requests', none_yet: 'No requests yet.', st_pending: 'Waiting', st_approved: 'Approved',
    st_rejected: 'Not approved', st_cancelled: 'Cancelled', cancel_req: 'Cancel this request', days: '{n} days',
    admin_note: 'Note from the Japan team', urgent_tip: 'If it is urgent, please also tell your leader on Telegram.',
    login_help: 'If you cannot sign in, or you signed out, please ask Mr. Suzuki.', signout_confirm: 'Sign out? To sign in again, you need to ask Mr. Suzuki.',
    signout: 'Sign out', signin: 'Sign in', login_id: 'Login ID', password: 'Password', login_failed: 'Login failed. Check your ID and password.',
    load_error: 'Could not load your information. Please check your internet and try again.', retry: 'Try again',
    send_error: 'It may not have been sent. Please check your internet and press "{btn}" again.',
    dup_leave: 'You already have a request for the day you chose. Please check "Your requests" below.',
    range_limit: 'One request can be up to 60 days, within one year from today.',
    cancel_error: 'Could not cancel. Please check the latest status below and try again.',
    approved_tip: 'To cancel an approved day off, please tell your leader.', loading_wait: 'Sending… please wait.',
    // 自分のこと
    tab_leave: 'Day off', tab_me: 'About me', me_title: 'Tell us about yourself',
    me_lead: 'Fill in what you can, when you have time. You can send it again later.',
    f_name_km: 'Your name in Khmer', f_name_en: 'Your name in English (as on your ID card)', f_birthday: 'Date of birth',
    f_year: 'Year', f_month: 'Month', f_day: 'Day', f_province: 'Province you were born in', f_hometown: 'Village, commune, district',
    f_phone: 'Phone number', f_family: 'Your family', f_family_tip: 'Add your wife or husband, children and parents. Birthday is optional.',
    f_relation: 'Relationship', rel_wife: 'Wife', rel_husband: 'Husband', rel_son: 'Son', rel_daughter: 'Daughter', rel_father: 'Father',
    rel_mother: 'Mother', rel_sibling: 'Brother or sister', rel_grand: 'Grandparent', rel_other: 'Other', f_fname: 'Name',
    f_add_family: '+ Add a family member', f_remove: 'Remove', f_likes: 'What do you like? (hobbies, food, sports)',
    f_dream: 'Your dream, or what you want to do in the future', f_school: 'Schools you went to', f_jobs: 'Jobs before Samurai Motors',
    f_emergency: 'Emergency contact', f_em_name: 'Name', f_em_rel: 'Relationship', f_em_phone: 'Phone', optional: '(optional)',
    send_me: 'Send', me_sent: 'Thank you! The Japan team will check it.', me_last: 'Last sent: {date}',
    me_st_pending: 'Waiting for check', me_st_applied: 'Added to your profile', me_st_dismissed: 'Checked',
    me_empty: 'Please fill in at least one item.',
    rel_brother_older: 'Older brother', rel_sister_older: 'Older sister', rel_brother_younger: 'Younger brother', rel_sister_younger: 'Younger sister',
    f_fnote: 'What they do (job or school)', f_home_loc: 'Where you live now', f_village_loc: "Your family's home (village)",
    btn_here: 'Use my location now', btn_here_tip: 'Press this when you are at that place.', f_maplink: 'Or paste a Google Maps link',
    loc_saved: 'Location saved', loc_denied: 'Could not get your location. Please allow location, or paste a link.', loc_open: 'Open the map', loc_clear: 'Clear',
    // 使い方の動画
    tab_guide: 'How to', guide_title: 'How to use the apps (videos)', guide_lead: 'If you are not sure what to do, tap the video you need.',
    guide_empty: 'There are no videos now.', guide_error: 'Could not load the list. Please try again where you have internet.',
    g_fieldjob: 'Car jobs (FIELD)', g_fieldjob_n: 'Photos, work time, payment, referred customers',
    g_field: 'Attendance, expenses, stock (FIELD)', g_field_n: 'Clock in and out, receipts, counting stock',
    g_scout: 'Shop visits (SCOUT)', g_scout_n: 'How to record a shop visit',
    g_osouji: 'Morning cleaning', g_osouji_n: 'How to do your turn and send photos',
    g_nihongo: 'Japanese study (NIHONGO)', g_nihongo_n: 'How to study every day',
    g_nyumon: 'Learn the job (NYUMON)', g_nyumon_n: 'Study the steps of our work',
    g_dojo: 'Learn the skills (DOJO)', g_dojo_n: 'Study technical knowledge',
    g_staff: 'This app (STAFF)', g_staff_n: 'Day off requests and about me',
    g_map: 'All our apps (1 page, PDF)', g_map_n: 'Which app to use for what'
  };
  // 日本語（ロン君など日本語が分かるスタッフ向け・やさしい言い方）
  const JA = {
    login_help: 'ログインできないとき・ログアウトしてしまったときは、鈴木に聞いてください。', signout_confirm: 'ログアウトしますか？ もう一度入るには、鈴木に聞く必要があります。',
    signin: 'ログイン', login_id: 'ログインID', password: 'パスワード', login_failed: 'ログインできません。IDとパスワードを確かめてください。',
    hello: 'こんにちは、{name}さん', request_title: '休みを申請する', from: '開始日', to: '終了日', type: '種類',
    type_dayoff: '休み', type_sick: '病気', type_family: '家族の用事', type_other: 'その他',
    part: '休む長さ', part_full: '1日休み', part_am: '午前休', part_pm: '午後休',
    reason: '理由（書かなくてもOK）', send: '申請を送る', sent_ok: '送りました。承認を待ってください。',
    need_dates: '日付を選んでください。', bad_range: '終了日が開始日より前になっています。',
    my_requests: 'あなたの申請', none_yet: 'まだ申請はありません。', st_pending: '承認待ち', st_approved: '承認されました',
    st_rejected: '承認されませんでした', st_cancelled: '取り消し', cancel_req: 'この申請を取り消す', days: '{n}日',
    admin_note: '日本チームからのメモ', urgent_tip: '急ぐときは、Telegram でリーダーにも伝えてください。',
    signout: 'ログアウト',
    load_error: '読み込めませんでした。インターネットを確かめて、もう一度お試しください。', retry: 'もう一度',
    send_error: '送れていないかもしれません。インターネットを確かめて、「{btn}」をもう一度押してください。',
    dup_leave: '選んだ日の申請はもう出ています。下の「あなたの申請」を見てください。',
    range_limit: '1回の申請は60日まで、今日から1年以内の日にしてください。',
    cancel_error: '取り消せませんでした。下の今の状態を見て、もう一度お試しください。',
    approved_tip: '承認された休みを取り消したいときは、リーダーに伝えてください。', loading_wait: '送っています。お待ちください。',
    tab_leave: '休みの申請', tab_me: '自分のこと', me_title: 'あなたのことを教えてください',
    me_lead: '時間のあるときに、分かるところだけ入れてください。あとでまた送れます。',
    f_name_km: 'クメール語での名前', f_name_en: '英語での名前（IDカードと同じ）', f_birthday: '生年月日',
    f_year: '年', f_month: '月', f_day: '日', f_province: '生まれた州', f_hometown: '村・区・郡',
    f_phone: '電話番号', f_family: '家族', f_family_tip: '妻・夫、子ども、両親を足してください。誕生日はなくても大丈夫です。',
    f_relation: '続柄', rel_wife: '妻', rel_husband: '夫', rel_son: '息子', rel_daughter: '娘', rel_father: '父',
    rel_mother: '母', rel_sibling: '兄弟姉妹', rel_grand: '祖父母', rel_other: 'その他', f_fname: '名前',
    f_add_family: '＋ 家族を足す', f_remove: '消す', f_likes: '好きなもの（趣味・食べ物・スポーツ）',
    f_dream: '夢・これからしたいこと', f_school: '通った学校', f_jobs: 'サムライモーターズの前の仕事',
    f_emergency: '緊急連絡先', f_em_name: '名前', f_em_rel: '続柄', f_em_phone: '電話', optional: '（任意）',
    send_me: '送る', me_sent: 'ありがとうございます。日本チームが確認します。', me_last: '前回送った日: {date}',
    me_st_pending: '確認待ち', me_st_applied: '登録されました', me_st_dismissed: '確認済み',
    me_empty: '1つ以上入れてください。',
    rel_brother_older: '兄', rel_sister_older: '姉', rel_brother_younger: '弟', rel_sister_younger: '妹',
    f_fnote: '何をしているか（仕事・学校）', f_home_loc: '今住んでいるところ', f_village_loc: '実家（村）',
    btn_here: '今いる場所を使う', btn_here_tip: 'その場所にいるときに押してください。', f_maplink: 'または Google マップのリンクを貼る',
    loc_saved: '場所を入れました', loc_denied: '場所を取れませんでした。位置情報を許可するか、リンクを貼ってください。', loc_open: '地図を開く', loc_clear: '消す',
    tab_guide: '使い方', guide_title: 'アプリの使い方（動画）', guide_lead: '分からなくなったら、見たい動画を押してください。',
    guide_empty: '今は動画がありません。', guide_error: '動画の一覧を読めませんでした。電波のある所で、もう一度開いてください。',
    g_fieldjob: '車の作業（FIELD）', g_fieldjob_n: '写真・作業の時間・支払い・紹介のお客さん',
    g_field: '出勤・経費・在庫（FIELD）', g_field_n: '出勤と退勤・レシート・在庫を数える',
    g_scout: 'お店の営業（SCOUT）', g_scout_n: 'お店に行った記録の入れ方',
    g_osouji: '朝のおそうじ', g_osouji_n: '当番のやり方・写真の送り方',
    g_nihongo: '日本語の勉強（NIHONGO）', g_nihongo_n: '毎日の勉強のしかた',
    g_nyumon: '仕事を覚える（NYUMON）', g_nyumon_n: '仕事の流れの勉強',
    g_dojo: '技術を覚える（DOJO）', g_dojo_n: '技術の知識の勉強',
    g_staff: 'このアプリ（STAFF）', g_staff_n: '休みの申請・自分のこと',
    g_map: 'アプリの一覧（1枚・PDF）', g_map_n: 'どのアプリを何に使うか'
  };
  let KM = {};
  const LANGS = [['km', 'ខ្មែរ'], ['en', 'English'], ['ja', '日本語']];
  const LANG_KEY = 'smStaff.lang';
  let LANG = (() => { try { return localStorage.getItem(LANG_KEY) || 'km'; } catch (e) { return 'km'; } })();
  let TAB = 'leave';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (_, k) => (vars && k in vars ? vars[k] : `{${k}}`));
  // 選んだ言語で1つだけ出す（クメール語が無いキーは英語で出す）
  const word = (key) => (LANG === 'km' ? KM[key] : LANG === 'ja' ? JA[key] : EN[key]) || EN[key] || key;
  const Tplain = (key, vars) => fill(word(key), vars);
  const T = (key, vars) => `<span class="${LANG === 'km' ? 'km' : ''}">${esc(Tplain(key, vars))}</span>`;
  function setLang(l) { LANG = l; try { localStorage.setItem(LANG_KEY, l); } catch (e) { /* 無視 */ } document.documentElement.lang = l; }
  const langSwitch = () => `<div class="seg lang-switch" role="group" aria-label="Language">${LANGS.map(([k, l]) => `<button type="button" data-lang-set="${k}" lang="${k}" aria-pressed="${LANG === k}" class="${LANG === k ? 'on' : ''} ${k === 'km' ? 'km' : ''}">${l}</button>`).join('')}</div>`;
  function bindLangSwitch(root, rerender) {
    root.querySelectorAll('[data-lang-set]').forEach((b) => b.addEventListener('click', () => { setLang(b.dataset.langSet); rerender(); }));
  }
  // 送った日（見ている端末の日付で）
  const localDay = (iso) => { const x = new Date(iso); return isNaN(x) ? String(iso || '').slice(0, 10) : `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  // 日付の見せ方。英語と日本語はブラウザの決まった書き方、クメール語は月の名前を足さずに数字だけ（日/月/年）
  const dayFmt = (l) => new Intl.DateTimeFormat(l === 'ja' ? 'ja-JP' : 'en-GB', { year: 'numeric', month: l === 'ja' ? 'long' : 'short', day: 'numeric' });
  function fmtDay(a, b) {
    const p = [a, b || a].map((v) => /^(\d{4})-(\d{2})-(\d{2})/.exec(v || ''));
    if (!p[0] || !p[1]) return [a, b].filter(Boolean).join(' – ');
    const num = (m) => `${+m[3]}/${+m[2]}/${m[1]}`, dt = (m) => new Date(+m[1], m[2] - 1, +m[3]);
    if (LANG === 'km') return p[0][0] === p[1][0] ? num(p[0]) : `${num(p[0])} – ${num(p[1])}`;
    const f = dayFmt(LANG), from = f.format(dt(p[0])), to = f.format(dt(p[1]));
    if (from === to) return from;
    if (LANG === 'ja') return `${from}〜${p[0][1] !== p[1][1] ? to : p[0][2] !== p[1][2] ? to.replace(/^.*年/, '') : to.replace(/^.*月/, '')}`; // 同じ年・同じ月は、くり返さない
    return f.formatRange ? f.formatRange(dt(p[0]), dt(p[1])) : `${from} – ${to}`;
  }
  const KINDS = ['dayoff', 'sick', 'family', 'other'];
  const PARTS = ['full', 'am', 'pm'];   // 1日休み／午前休／午後休（2026-12-19）。午前休・午後休は1日だけ
  const RELS = ['wife', 'husband', 'son', 'daughter', 'father', 'mother', 'brother_older', 'sister_older', 'brother_younger', 'sister_younger', 'grand', 'other'];
  // 場所（今の住まい・実家）。座標があれば Google マップで開ける
  const mapUrl = (loc) => loc && loc.lat != null ? `https://www.google.com/maps?q=${loc.lat},${loc.lng}` : (loc && loc.url) || '';
  function locBlock(key, titleKey, loc) {
    const u = mapUrl(loc);
    return `<div class="s-loc"><h3 class="s-h3">${T(titleKey)} <small>${T('optional')}</small></h3>
      ${u ? `<div class="s-loc-ok">${icon('checkc')}<b>${T('loc_saved')}</b><a class="s-lk" href="${esc(u)}" target="_blank" rel="noopener">${T('loc_open')}</a><button type="button" class="s-lk" data-locclear="${key}">${T('loc_clear')}</button></div>` : ''}
      <button type="button" class="btn btn-block" data-here="${key}">${icon('pin')}${T('btn_here')}</button>
      <p class="s-tip">${T('btn_here_tip')}</p>
      <label class="field"><span>${T('f_maplink')}</span><input data-loclink="${key}" value="${esc(loc && loc.url && loc.lat == null ? loc.url : '')}" placeholder="https://maps.app.goo.gl/..." inputmode="url"></label></div>`;
  }
  const PROVINCES = ['Phnom Penh', 'Kandal', 'Kampong Cham', 'Tbong Khmum', 'Takeo', 'Prey Veng', 'Svay Rieng', 'Kampong Speu',
    'Kampong Chhnang', 'Kampong Thom', 'Kampot', 'Kep', 'Sihanoukville', 'Koh Kong', 'Siem Reap', 'Battambang', 'Banteay Meanchey',
    'Pursat', 'Pailin', 'Oddar Meanchey', 'Preah Vihear', 'Stung Treng', 'Kratie', 'Mondulkiri', 'Ratanakiri'];
  const days = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000) + 1;

  async function loadKm() {
    const get = async (f) => { try { const r = await fetch(f, { cache: 'no-cache' }); return r.ok ? await r.json() : {}; } catch (e) { return {}; } };
    KM = Object.assign({}, await get('i18n/km.json'), await get('i18n/km_me.json'), await get('i18n/km_guide.json'));
  }

  // 生年月日の「年・月・日」（年だけでもよい）
  function bdPick(name, val, minYear) {
    const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(val || '');
    const y = m ? +m[1] : '', mo = m && m[2] ? +m[2] : '', d = m && m[3] ? +m[3] : '';
    const now = new Date().getFullYear(); const ys = []; for (let i = now; i >= minYear; i--) ys.push(i);
    const sel = (part, list, cur, key) => `<select data-bd="${name}" data-part="${part}" aria-label="${esc(Tplain(key))}"><option value="">${esc(Tplain(key))}</option>${list.map((v) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${v}</option>`).join('')}</select>`;
    return `<span class="bd-pick">${sel('y', ys, y, 'f_year')}${sel('m', Array.from({ length: 12 }, (_, i) => i + 1), mo, 'f_month')}${sel('d', Array.from({ length: 31 }, (_, i) => i + 1), d, 'f_day')}</span>`;
  }
  function bdRead(root, name) {
    const v = (p) => (root.querySelector(`[data-bd="${name}"][data-part="${p}"]`) || {}).value || '';
    const y = v('y'), m = v('m'), d = v('d'); const p2 = (n) => String(n).padStart(2, '0');
    if (!y) return ''; if (!m) return y; return d ? `${y}-${p2(m)}-${p2(d)}` : `${y}-${p2(m)}`;
  }

  // ---------- 画面 ----------
  async function render(me, root, onSignOut) {
    if (!Object.keys(KM).length) await loadKm();
    if (!root.firstElementChild) window.scrollTo(0, 0); // ログイン画面で下へ動かしたまま入っても、上から見せる
    // 上＝黒い枠に印と言語／下＝メニュー3つ（広い画面では上の枠のすぐ下）／ログアウトはいちばん下
    const tabs = [['leave', 'leave'], ['me', 'roster'], ['guide', 'play']];
    root.innerHTML = `
      <div class="s-page ${LANG === 'km' ? 'is-km' : ''}" lang="${LANG}">
        <header class="s-top"><div><img src="assets/logo-mark.jpg" alt="">${langSwitch()}</div></header>
        <nav class="s-tabs">${tabs.map(([k, ic]) => `<button type="button" data-stab="${k}" class="${TAB === k ? 'on' : ''}" ${TAB === k ? 'aria-current="page"' : ''}>${icon(ic)}${T('tab_' + k)}</button>`).join('')}</nav>
        <main class="staff-wrap">
          <p class="staff-hello">${T('hello', { name: me.displayName })}</p>
          <div id="sBody"></div>
          <button type="button" class="s-out" id="sOut">${icon('logout')}${T('signout')}</button>
        </main>
      </div>`;
    // 2026-12-09 Daisuke「ログインは一度入ったらそのままで。ログアウトしてしまったときは鈴木に聞いて」→ うっかり押しても出ないよう確かめる
    root.querySelector('#sOut').addEventListener('click', () => { if (window.confirm(Tplain('signout_confirm'))) onSignOut(); });
    bindLangSwitch(root, () => render(me, root, onSignOut));
    root.querySelectorAll('[data-stab]').forEach((b) => b.addEventListener('click', () => { TAB = b.dataset.stab; window.scrollTo(0, 0); render(me, root, onSignOut); }));
    const body = root.querySelector('#sBody');
    if (TAB === 'me') await renderMe(me, body); else if (TAB === 'guide') await renderGuide(body); else await renderLeave(me, body);
  }

  // ③ 使い方（アプリの説明動画）
  async function renderGuide(root) {
    let rows = null;
    try { rows = (await Store.listStaffGuides()).filter((r) => /^https:\/\//.test(r.url)); } catch (e) { rows = null; }
    if (!root.isConnected) return; // 読んでいる間に別のタブへ移った
    const tile = (r) => {
      const k = String(r.metric || '').replace(/^guide_/, 'g_');
      const known = k in EN; // 合言葉を知らない新しい行は、表に書いた名前をそのまま出す
      return `<a class="s-guide" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">
        <span class="s-guide-i">${icon(iconOf(r.icon || '🎬'))}</span>
        <span class="s-guide-t"><b>${known ? T(k) : esc(r.title)}</b><small>${known ? T(k + '_n') : esc(r.note || '')}</small></span>
        <span class="s-guide-go">${icon('out', 'go')}</span></a>`;
    };
    root.innerHTML = ui.pageHead(Tplain('guide_title'), Tplain('guide_lead'))
      + (rows === null ? `<p class="s-msg">${T('guide_error')}</p>` : rows.length ? `<section class="card s-list">${rows.map(tile).join('')}</section>` : ui.empty('play', Tplain('guide_empty')));
  }

  // 読めなかった時の画面。「まだ申請はありません」と出すと、出していないと思ってもう一度申請してしまう（2026-12-19）
  //   sent=true は「送信はできたが、そのあとの一覧が読めなかった」時
  function renderLoadError(root, again, sentKey) {
    root.innerHTML = `<section class="s-ng">${sentKey ? `<p class="s-msg ok">${T(sentKey)}</p>` : ''}
      <p class="s-msg">${T('load_error')}</p><button type="button" class="btn btn-gold btn-block" data-retry>${T('retry')}</button></section>`;
    root.querySelector('[data-retry]').addEventListener('click', (e) => { e.currentTarget.disabled = true; again(); });
  }
  // 同じ日の申請がもう出ているか（午前休と午後休を1つずつ、は出せる。DB 側の決まり leave_on_insert と同じ）
  const isHalf = (p) => p === 'am' || p === 'pm';
  const overlaps = (r, q) => (r.status === 'pending' || r.status === 'approved') && r.start_date <= q.end_date && r.end_date >= q.start_date
    && !(isHalf(r.part) && isHalf(q.part) && r.part !== q.part);

  // ① 休みの申請
  async function renderLeave(me, root, sentKey) {
    let list = [];
    try { list = await Store.listLeave(me.staffId); } catch (e) { renderLoadError(root, () => renderLeave(me, root), sentKey); return; }
    const today = new Date(); const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const ST = { pending: 'badge-warn', approved: 'badge-ok' };
    const pick = (name, prefix, keys) => `<div class="kind-btns ${keys.length === 3 ? 'three' : ''}">${keys.map((k, i) => `<label class="kind"><input type="radio" name="${name}" value="${k}" ${i === 0 ? 'checked' : ''}>${T(prefix + k)}</label>`).join('')}</div>`;
    root.innerHTML = `${ui.pageHead(Tplain('request_title'))}
        <section class="card card-pad">
          <form id="leaveForm" autocomplete="off">
            <div class="s-row">
              <label class="field"><span>${T('from')}</span><input type="date" id="lFrom" min="${ymd(today)}"></label>
              <label class="field"><span>${T('to')}</span><input type="date" id="lTo" min="${ymd(today)}"></label>
            </div>
            <div class="field"><span>${T('part')}</span>${pick('lPart', 'part_', PARTS)}</div>
            <div class="field"><span>${T('type')}</span>${pick('lKind', 'type_', KINDS)}</div>
            <label class="field"><span>${T('reason')}</span><textarea id="lReason" maxlength="300"></textarea></label>
            <p class="s-msg" id="lMsg" role="status" hidden></p>
            <button class="btn btn-gold btn-block" type="submit">${T('send')}</button>
            <p class="s-tip">${T('urgent_tip')}</p>
          </form>
        </section>
        <h2 class="s-h2">${T('my_requests')}</h2>
        ${list.length ? `<section class="card s-list">${list.map((r) => `
            <div class="s-req st-${esc(r.status)}">
              <div class="s-req-top">
                <b>${esc(fmtDay(r.start_date, r.end_date))}</b>
                <span class="badge ${ST[r.status] || 'badge-mute'}">${T('st_' + r.status)}</span>
              </div>
              <div class="s-req-sub">${T('type_' + r.kind)} ・ ${r.part === 'am' || r.part === 'pm' ? T('part_' + r.part) : T('days', { n: days(r.start_date, r.end_date) }).replace('>1 days<', '>1 day<')}</div>
              ${r.reason ? `<div class="s-req-sub">${esc(r.reason)}</div>` : ''}
              ${r.admin_note ? `<div class="s-note"><small>${T('admin_note')}</small>${esc(r.admin_note)}</div>` : ''}
              ${r.status === 'pending' ? `<button type="button" class="btn btn-sm" data-cancel="${esc(r.id)}">${T('cancel_req')}</button>` : ''}
              ${r.status === 'approved' && r.end_date >= ymd(today) ? `<div class="s-req-sub">${T('approved_tip')}</div>` : ''}
            </div>`).join('')}</section>` : ui.empty('leave', Tplain('none_yet'))}`;
    // 承認待ちで、出してから24時間以内の申請は、管理グループへの知らせがまだなら送り直す（電波が悪くて届かなかった時のため）
    list.filter((r) => r.status === 'pending' && r.created_at && Date.now() - Date.parse(r.created_at) < 24 * 3600 * 1000).slice(0, 3).forEach((r) => leaveNotify(r.id));
    root.querySelectorAll('[data-cancel]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm(Tplain('cancel_req') + '?')) return;
      const id = isNaN(+b.dataset.cancel) ? b.dataset.cancel : +b.dataset.cancel;
      b.disabled = true; let ng = false;
      try { await Store.updateLeave(id, { status: 'cancelled' }); } catch (e) { ng = true; }
      await renderLeave(me, root);
      const m = root.querySelector('#lMsg'); if (ng && m) { m.innerHTML = T('cancel_error'); m.hidden = false; m.scrollIntoView({ block: 'center' }); }
    }));
    // 午前休・午後休は1日だけ: 終了日を開始日にそろえて、選べなくする
    const partOf = () => { const v = (root.querySelector('input[name=lPart]:checked') || {}).value; return PARTS.indexOf(v) !== -1 ? v : 'full'; };
    const syncPart = () => { const half = partOf() !== 'full'; const t = root.querySelector('#lTo'); if (half) t.value = root.querySelector('#lFrom').value; t.disabled = half; };
    root.querySelectorAll('input[name=lPart]').forEach((el) => el.addEventListener('change', syncPart));
    root.querySelector('#lFrom').addEventListener('change', syncPart);
    root.querySelector('#lFrom').addEventListener('change', () => { const f = root.querySelector('#lFrom').value; if (f) root.querySelector('#lTo').min = f; });   // 終了日は開始日より前を選べない
    root.querySelector('#leaveForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = root.querySelector('#lMsg');
      const part = partOf();
      const from = root.querySelector('#lFrom').value; const to = part !== 'full' ? from : (root.querySelector('#lTo').value || from);
      const show = (key, vars) => { msg.classList.remove('ok'); msg.innerHTML = T(key, vars); msg.hidden = false; };
      if (!from) return show('need_dates');
      if (to < from) return show('bad_range');
      const kind = (root.querySelector('input[name=lKind]:checked') || {}).value || 'dayoff';
      const req = { staff_id: me.staffId, start_date: from, end_date: to, kind, part, reason: root.querySelector('#lReason').value.trim() };
      const limit = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 364);
      if (days(from, to) > 60 || from > ymd(limit)) return show('range_limit');
      if (list.some((r) => overlaps(r, req))) return show('dup_leave');
      const btn = root.querySelector('#leaveForm button[type=submit]');
      if (btn.disabled) return; btn.disabled = true; // 二重送信を防ぐ
      show('loading_wait');
      try {
        const newId = await Store.createLeave(req);
        leaveNotify(newId);   // 管理グループへ知らせる（待たない。届かなかった分は、次にこの画面を開いた時にもう一度）
      } catch (err) {
        const why = String((err && err.message) || '');
        // 届いたのに返事だけ切れた時がある → 一覧を読み直して、入っていれば送れたことにする
        let now = null; try { now = await Store.listLeave(me.staffId); } catch (e2) { now = null; }
        const got = now && now.find((r) => r.status === 'pending' && r.start_date === from && r.end_date === to && r.kind === kind && (r.part || 'full') === part && (r.reason || '') === req.reason && !list.some((x) => String(x.id) === String(r.id)));
        if (!got) {
          if (now) list = now;
          btn.disabled = false;
          return show(/overlapping/.test(why) ? 'dup_leave' : /invalid date range|check constraint/.test(why) ? 'range_limit' : 'send_error', { btn: Tplain('send') });
        }
        leaveNotify(got.id);
      }
      await renderLeave(me, root, 'sent_ok');
      const m2 = root.querySelector('#lMsg'); if (m2) { m2.innerHTML = T('sent_ok'); m2.hidden = false; m2.classList.add('ok'); }
    });
  }

  // 休暇申請を管理グループへ知らせる。届いた番号は端末に覚えて、同じ申請で何度も窓口を呼ばない
  const LEAVE_NOTIFIED_KEY = 'smStaff.leaveNotified.v1';
  const leaveNotifying = new Set();
  function leaveNotify(id) {
    if (id === null || id === undefined) return;
    const key = String(id);
    let done = [];
    try { done = JSON.parse(localStorage.getItem(LEAVE_NOTIFIED_KEY) || '[]'); } catch (e) { done = []; }
    if (!Array.isArray(done)) done = [];
    if (done.indexOf(key) !== -1 || leaveNotifying.has(key)) return;
    leaveNotifying.add(key);
    Store.notifyLeave(id).then((ok) => {
      leaveNotifying.delete(key);
      if (!ok) return;
      done.push(key);
      try { localStorage.setItem(LEAVE_NOTIFIED_KEY, JSON.stringify(done.slice(-30))); } catch (e) { /* 覚えられなくても動く */ }
    }).catch(() => { leaveNotifying.delete(key); });
  }

  // 2つの申告の中身が同じか（項目の並び順・空の項目・家族の空行のちがいは無視する）
  function reportKey(v) {
    if (Array.isArray(v)) return '[' + v.map(reportKey).filter((x) => x !== '{}' && x !== '""').join(',') + ']';
    if (v && typeof v === 'object') {
      return '{' + Object.keys(v).sort().map((k) => [k, reportKey(v[k])]).filter(([, x]) => x !== '""' && x !== '{}' && x !== '[]' && x !== 'null').map(([k, x]) => JSON.stringify(k) + ':' + x).join(',') + '}';
    }
    return v === undefined || v === null ? 'null' : JSON.stringify(typeof v === 'string' ? v.trim() : v);
  }
  function sameReport(a, b) { return reportKey(a || {}) === reportKey(b || {}); }

  // ② 自分のこと（前回送った内容があれば、それを入れた状態で開く）
  let meDraft = null, meDraftOf = null; // だれの書きかけか
  async function renderMe(me, root, sentKey) {
    let reports = [];
    try { reports = await Store.listSelfReports(me.staffId); } catch (e) { renderLoadError(root, () => renderMe(me, root), sentKey); return; }   // 書きかけ（meDraft）は残す
    if (!root.isConnected) return; // 読んでいる間に別のタブへ移った・ログアウトした
    if (meDraftOf !== me.staffId) { meDraft = null; meDraftOf = me.staffId; }
    const last = reports[0];
    if (!meDraft) meDraft = JSON.parse(JSON.stringify((last && last.data) || {}));
    const d = meDraft; d.family = d.family || []; d.emergency = d.emergency || {};
    const opt = `<small>${T('optional')}</small>`;
    const txt = (key, field, extra = '') => `<label class="field"><span>${T(key)} ${extra}</span><input data-f="${field}" value="${esc(d[field] || '')}" maxlength="200"></label>`;
    const area = (key, field) => `<label class="field"><span>${T(key)} ${opt}</span><textarea data-f="${field}" maxlength="500">${esc(d[field] || '')}</textarea></label>`;
    root.innerHTML = `${ui.pageHead(Tplain('me_title'), Tplain('me_lead'))}
        ${last ? `<p class="s-last">${last.status === 'pending' ? icon('clock') : icon('checkc', 'is-ok')}<span>${T('me_last', { date: fmtDay(localDay(last.created_at)) })} ・ <b>${T('me_st_' + last.status)}</b></span></p>` : ''}
        <form id="meForm" autocomplete="off">
          <section class="card card-pad">
            ${txt('f_name_km', 'nameKm')}
            ${txt('f_name_en', 'nameEn')}
            <div class="field"><span>${T('f_birthday')}</span>${bdPick('me', d.birthday, 1950)}</div>
            <label class="field"><span>${T('f_province')}</span><select data-f="birthplace"><option value="">—</option>${PROVINCES.map((p) => `<option ${d.birthplace === p ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
            ${txt('f_hometown', 'hometown')}
            ${txt('f_phone', 'phone', opt)}
          </section>
          <section class="card s-list">
            ${locBlock('homeLoc', 'f_home_loc', d.homeLoc)}
            ${locBlock('villageLoc', 'f_village_loc', d.villageLoc)}
          </section>

          <h2 class="s-h2">${T('f_family')}</h2>
          <p class="s-tip">${T('f_family_tip')}</p>
          <section class="card s-list">
            <div id="famRows">${d.family.map((f, i) => `
            <div class="s-fam">
              <div class="s-row">
                <label class="field"><span>${T('f_relation')}</span><select data-fam="${i}" data-c="relation"><option value="">—</option>${RELS.map((r) => `<option value="${r}" ${f.relation === r ? 'selected' : ''}>${esc(Tplain('rel_' + r))}</option>`).join('')}</select></label>
                <label class="field"><span>${T('f_fname')}</span><input data-fam="${i}" data-c="name" value="${esc(f.name || '')}" maxlength="100"></label>
              </div>
              <div class="field"><span>${T('f_birthday')} ${opt}</span>${bdPick('fam' + i, f.birthday, 1930)}</div>
              <label class="field"><span>${T('f_fnote')} ${opt}</span><input data-fam="${i}" data-c="note" value="${esc(f.note || '')}" maxlength="100"></label>
              <button type="button" class="s-lk" data-famdel="${i}">${icon('trash')}${T('f_remove')}</button>
            </div>`).join('')}</div>
            <div class="s-add"><button type="button" class="btn btn-block" id="famAdd">${T('f_add_family')}</button></div>
          </section>

          <h2 class="s-h2">${T('f_emergency')} ${opt}</h2>
          <section class="card card-pad">
            <div class="s-row">
              <label class="field"><span>${T('f_em_name')}</span><input data-em="name" value="${esc(d.emergency.name || '')}" maxlength="100"></label>
              <label class="field"><span>${T('f_em_rel')}</span><input data-em="relation" value="${esc(d.emergency.relation || '')}" maxlength="50"></label>
            </div>
            <label class="field"><span>${T('f_em_phone')}</span><input data-em="phone" value="${esc(d.emergency.phone || '')}" maxlength="50"></label>
          </section>

          <section class="card card-pad">
            ${area('f_likes', 'likes')}
            ${area('f_dream', 'dream')}
            ${area('f_school', 'school')}
            ${area('f_jobs', 'jobs')}
          </section>
          <p class="s-msg" id="meMsg" role="status" hidden></p>
          <button class="btn btn-gold btn-block" type="submit">${T('send_me')}</button>
        </form>`;

    const form = root.querySelector('#meForm');
    // 入力をそのつど下書きに入れる（家族の行を足しても消えないように）
    const sync = () => {
      form.querySelectorAll('[data-f]').forEach((el) => { d[el.dataset.f] = el.value.trim(); });
      form.querySelectorAll('[data-em]').forEach((el) => { d.emergency[el.dataset.em] = el.value.trim(); });
      form.querySelectorAll('[data-fam]').forEach((el) => { d.family[+el.dataset.fam][el.dataset.c] = el.value.trim(); });
      d.birthday = bdRead(form, 'me');
      d.family.forEach((f, i) => { f.birthday = bdRead(form, 'fam' + i); });
      form.querySelectorAll('[data-loclink]').forEach((el) => { const v = el.value.trim(); if (v) d[el.dataset.loclink] = { url: v }; });
    };
    form.addEventListener('input', sync);
    form.addEventListener('change', sync);
    root.querySelectorAll('[data-here]').forEach((b) => b.addEventListener('click', () => {
      sync(); const key = b.dataset.here; const msg = root.querySelector('#meMsg');
      if (!navigator.geolocation) { msg.innerHTML = T('loc_denied'); msg.hidden = false; return; }
      b.disabled = true;
      navigator.geolocation.getCurrentPosition((pos) => {
        d[key] = { lat: +pos.coords.latitude.toFixed(6), lng: +pos.coords.longitude.toFixed(6), acc: Math.round(pos.coords.accuracy) };
        renderMe(me, root);
      }, () => { b.disabled = false; msg.innerHTML = T('loc_denied'); msg.hidden = false; }, { enableHighAccuracy: true, timeout: 15000 });
    }));
    root.querySelectorAll('[data-locclear]').forEach((b) => b.addEventListener('click', () => { sync(); delete d[b.dataset.locclear]; renderMe(me, root); }));
    root.querySelector('#famAdd').addEventListener('click', () => { sync(); d.family.push({ relation: '', name: '', birthday: '', note: '' }); renderMe(me, root); });
    root.querySelectorAll('[data-famdel]').forEach((b) => b.addEventListener('click', () => { sync(); d.family.splice(+b.dataset.famdel, 1); renderMe(me, root); }));
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); sync();
      const msg = root.querySelector('#meMsg');
      const clean = JSON.parse(JSON.stringify(d));
      clean.family = clean.family.filter((f) => f.relation || f.name || f.birthday);
      const filled = Object.entries(clean).some(([k, v]) => k === 'family' ? v.length : k === 'emergency' ? Object.values(v).some(Boolean) : !!v);
      if (!filled) { msg.innerHTML = T('me_empty'); msg.hidden = false; return; }
      const btn = form.querySelector('button[type=submit]'); if (btn.disabled) return; btn.disabled = true;
      // 2026-12-19: 前に送った内容とまったく同じなら、もう一度は送らない（電波が悪い時などに続けて押されて、同じ申告が7件できた）
      //   送ったあとの画面は前回の内容が入った状態で開くので、何も変えずに押した分はここで止まる。本人には「送りました」と出す
      //   日本側が「見送り」にした申告は別: 同じ内容でも送り直せる（送り直しが黙って消えないように）
      if (last && last.status !== 'dismissed' && sameReport(last.data, clean)) {
        btn.disabled = false; msg.innerHTML = T('me_sent'); msg.hidden = false; msg.classList.add('ok'); return;
      }
      msg.classList.remove('ok'); msg.innerHTML = T('loading_wait'); msg.hidden = false;
      try { await Store.createSelfReport(me.staffId, clean); } catch (err) {
        // 届いたのに返事だけ切れた時がある → 読み直して、新しい申告が入っていれば送れたことにする
        let now = null; try { now = await Store.listSelfReports(me.staffId); } catch (e2) { now = null; }
        const top = now && now[0];
        if (!(top && top.status === 'pending' && (!last || String(top.id) !== String(last.id)) && sameReport(top.data, clean))) {
          msg.innerHTML = T('send_error', { btn: Tplain('send_me') }); btn.disabled = false; return;
        }
      }
      meDraft = null; await renderMe(me, root, 'me_sent');
      const m2 = root.querySelector('#meMsg'); if (m2) { m2.innerHTML = T('me_sent'); m2.hidden = false; m2.classList.add('ok'); }
    });
  }

  // ログイン画面の文言も選んだ言語にする
  async function renderLogin(root) {
    if (!Object.keys(KM).length) await loadKm();
    const slot = root.querySelector('#loginLang');
    slot.innerHTML = langSwitch();
    const set = (sel, key) => { const el = root.querySelector(sel); if (el) { el.textContent = Tplain(key); el.classList.toggle('km', LANG === 'km'); } };
    set('#lblId', 'login_id'); set('#lblPw', 'password'); set('#loginSubmit', 'signin'); set('#loginHelp', 'login_help');
    bindLangSwitch(slot, () => renderLogin(root));
    const body = root.querySelector('#loginBody'); body.lang = LANG; body.classList.toggle('is-km', LANG === 'km');
    // パスワードを見る・隠す（目のボタン）。開いた時・送る時は、必ず隠した状態に戻す
    const pw = root.querySelector('#loginPw'), eye = root.querySelector('#loginEye');
    const show = (on) => { pw.type = on ? 'text' : 'password'; eye.innerHTML = icon(on ? 'eyeoff' : 'eye'); eye.setAttribute('aria-pressed', String(on)); };
    eye.setAttribute('aria-label', Tplain('password'));
    eye.onclick = () => { show(pw.type === 'password'); pw.focus(); };
    root.querySelector('#loginForm').onsubmit = () => show(false);
    show(false);
  }
  const loginFailedText = () => Tplain('login_failed');
  const reset = () => { meDraft = null; TAB = 'leave'; };

  window.StaffScreen = { render, renderLogin, loginFailedText, loadKm, reset, T, Tplain };
})();
