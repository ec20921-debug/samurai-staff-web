/* 線のアイコン（2026-12-25）。絵文字や記号の寄せ集めをやめて、24px・線1.6 の形にそろえる。
   使い方: 文字列の中で icon('home')、HTML では <svg class="i"><use href="#i-home"/></svg>。色は文字の色と同じになる */
(() => {
  const ICON = {
    alert: '<path d="M12 4L2.8 19.5h18.4zM12 10v4.5M12 17.2h.01"/>',
    award: '<circle cx="12" cy="9" r="5.5"/><path d="M8.5 13.5L7 21l5-2.7L17 21l-1.5-7.5"/>',
    bag: '<path d="M5 8h14l-1 12H6zM9 8V6.5a3 3 0 0 1 6 0V8"/>',
    bars: '<path d="M4 20h16M7 20v-6M12 20V5M17 20v-10"/>',
    book: '<path d="M12 6.5C10 5 7.5 4.5 4 4.8v13.4c3.5-.3 6 .2 8 1.7 2-1.5 4.5-2 8-1.7V4.8c-3.5-.3-6 .2-8 1.7zM12 6.5v13.4"/>',
    box: '<path d="M12 3.5l8 4v9l-8 4-8-4v-9zM4 7.5l8 4 8-4M12 11.5v9"/>',
    broom: '<path d="M20 4l-7.5 7.5M9 9.5l5.5 5.5c-1 3.5-4 5.5-9.5 5.5.3-1.5.3-2.8-.5-4C6.5 15.5 8 12.5 9 9.5zM8.5 20l2-3.5"/>',
    cake: '<path d="M5 20v-7.5h14V20M3.5 20h17M12 12.5V9.5M12 7c-1.1-1.1-.9-2.1 0-3.5.9 1.4 1.1 2.4 0 3.5zM5 15.5c1.7 1.5 3 1.5 4.7 0 1.6 1.5 3 1.5 4.6 0 1.7 1.5 3 1.5 4.7 0"/>',
    calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
    camera: '<path d="M4 8h3.5L9 5.5h6L16.5 8H20v11H4z"/><circle cx="12" cy="13" r="3.3"/>',
    cap: '<path d="M2.5 9.5L12 5l9.5 4.5L12 14zM6.5 11.5V16c3 2.4 8 2.4 11 0v-4.5M21.5 9.5V15"/>',
    car: '<path d="M3.5 17v-4.5l2.2-5.2A2 2 0 0 1 7.6 6h8.8a2 2 0 0 1 1.9 1.3l2.2 5.2V17zM3.5 12.5h17M6 17v2.5M18 17v2.5M7 14.8h1.5M15.5 14.8H17"/>',
    chat: '<path d="M4 5h16v11h-8.5L7 20v-4H4zM8 9h8M8 12.3h5"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    checkc: '<circle cx="12" cy="12" r="8.5"/><path d="M8.2 12.3l2.7 2.7 5-5.5"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3.2 2"/>',
    d: '<path d="M6 9.5l6 6 6-6"/>',
    doc: '<path d="M6 3.5h8.5L19 8v12.5H6zM14 3.5v5h5M9 13h7M9 16.5h5"/>',
    download: '<path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 19.5h14"/>',
    filter: '<path d="M4 6h16l-6.3 7.3V19l-3.4-1.7v-4z"/>',
    flag: '<path d="M6 20.5V4M6 5h11.5l-2 3.5 2 3.5H6"/>',
    folder: '<path d="M3.5 6h6l2 2.5h9v10.5h-17z"/>',
    game: '<path d="M7.5 8h9a4.5 4.5 0 0 1 4.3 5.8l-.8 2.7a2 2 0 0 1-3.5.7L14.5 15h-5l-2 2.2a2 2 0 0 1-3.5-.7l-.8-2.7A4.5 4.5 0 0 1 7.5 8zM8.5 10.5v3M7 12h3M15.5 11h.01M17 13h.01"/>',
    gift: '<path d="M4 10.5h16V20H4zM3 7h18v3.5H3zM12 7v13M12 7c-2.5 0-5-.8-5-2.5S9.5 2.5 12 7zm0 0c2.5 0 5-.8 5-2.5S14.5 2.5 12 7z"/>',
    grid: '<path d="M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z"/>',
    heart: '<path d="M12 19.5S4 15 4 9.3A4.2 4.2 0 0 1 12 7.5a4.2 4.2 0 0 1 8 1.8C20 15 12 19.5 12 19.5z"/>',
    history: '<path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4.5 4v4h4M12 8v4.3l3 1.7"/>',
    home: '<path d="M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-5.5h4V20"/>',
    horn: '<path d="M4 10v4h3.5l8.5 4.5v-13L7.5 10zM19 9.5c1.2 1.4 1.2 3.6 0 5M8 14.3l1.2 4.7h2.3l-.8-3"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>',
    key: '<circle cx="8" cy="15.5" r="3.8"/><path d="M10.8 12.8L19.5 4M15.5 8l2.7 2.7"/>',
    l: '<path d="M14.5 6l-6 6 6 6"/>',
    leave: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4M9 15h6"/>',
    list: '<path d="M8.5 6.5H20M8.5 12H20M8.5 17.5H20M4 6.5h.01M4 12h.01M4 17.5h.01"/>',
    lock: '<rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
    logout: '<path d="M10 4.5H5.5v15H10M14.5 8l4 4-4 4M18.5 12h-9"/>',
    mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M4 7.5l8 6 8-6"/>',
    map: '<path d="M9 5L3.5 7v12.5L9 17.5l6 2 5.5-2V5L15 7zM9 5v12.5M15 7v12.5"/>',
    memo: '<path d="M5 4h14v11l-5 5H5zM19 15h-5v5M8.5 9h7M8.5 12.5h4"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    money: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.7"/><path d="M6.4 12h.01M17.6 12h.01"/>',
    out: '<path d="M8 16l9-9M9.5 7H17v7.5"/>',
    pencil: '<path d="M5 19l1-4L16 5l3 3L9 18zM14 7l3 3"/>',
    people: '<circle cx="8.5" cy="9" r="3"/><circle cx="17" cy="10" r="2.4"/><path d="M3 19c.4-3.4 2.5-5 5.5-5s5.1 1.6 5.5 5M16 14.7c3-.4 5 1.1 5.4 4.3"/>',
    phone: '<rect x="7" y="3.5" width="10" height="17" rx="2"/><path d="M10.8 17.3h2.4"/>',
    pie: '<path d="M11 5a8 8 0 1 0 8 8h-8zM14.5 3.5a7 7 0 0 1 6 6h-6z"/>',
    pin: '<path d="M12 21c4.5-5 6.5-8 6.5-11a6.5 6.5 0 0 0-13 0c0 3 2 6 6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
    play: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M10.3 9.2v5.6l4.7-2.8z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    print: '<path d="M7 9V4h10v5M7 17H4.5V9.5h15V17H17M7 14.5h10V20H7z"/>',
    r: '<path d="M9.5 6l6 6-6 6"/>',
    receipt: '<path d="M6 3.5v17l2-1.3 2 1.3 2-1.3 2 1.3 2-1.3 2 1.3v-17zM9 8h6M9 12h6"/>',
    refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.3-5.4M19.5 3.8v4h-4"/>',
    roster: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10.7" r="2"/><path d="M5.8 16c.4-1.7 1.6-2.5 3.2-2.5s2.8.8 3.2 2.5M15 10h2.5M15 13.5h2.5"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    shop: '<path d="M5 12v8h14v-8M3.5 9.5L5.5 4h13l2 5.5a2.7 2.7 0 0 1-5.6 0 2.9 2.9 0 0 1-5.8 0 2.7 2.7 0 0 1-5.6 0zM10 20v-4.5h4V20"/>',
    sliders: '<path d="M4 7.5h9M17 7.5h3M4 16.5h3M11 16.5h9"/><circle cx="15" cy="7.5" r="2"/><circle cx="9" cy="16.5" r="2"/>',
    spark: '<path d="M12 3.5l1.8 5.7 5.7 1.8-5.7 1.8L12 18.5l-1.8-5.7L4.5 11l5.7-1.8zM19 16.5v4M17 18.5h4"/>',
    star: '<path d="M12 4l2.5 5.2 5.7.8-4.1 4 1 5.7L12 17l-5.1 2.7 1-5.7-4.1-4 5.7-.8z"/>',
    table: '<rect x="4" y="5" width="16" height="14" rx="1.5"/><path d="M4 10h16M4 14.5h16M10 5v14"/>',
    tel: '<path d="M6 4h3.5l1.5 4-2 1.5a11 11 0 0 0 5.5 5.5l1.5-2 4 1.5V18a2 2 0 0 1-2 2C11 20 4 13 4 6a2 2 0 0 1 2-2z"/>',
    timer: '<circle cx="12" cy="13.5" r="7"/><path d="M12 10v3.5l2.5 1.5M9.5 3.5h5"/>',
    trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10.3 10.5v6M13.7 10.5v6"/>',
    trend: '<path d="M4 17l5-5 4 3 7-8M15 7h5v5"/>',
    undo: '<path d="M8 5L4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11H9"/>',
    updown: '<path d="M8 9.5L12 5.5l4 4M8 14.5l4 4 4-4"/>',
    upload: '<path d="M12 15.5V4.5M7.5 9L12 4.5 16.5 9M5 19.5h14"/>',
    wallet: '<path d="M17.5 9V6.5h-12A1.5 1.5 0 0 0 4 8v10a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 18v-7.5A1.5 1.5 0 0 0 18.5 9h-13A1.3 1.3 0 0 1 4 7.8M16 14.3h.01"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    eye: '<path d="M2.8 12S6.2 6 12 6s9.2 6 9.2 6-3.4 6-9.2 6-9.2-6-9.2-6z"/><circle cx="12" cy="12" r="2.7"/>',
    eyeoff: '<path d="M2.8 12S6.2 6 12 6s9.2 6 9.2 6-3.4 6-9.2 6-9.2-6-9.2-6zM4.5 4.5l15 15"/><circle cx="12" cy="12" r="2.7"/>',
  };
  const box = document.createElement('div');
  box.hidden = true;
  box.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg">${Object.entries(ICON).map(([k, v]) => `<symbol id="i-${k}" viewBox="0 0 24 24">${v}</symbol>`).join('')}</svg>`;
  document.body.prepend(box);
  window.icon = (n, c = '') => `<svg class="i${c ? ' ' + c : ''}" aria-hidden="true"><use href="#i-${ICON[n] ? n : 'doc'}"/></svg>`;
  // どの画面でも同じ形の「画面の見出し」と「空の時」
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  window.ui = {
    // 右側の actions は HTML（ボタンなど）。title と sub は文字
    pageHead: (title, sub = '', actions = '') => `<div class="page-head"><div><h1 class="page-title">${esc(title)}</h1>${sub ? `<p class="page-sub">${esc(sub)}</p>` : ''}</div>${actions ? `<div class="page-act">${actions}</div>` : ''}</div>`,
    empty: (ic, title, hint = '', action = '') => `<div class="card ui-empty">${window.icon(ic)}<b>${esc(title)}</b>${hint ? `<p>${esc(hint)}</p>` : ''}${action}</div>`,
  };
  // 本番のタイルは絵文字で登録されている。見た目だけ線のアイコンに読みかえる（データは変えない）
  const EMOJI = { '📊': 'bars', '💵': 'money', '📈': 'trend', '🗒': 'memo', '⏱': 'timer', '🗂': 'folder', '🤝': 'people', '📅': 'calendar', '🚗': 'car', '🕘': 'clock', '🧹': 'broom', '🧾': 'receipt', '💰': 'pie', '📒': 'table',
    '👛': 'wallet', '🏪': 'shop', '📣': 'horn', '📍': 'pin', '📚': 'book', '🎓': 'cap', '🥋': 'award', '🎬': 'play', '📂': 'folder', '📸': 'camera', '◆': 'roster', '◉': 'people', '✉': 'mail', '✎': 'pencil', '🔑': 'key', '📱': 'phone',
    '👥': 'people', '🛠': 'sliders', '⚙': 'sliders', '👤': 'roster', '🗺': 'map', '📦': 'box', '🎮': 'game', '🎁': 'gift', '💡': 'info', '💬': 'chat', '🎂': 'cake' };
  window.iconOf = (e) => EMOJI[String(e || '').replace(/[\uFE0E\uFE0F]/g, '')] || 'doc';
})();
