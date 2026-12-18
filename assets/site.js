/* 모두리치 중개법인 시안 — 모든 쪽 공통 동작. 서버로 보내는 것은 없고, 이 기기(localStorage)에만 저장한다. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const BASE = document.body.dataset.base || '/';
  const K = { like: 'modurich.likes.v1', seen: 'modurich.seen.v1', consult: 'modurich.consults.v1', req: 'modurich.requests.v1' };
  const load = (k) => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch { return []; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장 공간이 막힌 브라우저 */ } };
  const today = () => { const d = new Date(); return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`; };

  // ── 알림 한 줄 ──
  const toastEl = $('.toast');
  let toastT;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg; toastEl.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { toastEl.hidden = true; }, 2600);
  }
  window.mrToast = toast;

  // ── 모달 ──
  let lastFocus = null;
  function openModal(name) {
    const m = $('#m-' + name); if (!m) return;
    $$('.modal').forEach((x) => { x.hidden = true; });
    lastFocus = document.activeElement;
    m.hidden = false; document.documentElement.style.overflow = 'hidden';
    const f = $('input:not([type=hidden]), button:not(.x), a', $('.sheet', m)); if (f) f.focus({ preventScroll: true });
    if (name === 'finder') finderInit();
  }
  function closeModal() {
    $$('.modal').forEach((x) => { x.hidden = true; });
    document.documentElement.style.overflow = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  document.addEventListener('click', (e) => {
    const o = e.target.closest('[data-modal]');
    if (o) { e.preventDefault(); openModal(o.dataset.modal); return; }
    if (e.target.closest('[data-close]') || e.target.classList.contains('modal')) closeModal();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  // ── 시안용 폼(로그인·회원가입·신고): 값 검사만 하고 안내 ──
  $$('form[data-demo]').forEach((f) => f.addEventListener('submit', (e) => {
    e.preventDefault();
    const msg = $('.f-msg', f);
    if (!f.checkValidity()) {
      const bad = f.querySelector(':invalid');
      msg.classList.add('err'); msg.textContent = bad && bad.type === 'radio' ? '해당하는 항목을 골라 주세요.' : '빠진 칸을 채워 주세요.';
      f.reportValidity(); return;
    }
    msg.classList.remove('err'); msg.textContent = f.dataset.demo;
  }));

  // ── 찜 ──
  function paintLikes() {
    const likes = load(K.like);
    $$('[data-like]').forEach((b) => {
      const on = likes.includes(+b.dataset.like);
      b.setAttribute('aria-pressed', on);
      if (b.hasAttribute('aria-label')) b.setAttribute('aria-label', on ? '찜 해제' : '찜하기');
    });
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-like]'); if (!b) return;
    e.preventDefault();
    const id = +b.dataset.like; let likes = load(K.like);
    if (likes.includes(id)) { likes = likes.filter((x) => x !== id); toast('찜한 매물에서 뺐습니다.'); } else { likes.unshift(id); toast('찜했습니다. 아래 메뉴 ‘본매물’에서 다시 볼 수 있습니다.'); }
    save(K.like, likes); paintLikes();
    document.dispatchEvent(new CustomEvent('mr:likes'));
  });
  paintLikes();

  // ── 최근 본 매물 기록 ──
  const m = location.pathname.match(/\/item\/(\d+)\//);
  if (m) { const id = +m[1]; save(K.seen, [id, ...load(K.seen).filter((x) => x !== id)].slice(0, 30)); }

  // ── 휴대폰 아래 메뉴 현재 위치 ──
  const tab = $(`.tabbar [data-tab="${document.body.dataset.page}"]`); if (tab) tab.classList.add('on');

  // ── 상담 문의 ──
  const telOk = (v) => /^0\d{1,2}[- ]?\d{3,4}[- ]?\d{4}$/.test(v.trim());
  $$('form[data-consult]').forEach((f) => f.addEventListener('submit', (e) => {
    e.preventDefault();
    const msg = $('.f-msg', f); const say = (t, err) => { msg.textContent = t; msg.classList.toggle('err', !!err); };
    const d = Object.fromEntries(new FormData(f));
    if (d.company) return; // 자동 입력 프로그램이 채우는 숨은 칸
    if (!d.name || !d.name.trim()) { say('이름을 입력해 주세요.', 1); f.name.focus(); return; }
    if (!telOk(d.tel || '')) { say('연락처를 010-0000-0000 형식으로 입력해 주세요.', 1); f.tel.focus(); return; }
    if (f.memo && f.memo.required && !(d.memo || '').trim()) { say('질문 내용을 입력해 주세요.', 1); f.memo.focus(); return; }
    if (!f.agree.checked) { say('개인정보 수집·이용에 동의해 주세요.', 1); f.agree.focus(); return; }
    save(K.consult, [{ name: d.name.trim(), tel: d.tel.trim(), memo: (d.memo || '').trim(), at: new Date().toISOString(), page: location.pathname }, ...load(K.consult)].slice(0, 50));
    f.reset();
    say('문의가 접수되었습니다. 남기신 번호로 연락드리겠습니다. (시안에서는 실제로 전송되지 않습니다)');
  }));

  // ── 홈: 빠른 검색(빈 조건은 주소에 남기지 않음) ──
  const qs = $('form.qs');
  // 고정 단추(조건으로 매물 찾기)는 빠른 검색·바닥글이 보이는 동안 감춘다(검색 단추와 대표전화를 가리지 않게)
  const fabHide = [qs, $('.ft')].filter(Boolean);
  if (fabHide.length) {
    const chk = () => document.body.classList.toggle('fab-off', fabHide.some((el) => { const r = el.getBoundingClientRect(); return r.top < window.innerHeight + 40 && r.bottom > 0; }));
    window.addEventListener('scroll', chk, { passive: true }); window.addEventListener('resize', chk); chk();
  }
  if (qs && window.matchMedia('(max-width: 1023px)').matches) qs.q.placeholder = '지역명, 지하철역, 키워드 검색';
  if (qs) qs.addEventListener('submit', (e) => {
    e.preventDefault();
    const p = new URLSearchParams();
    for (const [k, v] of new FormData(qs)) if (String(v).trim()) p.set(k, String(v).trim());
    location.href = qs.getAttribute('action') + (p.toString() ? '?' + p : '');
  });

  // ── 홈: 최신매물 종류 탭 ──
  const lt = $('[data-latest-tabs]');
  if (lt) {
    const cards = $$('[data-latest] .lc');
    lt.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      $$('button', lt).forEach((x) => x.setAttribute('aria-selected', x === b));
      let n = 0;
      cards.forEach((c) => { const ok = (!b.dataset.v || c.dataset.type === b.dataset.v) && n < 8; c.hidden = !ok; if (ok) n++; });
    });
  }

  // ── 펼치는 목록(질문과 답변·공지사항) ──
  $$('[data-acc]').forEach((acc) => acc.addEventListener('click', (e) => {
    const b = e.target.closest('li > button'); if (!b) return;
    const open = b.getAttribute('aria-expanded') !== 'true';
    b.setAttribute('aria-expanded', open); b.nextElementSibling.hidden = !open;
  }));

  // ── 조건으로 매물 찾기 ──
  let finderData = null; const pick = { deal: '', type: '', theme: '' };
  function finderPaint() {
    const box = $('[data-finder]'); if (!box) return;
    $$('.chips', box).forEach((c) => $$('button', c).forEach((b) => b.setAttribute('aria-pressed', pick[c.dataset.key] === b.dataset.v)));
    const p = new URLSearchParams(); for (const k in pick) if (pick[k]) p.set(k, pick[k]);
    $('[data-go]', box).href = BASE + 'search/' + (p.toString() ? '?' + p : '');
    const r = $('[data-result]', box);
    if (!finderData) { r.textContent = ''; return; }
    const n = finderData.filter((l) => (!pick.deal || l.deal === pick.deal) && (!pick.type || l.type === pick.type) && (!pick.theme || l.themes.includes(pick.theme))).length;
    r.innerHTML = n ? `조건에 맞는 매물 <b>${n}</b>건` : '조건에 맞는 매물이 없습니다. 조건을 하나 줄여 보세요.';
    $('[data-go]', box).textContent = n ? '이 조건으로 매물 보기' : '전체 매물 보기';
    if (!n) $('[data-go]', box).href = BASE + 'search/';
  }
  function finderInit() {
    finderPaint();
    if (finderData) return;
    fetch(BASE + 'assets/listings.json').then((r) => r.json()).then((d) => { finderData = d; finderPaint(); }).catch(() => {});
  }
  const fd = $('[data-finder]');
  if (fd) fd.addEventListener('click', (e) => {
    const b = e.target.closest('.chips button'); if (!b) return;
    pick[b.parentElement.dataset.key] = b.dataset.v; finderPaint();
  });

  // ── 매물 의뢰 목록 ──
  const rows = $('[data-req-rows]');
  if (rows) {
    const mine = load(K.req);
    if (mine.length) {
      const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      const mask = (n) => (n.length <= 1 ? n : n[0] + '*'.repeat(Math.max(1, n.length - 2)) + (n.length > 2 ? n.slice(-1) : ''));
      rows.insertAdjacentHTML('afterbegin', mine.map((r) => `<tr class="new"><td class="c-no">새 글</td><td class="c-kind"><b class="kind ${r.kind === '팔아요' ? 'sell' : 'buy'}">${esc(r.kind)}</b></td><td class="c-deal">${esc(r.deal)} · ${esc(r.type)}</td><td class="c-title"><button type="button" class="lock" data-locked><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="5.5" y="10.5" width="13" height="9" rx="1"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg><span>${esc(r.title)}</span></button></td><td class="c-name">${esc(mask(r.name))}</td><td class="c-date">${esc(r.date)}</td><td class="c-st">접수</td></tr>`).join(''));
      const c = $('[data-req-count]'); if (c) c.textContent = +c.textContent + mine.length;
    }
    rows.addEventListener('click', (e) => { if (e.target.closest('[data-locked]')) toast('작성자와 담당자만 볼 수 있는 글입니다.'); });
    if (new URLSearchParams(location.search).get('done')) { toast('의뢰가 접수되었습니다. (이 기기에만 저장된 시안 글입니다)'); history.replaceState(null, '', location.pathname); }
  }

  // ── 매물 의뢰 작성 ──
  const rq = $('form[data-request]');
  if (rq) {
    const t = new URLSearchParams(location.search).get('type');
    if (t === 'sell') rq.querySelector('input[name=kind][value="팔아요"]').checked = true;
    const lab = $('[data-kind-label]', rq);
    const sync = () => {
      const sell = rq.kind.value === '팔아요';
      lab.textContent = sell ? '매물 위치' : '희망 위치';
      rq.price.placeholder = sell ? '희망 매도가·임대가 (미입력시 협의)' : '예산 (미입력시 협의)';
      rq.addr.placeholder = sell ? '상세주소' : '선호하는 역·동네';
      $('button[type=submit]', rq).textContent = sell ? '팔아요 의뢰하기' : '구해요 의뢰하기';
    };
    rq.addEventListener('change', (e) => {
      if (e.target.name === 'kind') sync();
      if (e.target.name === 'file') $('[data-file-name]', rq).textContent = e.target.files[0] ? e.target.files[0].name : '사진, 임대 현황표, 등기부등본 등';
    });
    sync();
    rq.addEventListener('submit', (e) => {
      e.preventDefault();
      const msg = $('.f-msg', rq); const say = (x) => { msg.textContent = x; msg.classList.add('err'); };
      const d = Object.fromEntries(new FormData(rq));
      if (d.company) return;
      if (!d.name.trim()) { say('이름을 입력해 주세요.'); rq.name.focus(); return; }
      if (!telOk(d.tel)) { say('연락처를 010-0000-0000 형식으로 입력해 주세요.'); rq.tel.focus(); return; }
      if (!d.title.trim()) { say('제목을 입력해 주세요.'); rq.title.focus(); return; }
      if (!rq.agree.checked) { say('개인정보 수집·이용에 동의해 주세요.'); rq.agree.focus(); return; }
      save(K.req, [{ kind: d.kind, deal: d.deal, type: d.type, title: d.title.trim(), name: d.name.trim(), date: today() }, ...load(K.req)].slice(0, 20));
      location.href = BASE + 'request/?done=1';
    });
  }

  // ── 본매물(최근 본 매물·찜한 매물) ──
  const sn = $('[data-seen]');
  if (sn) {
    const pool = $('[data-pool]', sn); const empty = $('[data-empty]', sn); let cur = 'seen';
    const paint = () => {
      const lists = { seen: load(K.seen), like: load(K.like) };
      $('[data-n="seen"]', sn).textContent = lists.seen.length; $('[data-n="like"]', sn).textContent = lists.like.length;
      const ids = lists[cur];
      $$('.lc', pool).forEach((c) => { c.hidden = true; });
      ids.forEach((id) => { const c = $(`.lc[data-id="${id}"]`, pool); if (c) { c.hidden = false; pool.appendChild(c); } });
      empty.hidden = ids.length > 0; pool.hidden = ids.length === 0;
      $('[data-empty-t]', sn).textContent = cur === 'seen' ? '아직 본 매물이 없습니다.' : '아직 찜한 매물이 없습니다.';
    };
    sn.addEventListener('click', (e) => {
      const b = e.target.closest('[data-tab]'); if (!b) return;
      cur = b.dataset.tab; $$('[data-tab]', sn).forEach((x) => x.setAttribute('aria-selected', x === b)); paint();
    });
    document.addEventListener('mr:likes', paint);
    paint();
  }

  // ── 매물 상세: ㎡ ↔ 평 ──
  const unit = $('[data-unit]');
  if (unit) {
    const f = (n, d) => Number(n).toLocaleString('ko-KR', { minimumFractionDigits: d, maximumFractionDigits: d });
    unit.addEventListener('click', () => {
      const py = unit.getAttribute('aria-pressed') !== 'true';
      unit.setAttribute('aria-pressed', py); $('span', unit).textContent = py ? '㎡로 보기' : '평으로 보기';
      $$('.ar').forEach((a) => {
        const m2 = +a.dataset.m2; const p = Math.round(m2 * 0.3025 * 10) / 10; const s = a.nextElementSibling;
        const m2t = f(m2, m2 % 1 ? 1 : 0) + '㎡', pt = f(p, 1) + '평';
        a.textContent = py ? pt : m2t; if (s && s.classList.contains('ar-py')) s.textContent = `(${py ? m2t : pt})`;
      });
    });
  }

  // ── 매물 상세: 인쇄·공유·주소 복사 ──
  const copyUrl = () => (navigator.clipboard ? navigator.clipboard.writeText(location.href) : Promise.reject()).then(() => toast('이 매물 주소를 복사했습니다.')).catch(() => toast('주소창의 주소를 길게 눌러 복사해 주세요.'));
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-print]')) window.print();
    if (e.target.closest('[data-copy]')) copyUrl();
    if (e.target.closest('[data-share]')) { if (navigator.share) navigator.share({ title: document.title, url: location.href }).catch(() => {}); else copyUrl(); }
  });

  // ── 매물 상세: 수익률 계산기 ──
  $$('[data-calc]').forEach((c) => {
    const f = (n, d = 0) => Number(n).toLocaleString('ko-KR', { minimumFractionDigits: d, maximumFractionDigits: d });
    const won = (man) => { const neg = man < 0; man = Math.abs(Math.round(man)); const e = Math.floor(man / 10000), r = man % 10000; return (neg ? '-' : '') + ([e ? f(e) + '억' : '', r ? f(r) + '만' : ''].filter(Boolean).join(' ') || '0') + '원'; };
    const run = () => {
      const v = (n) => Math.max(0, +$(`[name=${n}]`, c).value || 0);
      const price = v('price'), dep = v('deposit'), rent = v('rent'), loan = v('loan'), rate = v('rate');
      const net0 = price - dep, net1 = price - dep - loan, year = rent * 12, int = loan * rate / 100;
      const o = (k, t) => { $(`[data-o=${k}]`, c).textContent = t; };
      ['price', 'deposit', 'rent', 'loan'].forEach((k) => { const h = $(`[data-h=${k}]`, c); if (h) h.textContent = won(v(k)); });
      const w = $('[data-o=warn]', c);
      if (w) { w.hidden = net1 > 0; w.textContent = net0 <= 0 ? '보증금 합계가 매매가와 같거나 더 큽니다. 값을 다시 확인해 주세요.' : net1 <= 0 ? '대출 금액이 매매가에서 보증금을 뺀 금액과 같거나 더 커서 수익률을 계산할 수 없습니다. 대출 금액을 줄여 주세요.' : ''; }
      o('net', net1 > 0 ? won(net1) : '0원');
      o('y0', net0 > 0 ? f(year / net0 * 100, 2) + '%' : '–');
      o('int', won(int / 12));
      o('y1', net1 > 0 ? f((year - int) / net1 * 100, 2) + '%' : '–');
    };
    c.addEventListener('input', run); run();
  });

  // ── 매물 상세: 보고 있는 구간을 위 탭에 표시 ──
  const itnav = $('[data-itnav] nav');
  if (itnav && 'IntersectionObserver' in window) {
    const links = $$('a', itnav); const secs = links.map((a) => $(a.getAttribute('href'))).filter(Boolean);
    const io = new IntersectionObserver((es) => {
      es.forEach((en) => { if (!en.isIntersecting) return; links.forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + en.target.id)); const on = $('a.on', itnav); if (on) itnav.scrollTo({ left: on.offsetLeft - 16, behavior: 'smooth' }); });
    }, { rootMargin: '-70px 0px -72% 0px' });
    secs.forEach((s) => io.observe(s));
  }
})();
