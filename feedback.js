// =============================================================
// 侍の要望チャット（段階1・AI なし）＋ 要望ボックス（管理者）— 2026-12-09
//   日本側（admin / exec / member）でログインしたときだけ、侍のボタンを出す（PC は左のメニューの下・スマホは上のバーの右）。
//   現場スタッフ（staff.js）の画面には出さない（app.js の enter() で staff のときは unmount）。
//   データ: Store.createFeedback / listMyFeedback / listAllFeedback / updateFeedback（表 public.feedback）
//   名鑑のスタッフのデータ（カルテ・面談メモ・給与など）には一切さわらない。
//
// 【あとで AI にするとき（段階3・まだ作らない）】
//   会話の進め方は「進行役（conductor）」1つにまとめてある。いまは台本どおりに聞く ScriptConductor。
//   進行役の約束: start(state) / answer(state, value) が { say: [侍のことば…], input: 入力の形 } を返す。
//     入力の形 = { kind: 'text', key, required, max, skip } / { kind: 'choice', key, options } / { kind: 'confirm' }
//   会話の記録は messages = [{ from: 'samurai' | 'me', text }]、答えは answers = { body, why, need }。
//   AI にするときは、同じ約束を守る AiConductor を作り、既存の Edge Function ai に action "feedback" を足して
//   { messages, page } だけを渡す（名鑑のスタッフデータは渡さない）。AI が answers を埋め終えたら
//   { kind: 'confirm' } を返す → 送る前の確認・送る処理（Store.createFeedback）は今のまま使える。
// =============================================================
(function () {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nl = (s) => esc(s).replace(/\n/g, '<br>');
  const AVATAR = 'assets/gokita-samurai.png';
  const NEED = { nice: 'あると便利', must: 'ないと困る' };
  const STATUS = { new: ['新しい', 'badge-warn'], considering: ['検討中', 'badge-mute'], doing: ['対応中', 'badge-mute'], done: ['できた', 'badge-ok'], wontdo: ['今回は見送り', 'badge-mute'] };
  const ROLE_LABEL = { admin: '管理者', exec: '経営', member: 'メンバー' };
  // 画面の名前は、左のメニューの文字をそのまま使う（メニューの名前を変えたら、ここも一緒に変わる）
  const SUB_PAGE = { edit: 'カルテの編集', interview: '面談' }; // メニューに無い画面
  const pageLabel = (h) => {
    const p = String(h || '').replace(/^#\/?/, '').split('/'); const k = p[0] || 'portal';
    if (k === 'staff' && p[1]) return 'スタッフのカルテ';
    const a = [...document.querySelectorAll('#nav a[data-nav]')].find((x) => x.dataset.nav === k);
    return SUB_PAGE[k] || (a && a.querySelector('span').textContent) || '（画面不明）';
  };
  const statusBadge = (s) => `<span class="badge ${(STATUS[s] || ['', 'badge-mute'])[1]}">${esc((STATUS[s] || [s])[0])}</span>`;
  const needBadge = (n) => `<span class="badge ${n === 'must' ? 'badge-alert' : 'badge-mute'}">${esc(NEED[n] || n)}</span>`;
  const fmt = (iso) => { try { return new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)); } catch (e) { return ''; } };
  const avatarImg = (cls) => `<span class="${cls} fb-ava"><img src="${AVATAR}" alt="" onerror="this.remove()"><span class="fb-ava-fb" aria-hidden="true">侍</span></span>`;
  function toast(msg) { const t = document.getElementById('toast'); if (!t) return; t.textContent = msg; t.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, 2600); }

  // ---------- 台本（段階1）。質問を足す・変えるときはここだけ ----------
  const SCRIPT = [
    { key: 'body', kind: 'text', ask: 'この画面、どこをもっと良くしたら使いやすいでござるか？', hint: '例: 一覧で名前を探しやすくしてほしい', required: true, max: 2000 },
    { key: 'why', kind: 'text', ask: 'それがあると、何がうれしいでござる？', hint: '任意です（飛ばせます）', required: false, max: 1000, skip: '飛ばす' },
    { key: 'need', kind: 'choice', ask: 'どれくらい欲しいでござる？', options: [{ value: 'nice', label: 'あると便利' }, { value: 'must', label: 'ないと困る' }] },
  ];
  const HELLO = '拙者、五木田の侍でござる。名鑑で「ここをもっとこうして」があれば、気軽に教えてくだされ。';
  const ScriptConductor = {
    start(st) { st.step = 0; return { say: [HELLO, SCRIPT[0].ask], input: SCRIPT[0] }; },
    answer(st, value) {
      const q = SCRIPT[st.step];
      if (q) st.answers[q.key] = value;
      st.step += 1;
      const n = SCRIPT[st.step];
      if (n) return { say: [n.ask], input: n };
      return { say: ['これで鈴木殿に送ってよいでござるか？'], input: { kind: 'confirm' } };
    },
  };
  const conductor = ScriptConductor; // AI にするときはここを差し替える

  // ---------- 書きかけを消さない（ログインIDごと・このブラウザだけ） ----------
  let ME = null, root = null, st = null;
  const key = () => `smStaff.fbChat.v1.${(ME && ME.loginId) || 'x'}`;
  const save = () => { try { const { mine, ...keep } = st; localStorage.setItem(key(), JSON.stringify(keep)); } catch (e) { /* 無視 */ } };
  const restore = () => { try { const v = JSON.parse(localStorage.getItem(key()) || 'null'); return v && Array.isArray(v.messages) ? v : null; } catch (e) { return null; } };
  const fresh = () => ({ open: false, view: 'chat', messages: [], answers: {}, step: 0, input: null, typed: '', sent: false });
  const currentPage = () => (ME && ME.role !== 'admin') ? '#/portal' : (location.hash || '#/portal'); // 経営・メンバーは入口だけ

  function begin() {
    st.messages = []; st.answers = {}; st.sent = false; st.typed = ''; st.page = currentPage();
    const r = conductor.start(st);
    r.say.forEach((t) => st.messages.push({ from: 'samurai', text: t }));
    st.input = r.input; save();
  }
  function reply(value, shown) {
    st.messages.push({ from: 'me', text: shown });
    const r = conductor.answer(st, value);
    r.say.forEach((t) => st.messages.push({ from: 'samurai', text: t }));
    st.input = r.input; st.typed = st.input && st.input.kind === 'text' ? (st.answers[st.input.key] || '') : '';
    save(); draw(true);
  }

  // ---------- 描く ----------
  function mount(me) {
    unmount();
    if (!me || !['admin', 'exec', 'member'].includes(me.role)) return; // 現場スタッフ・未ログインには出さない
    ME = me; st = restore() || fresh(); st.view = 'chat';
    root = document.createElement('div'); root.id = 'fbChat'; root.className = 'fb-root';
    document.body.appendChild(root);
    if (window.visualViewport) { window.visualViewport.addEventListener('resize', fitVV); window.visualViewport.addEventListener('scroll', fitVV); }
    draw(false);
  }
  function unmount() {
    if (root) root.remove();
    if (window.visualViewport) { window.visualViewport.removeEventListener('resize', fitVV); window.visualViewport.removeEventListener('scroll', fitVV); }
    root = null; ME = null; st = null;
  }
  // スマホでキーボードが出たら、見えている高さに合わせる（入力欄が隠れないように）
  function fitVV() {
    if (!root || !window.visualViewport) return;
    const vv = window.visualViewport;
    root.style.setProperty('--fb-vh', `${Math.round(vv.height)}px`);
    root.style.setProperty('--fb-top', `${Math.round(vv.offsetTop)}px`);
  }

  function inputArea() {
    const q = st.input;
    if (st.sent) return `<div class="fb-btns"><button class="btn" data-fb="mine">自分の要望を見る</button><button class="btn" data-fb="again">もう1件伝える</button></div>`;
    if (!q) return '';
    if (q.kind === 'text') return `
      <form class="fb-form" data-fb-form>
        <textarea id="fbText" rows="3" maxlength="${q.max}" placeholder="${esc(q.hint || '')}" aria-label="${esc(q.ask)}">${esc(st.typed || '')}</textarea>
        <div class="fb-form-row"><small class="fb-count"><span id="fbCount">${(st.typed || '').length}</span> / ${q.max}字</small>
          ${q.skip ? `<button type="button" class="btn" data-fb="skip">${esc(q.skip)}</button>` : ''}
          <button type="submit" class="btn btn-gold">次へ</button></div>
      </form>`;
    if (q.kind === 'choice') return `<div class="fb-btns">${q.options.map((o) => `<button class="btn" data-fb-choice="${esc(o.value)}">${esc(o.label)}</button>`).join('')}</div>`;
    if (q.kind === 'confirm') {
      const a = st.answers;
      return `<div class="fb-confirm">
          <dl><dt>こうしてほしい</dt><dd>${nl(a.body)}</dd>
          <dt>うれしいこと</dt><dd>${a.why ? nl(a.why) : '<span class="fb-mute">（なし）</span>'}</dd>
          <dt>どれくらい</dt><dd>${esc(NEED[a.need] || '')}</dd>
          <dt>画面</dt><dd>${esc(pageLabel(st.page))}</dd></dl>
          <div class="fb-btns"><button class="btn" data-fb="redo">書き直す</button><button class="btn btn-gold" data-fb="send">送る</button></div>
        </div>`;
    }
    return '';
  }
  function chatBody() {
    return `<div class="fb-msgs" id="fbMsgs" aria-live="polite">${st.messages.map((m) => m.from === 'samurai'
      ? `<div class="fb-msg fb-sam">${avatarImg('fb-ava-s')}<div class="fb-bubble">${nl(m.text)}</div></div>`
      : `<div class="fb-msg fb-me"><div class="fb-bubble">${nl(m.text)}</div></div>`).join('')}</div>
      <div class="fb-input">${inputArea()}</div>`;
  }
  function mineBody() {
    const rows = st.mine;
    const list = rows == null ? '<p class="fb-mute">読み込み中…</p>'
      : rows === 'error' ? '<p class="fb-mute">読めませんでした。通信を確かめて、もう一度開いてください。</p>'
      : !rows.length ? '<p class="fb-mute">まだ送った要望はありません。</p>'
      : rows.map((r) => `<div class="fb-mine-row"><div class="fb-mine-top"><small>${esc(fmt(r.created_at))}・${esc(pageLabel(r.page))}</small>${statusBadge(r.status)}</div>
          <div class="fb-mine-body">${nl(r.body)}</div><small class="fb-mute">${esc(NEED[r.need] || '')}</small></div>`).join('');
    return `<div class="fb-msgs fb-mine">${list}</div><div class="fb-input"><div class="fb-btns"><button class="btn" data-fb="back">${icon('l')}チャットに戻る</button></div></div>`;
  }
  function draw(focus) {
    if (!root || !st) return;
    const busy = !st.open && !st.sent && (!!(st.typed || '').trim() || st.messages.some((m) => m.from === 'me'));
    root.innerHTML = `
      <button class="fb-fab" data-fb="toggle" aria-label="侍に要望を伝える" aria-expanded="${st.open}">${avatarImg('fb-ava-l')}${busy ? '<span class="fb-dot" title="書きかけがあります"></span>' : ''}</button>
      ${st.open ? `<section class="fb-panel" role="dialog" aria-label="侍の要望チャット">
        <header class="fb-head">${avatarImg('fb-ava-s')}<div class="fb-title"><b>五木田サムライ</b><small>名鑑への要望を聞くでござる</small></div>
          <button class="fb-hbtn" data-fb="${st.view === 'mine' ? 'back' : 'mine'}">${st.view === 'mine' ? 'チャット' : '自分の要望'}</button>
          <button class="fb-hbtn fb-min" data-fb="toggle" aria-label="小さくする">${icon('d')}</button></header>
        ${st.view === 'mine' ? mineBody() : chatBody()}
      </section>` : ''}`;
    bind();
    fitVV();
    const m = root.querySelector('#fbMsgs'); if (m && st.view === 'chat') m.scrollTop = m.scrollHeight;
    if (focus) { const t = root.querySelector('#fbText'); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } }
  }
  function bind() {
    root.querySelectorAll('[data-fb]').forEach((b) => b.addEventListener('click', () => act(b.dataset.fb, b)));
    root.querySelectorAll('[data-fb-choice]').forEach((b) => b.addEventListener('click', () => {
      const o = st.input.options.find((x) => x.value === b.dataset.fbChoice); reply(o.value, o.label);
    }));
    const t = root.querySelector('#fbText');
    if (t) t.addEventListener('input', () => { st.typed = t.value; const c = root.querySelector('#fbCount'); if (c) c.textContent = t.value.length; save(); });
    const f = root.querySelector('[data-fb-form]');
    if (f) f.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = (t.value || '').trim();
      if (!v && st.input.required) { t.focus(); t.classList.add('fb-need'); return; }
      if (!v) { act('skip'); return; }
      reply(v.slice(0, st.input.max), v);
    });
  }
  async function act(a, btn) {
    if (a === 'toggle') {
      st.open = !st.open;
      if (st.open && !st.messages.length) begin();
      save(); draw(st.open); return;
    }
    if (a === 'skip') { reply('', '（飛ばす）'); return; }
    if (a === 'redo') { const prev = { ...st.answers }; begin(); st.answers = prev; st.typed = prev.body || ''; save(); draw(true); return; } // 前の答えを入れたまま①から
    if (a === 'again') { begin(); draw(true); return; }
    if (a === 'mine') { st.view = 'mine'; st.mine = null; draw(false); loadMine(); return; }
    if (a === 'back') { st.view = 'chat'; save(); draw(true); return; }
    if (a === 'send') {
      if (btn) btn.disabled = true;
      try {
        await Store.createFeedback({ page: st.page || currentPage(), body: st.answers.body, why: st.answers.why || '', need: st.answers.need });
        st.messages.push({ from: 'me', text: '送る' });
        st.messages.push({ from: 'samurai', text: 'かたじけない！ 鈴木殿に必ず届けるでござる' });
        st.input = null; st.sent = true; st.answers = {}; st.typed = ''; save(); draw(false);
        if (window.FeedbackBox) FeedbackBox.refreshBadge();
      } catch (e) {
        if (btn) btn.disabled = false;
        alert('送れませんでした: ' + e.message + '\n（書いた内容は残っています）');
      }
    }
  }
  async function loadMine() {
    let rows; try { rows = await Store.listMyFeedback(); } catch (e) { rows = 'error'; }
    if (!st || st.view !== 'mine') return;
    st.mine = rows; draw(false);
  }

  window.FeedbackChat = { mount, unmount, conductor: () => conductor };

  // =============================================================
  // 要望ボックス（管理者だけ・#/feedback）
  // =============================================================
  let rows = null, filter = 'open';
  const FILTERS = [['open', 'まだ終わっていない'], ['new', '新しい'], ['all', 'すべて']];
  const hit = (r, k) => k === 'all' || (k === 'new' ? r.status === 'new' : !['done', 'wontdo'].includes(r.status));
  function boxHtml() {
    const head = ui.pageHead('要望ボックス', '日本側のみなさんが、侍に伝えた「ここをもっとこうして」です。状態を変えると、本人のチャットの「自分の要望」に出ます。メモは本人には見えません。');
    if (rows === null) return head + '<div class="skeleton-list"><i></i><i></i><i></i></div>';
    if (rows === 'error') return head + ui.empty('chat', '要望を読めませんでした', '通信を確かめて、もう一度開いてください。続く時は、要望ボックスの準備がまだ終わっていないのかもしれません。');
    const shown = rows.filter((r) => hit(r, filter));
    return head + `
      <div class="of-bar"><div class="seg">${FILTERS.map(([k, l]) => `<button class="${filter === k ? 'on' : ''}" data-fbf="${k}" aria-pressed="${filter === k}">${l}（${rows.filter((r) => hit(r, k)).length}）</button>`).join('')}</div></div>
      ${shown.length ? `<div class="card of-rows">${shown.map((r) => `
        <section class="fb-item">
          <div>
            <p class="fb-item-top"><b>${esc(r.display_name || r.login_id || '（不明）')}</b><span>${esc(ROLE_LABEL[r.role] || r.role || '')}</span><span>${esc(fmt(r.created_at))}（日本時間）</span></p>
            <p class="fb-item-body">${nl(r.body)}</p>
            ${r.why ? `<p class="fb-item-why"><small>うれしいこと</small>${nl(r.why)}</p>` : ''}
            <p class="fb-item-meta">${statusBadge(r.status)}${needBadge(r.need)}<span>画面: ${esc(pageLabel(r.page))}</span></p>
          </div>
          <div class="fb-item-act">
            <label class="field"><span>状態</span><select data-fbs="${esc(r.id)}">${Object.keys(STATUS).map((k) => `<option value="${k}" ${r.status === k ? 'selected' : ''}>${esc(STATUS[k][0])}</option>`).join('')}</select></label>
            <label class="field"><span>メモ（本人には見えません）</span><textarea data-fbn="${esc(r.id)}" maxlength="1000" rows="1">${esc(r.admin_note || '')}</textarea></label>
            <button class="btn" data-fbsave="${esc(r.id)}">保存</button>
          </div>
        </section>`).join('')}</div>` : ui.empty('chat', filter === 'all' ? '要望はまだありません' : '該当する要望はありません', filter === 'all' ? '「侍に要望を伝える」から送られた声が、ここに並びます。' : '')}`;
  }
  async function render(view, isCurrent) {
    view.innerHTML = boxHtml(); bindBox(view, isCurrent);
    if (rows === null || rows === 'error') {
      try { rows = await Store.listAllFeedback(); } catch (e) { rows = 'error'; }
      setBadge();
      if (isCurrent()) { view.innerHTML = boxHtml(); bindBox(view, isCurrent); }
    }
  }
  function bindBox(view, isCurrent) {
    view.querySelectorAll('[data-fbf]').forEach((b) => b.addEventListener('click', () => { filter = b.dataset.fbf; view.innerHTML = boxHtml(); bindBox(view, isCurrent); }));
    // 状態かメモを変えた時だけ、その要望の「保存」を金色にする（全部が金色だと、どれを押すのか分からない）
    view.querySelectorAll('.fb-item-act').forEach((a) => a.addEventListener('input', () => a.querySelector('[data-fbsave]').classList.add('btn-gold')));
    view.querySelectorAll('[data-fbsave]').forEach((b) => b.addEventListener('click', async () => {
      const raw = b.dataset.fbsave; const id = isNaN(+raw) ? raw : +raw;
      const s = view.querySelector(`[data-fbs="${CSS.escape(raw)}"]`).value;
      const n = view.querySelector(`[data-fbn="${CSS.escape(raw)}"]`).value.trim();
      b.disabled = true;
      try {
        await Store.updateFeedback(id, { status: s, admin_note: n });
        const r = rows.find((x) => x.id === id); if (r) { r.status = s; r.admin_note = n; }
        toast('保存しました'); setBadge();
        if (isCurrent()) { view.innerHTML = boxHtml(); bindBox(view, isCurrent); }
      } catch (e) { b.disabled = false; alert('保存できませんでした: ' + e.message); }
    }));
  }
  function setBadge() {
    const el = document.getElementById('fbBadge'); if (!el) return;
    const n = Array.isArray(rows) ? rows.filter((r) => r.status === 'new').length : 0;
    el.textContent = n; el.hidden = !n;
  }
  async function refreshBadge() {
    if (!ME || ME.role !== 'admin') return;
    try { rows = await Store.listAllFeedback(); } catch (e) { return; }
    setBadge();
  }
  function reset() { rows = null; filter = 'open'; setBadge(); }
  const newCount = () => (Array.isArray(rows) ? rows.filter((r) => r.status === 'new').length : 0); // ホームの「対応が必要」用
  window.FeedbackBox = { render, refreshBadge, reset, newCount };
})();
