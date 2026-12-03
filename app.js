(function () {
  const STORAGE_KEY = 'fridge-raid:selected';
  const MAX_MISSING = 2; // 이 개수 이하로 부족하면 "조금만 더 있으면" 목록에 표시

  const $ = (sel) => document.querySelector(sel);
  const groupsEl = $('#groups');
  const resultsEl = $('#results');
  const searchEl = $('#search');
  const quickEl = $('#quick');
  const barEl = $('#selected-bar');
  const countEl = $('#selected-count');
  const dialog = $('#detail');
  const detailBody = $('#detail-body');

  const selected = new Set(loadSelected());

  function loadSelected() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }
  function saveSelected() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify([...selected])); } catch (e) { /* 무시 */ }
  }

  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- 재료 선택 ----------
  function renderGroups() {
    const q = searchEl.value.trim();
    groupsEl.innerHTML = '';
    let anyShown = false;
    for (const g of INGREDIENT_GROUPS) {
      const items = g.items.filter((it) => !q || it.includes(q));
      if (!items.length) continue;
      anyShown = true;
      const div = document.createElement('div');
      div.className = 'group';
      div.innerHTML = `<h3>${g.emoji} ${escapeHtml(g.name)}</h3><div class="chips"></div>`;
      const chips = div.querySelector('.chips');
      for (const it of items) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip';
        b.textContent = it;
        b.setAttribute('aria-pressed', selected.has(it) ? 'true' : 'false');
        b.addEventListener('click', () => toggle(it, b));
        chips.appendChild(b);
      }
      groupsEl.appendChild(div);
    }
    if (!anyShown) groupsEl.innerHTML = '<p class="note">검색 결과가 없어요.</p>';
  }

  function toggle(item, btn) {
    if (selected.has(item)) selected.delete(item); else selected.add(item);
    btn.setAttribute('aria-pressed', selected.has(item) ? 'true' : 'false');
    saveSelected();
    renderResults();
  }

  // ---------- 매칭 ----------
  function matchRecipes() {
    const out = [];
    for (const r of RECIPES) {
      if (quickEl.checked && r.time > 15) continue;
      const have = r.required.filter((i) => selected.has(i));
      if (!have.length) continue; // 관련 재료가 하나도 없으면 제외
      const missing = r.required.filter((i) => !selected.has(i));
      if (missing.length > MAX_MISSING) continue;
      const bonus = r.optional.filter((i) => selected.has(i));
      out.push({ r, missing, bonus });
    }
    const ready = out.filter((m) => m.missing.length === 0)
      .sort((a, b) => b.bonus.length - a.bonus.length || b.r.required.length - a.r.required.length || a.r.time - b.r.time);
    const almost = out.filter((m) => m.missing.length > 0)
      .sort((a, b) => a.missing.length - b.missing.length || b.r.required.length - a.r.required.length || a.r.time - b.r.time);
    return { ready, almost };
  }

  function renderResults() {
    const n = selected.size;
    barEl.hidden = n === 0;
    countEl.textContent = `재료 ${n}개 선택됨`;

    if (n === 0) {
      resultsEl.innerHTML = `<div class="empty"><span class="big">🥕</span>위에서 냉장고에 있는 재료를 골라주세요.</div>`;
      return;
    }
    const { ready, almost } = matchRecipes();
    if (!ready.length && !almost.length) {
      resultsEl.innerHTML = `<div class="empty"><span class="big">🤔</span>이 재료로는 아직 레시피가 없어요.<br />재료를 조금 더 골라볼까요?</div>`;
      return;
    }
    resultsEl.innerHTML = '';
    if (ready.length) resultsEl.appendChild(section(`✅ 바로 만들 수 있어요 (${ready.length})`, ready));
    if (almost.length) resultsEl.appendChild(section(`🛒 재료 조금만 더 있으면 (${almost.length})`, almost));
  }

  function section(title, list) {
    const wrap = document.createElement('div');
    wrap.className = 'result-group';
    wrap.innerHTML = `<h3>${title}</h3><div class="cards"></div>`;
    const cards = wrap.querySelector('.cards');
    for (const m of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'card';
      const extra = m.missing.length
        ? `<div class="missing">부족: ${m.missing.map(escapeHtml).join(', ')}</div>`
        : m.bonus.length ? `<div class="bonus">+ ${m.bonus.map(escapeHtml).join(', ')} 활용</div>` : '';
      b.innerHTML = `
        <div class="emoji">${m.r.emoji}</div>
        <div class="name">${escapeHtml(m.r.name)}</div>
        <div class="meta">⏱ ${m.r.time}분 · ${escapeHtml(m.r.difficulty)}</div>
        ${extra}`;
      b.addEventListener('click', () => openDetail(m.r));
      cards.appendChild(b);
    }
    return wrap;
  }

  // ---------- 레시피 상세 ----------
  function ingItems(list, cls) {
    return list.map((i) => {
      const c = cls || (selected.has(i) ? 'have' : 'need');
      const mark = c === 'have' ? '✓ ' : c === 'need' ? '✗ ' : '';
      return `<li class="${c}">${mark}${escapeHtml(i)}</li>`;
    }).join('');
  }

  function openDetail(r) {
    const optional = r.optional.length
      ? `<h3 class="detail-sub">있으면 더 맛있어요</h3><ul class="ing-list">${r.optional.map((i) => `<li class="${selected.has(i) ? 'have' : ''}">${selected.has(i) ? '✓ ' : ''}${escapeHtml(i)}</li>`).join('')}</ul>`
      : '';
    const seasonings = r.seasonings.length
      ? `<h3 class="detail-sub">기본 양념</h3><ul class="ing-list">${ingItems(r.seasonings, 'basic')}</ul>`
      : '';
    detailBody.innerHTML = `
      <div class="detail-head">
        <h2>${r.emoji} ${escapeHtml(r.name)}</h2>
        <button type="button" class="close" aria-label="닫기">×</button>
      </div>
      <div class="tags"><span class="tag">⏱ ${r.time}분</span><span class="tag">${escapeHtml(r.difficulty)}</span></div>
      <h3 class="detail-sub">필수 재료</h3>
      <ul class="ing-list">${ingItems(r.required)}</ul>
      ${optional}
      ${seasonings}
      <h3 class="detail-sub">만드는 법</h3>
      <ol class="steps">${r.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ol>`;
    detailBody.querySelector('.close').addEventListener('click', () => dialog.close());
    dialog.showModal();
  }

  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });

  // ---------- 이벤트 ----------
  searchEl.addEventListener('input', renderGroups);
  quickEl.addEventListener('change', renderResults);
  $('#reset').addEventListener('click', () => {
    selected.clear();
    saveSelected();
    renderGroups();
    renderResults();
  });

  renderGroups();
  renderResults();
})();
