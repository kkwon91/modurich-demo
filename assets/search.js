/* 매물검색: 조건 거르기 · 정렬 · 지도(Leaflet). 조건은 주소(?type&deal&theme&price&badge&q&sort&view)에 남는다. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const box = $('[data-search]'); if (!box) return;
  const filter = $('[data-filter]');
  const list = $('[data-rows]'); const rows = $$('.sr-row', list);
  const empty = $('[data-empty]'); const countEl = $('[data-count]'); const countLabel = $('[data-count-label]');
  const sortEl = $('[data-sort]');
  const pts = JSON.parse($('#pts').textContent); const bands = JSON.parse($('#bands').textContent);
  const ptById = Object.fromEntries(pts.map((p) => [p.id, p]));
  const KEYS = ['q', 'deal', 'type', 'theme', 'price', 'badge'];
  const params = new URLSearchParams(location.search);
  const state = Object.fromEntries(KEYS.map((k) => [k, params.get(k) || '']));
  state.sort = params.get('sort') || 'new';
  state.view = params.get('view') || (window.matchMedia('(max-width: 900px)').matches ? 'list' : 'map');
  let map = null, layer = null, fitting = false; const markers = {};

  // 금액대는 매매가 기준이다. 전세·월세와 같이 고르면 0건이 되므로 한쪽을 맞춘다.
  if (state.price && state.deal && state.deal !== '매매') state.deal = '매매';

  // 조건 → 화면 칸
  KEYS.forEach((k) => { const el = $(`[name=${k}]`, filter); if (el) el.value = state[k]; });
  sortEl.value = state.sort;

  const matches = (r) => {
    const d = r.dataset;
    if (state.deal && d.deal !== state.deal) return false;
    if (state.type && d.type !== state.type) return false;
    if (state.theme && !d.themes.split(' ').includes(state.theme)) return false;
    if (state.badge && !$('.lc-badges', r).textContent.includes(state.badge)) return false;
    if (state.price) { const b = bands.find((x) => x.key === state.price); const p = +d.price; if (!b || !d.price || p < b.min || p >= b.max) return false; }
    if (state.q) { const hay = d.q.toLowerCase(); if (!state.q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w))) return false; }
    return true;
  };
  const sorters = {
    new: (a, b) => b.dataset.date.localeCompare(a.dataset.date) || b.dataset.id - a.dataset.id,
    low: (a, b) => a.dataset.sortPrice - b.dataset.sortPrice,
    high: (a, b) => b.dataset.sortPrice - a.dataset.sortPrice,
    yield: (a, b) => (+b.dataset.yield || 0) - (+a.dataset.yield || 0),
  };

  function writeUrl() {
    const p = new URLSearchParams();
    KEYS.forEach((k) => { if (state[k]) p.set(k, state[k]); });
    if (state.sort !== 'new') p.set('sort', state.sort);
    p.set('view', state.view);
    history.replaceState(null, '', location.pathname + '?' + p);
  }
  function paintControls() {
    $$('select', filter).forEach((s) => s.classList.toggle('on', !!s.value));
    $$('[data-view]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === state.view));
    document.body.classList.toggle('view-list', state.view === 'list');
    countLabel.textContent = state.view === 'map' ? '지도 안 매물' : '검색된 매물';
  }

  // 목록 다시 그리기. inBounds = 지도 보기일 때 지도 안에 있는 것만.
  function render() {
    const matched = rows.filter(matches);
    const bounds = state.view === 'map' && map ? map.getBounds() : null;
    const shown = bounds ? matched.filter((r) => bounds.contains([+r.dataset.lat, +r.dataset.lng])) : matched;
    const set = new Set(shown);
    rows.forEach((r) => { r.hidden = !set.has(r); });
    [...shown].sort(sorters[state.sort] || sorters.new).forEach((r) => list.appendChild(r));
    countEl.textContent = shown.length;
    empty.hidden = shown.length > 0;
    return matched;
  }

  // 지도 표시: 넓게 볼 때는 구(시·군) 묶음, 가까이 볼 때는 매물 값
  function drawMarkers(matched) {
    if (!map) return;
    layer.clearLayers(); for (const k in markers) delete markers[k];
    const items = matched.map((r) => ptById[r.dataset.id]);
    const price = (p) => {
      const mk = L.marker([p.lat, p.lng], { icon: L.divIcon({ className: '', iconSize: [0, 0], html: `<span class="mk" data-mk="${p.id}"><b>${p.deal}</b> ${p.label}</span>` }), title: p.title });
      mk.on('click', () => focusRow(p.id));
      mk.addTo(layer); markers[p.id] = mk;
    };
    const z = map.getZoom();
    if (z < 13) {
      // 아주 넓게 볼 때는 서울을 한 묶음으로, 조금 가까이 보면 구 단위로
      const g = {};
      items.forEach((p) => { (g[z < 11 ? p.wide : p.gu] ||= []).push(p); });
      Object.entries(g).forEach(([gu, arr]) => {
        if (arr.length === 1) { price(arr[0]); return; } // 한 건뿐인 묶음은 값을 바로 보여 준다
        const lat = arr.reduce((s, p) => s + p.lat, 0) / arr.length, lng = arr.reduce((s, p) => s + p.lng, 0) / arr.length;
        const mk = L.marker([lat, lng], { icon: L.divIcon({ className: '', iconSize: [0, 0], html: `<span class="mk-gu"><i>${arr.length}</i>${gu}</span>` }), keyboard: false });
        mk.on('click', () => { if (arr.length === 1) map.setView([arr[0].lat, arr[0].lng], 14); else map.fitBounds(L.latLngBounds(arr.map((p) => [p.lat, p.lng])).pad(0.25), { maxZoom: 14 }); });
        mk.addTo(layer);
      });
    } else {
      items.forEach(price);
    }
  }
  function focusRow(id) {
    rows.forEach((r) => r.classList.toggle('hl', r.dataset.id == id));
    $$('.mk').forEach((m) => m.classList.toggle('on', m.dataset.mk == id));
    const r = rows.find((x) => x.dataset.id == id);
    if (r && !r.hidden) r.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  function fit(matched) {
    if (!map || !matched.length) return;
    fitting = true;
    const b = L.latLngBounds(matched.map((r) => [+r.dataset.lat, +r.dataset.lng]));
    map.fitBounds(b.pad(0.15), { maxZoom: 14, animate: false });
    fitting = false;
  }
  function initMap() {
    if (map || typeof L === 'undefined') return;
    map = L.map('map', { zoomControl: false, attributionControl: true, scrollWheelZoom: true }).setView([37.52, 127.0], 11);
    L.control.zoom({ position: 'topright' }).addTo(map);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; OpenStreetMap' }).addTo(map);
    layer = L.layerGroup().addTo(map);
    map.on('moveend zoomend', () => { if (fitting) return; drawMarkers(render()); });
  }

  // 조건이 바뀌었을 때: 목록을 거르고, 지도는 걸러진 매물이 다 보이게 맞춘다
  function update({ refit = true } = {}) {
    paintControls(); writeUrl();
    if (state.view === 'map') {
      initMap();
      if (map) { map.invalidateSize(); if (refit) fit(rows.filter(matches)); }
    }
    drawMarkers(render());
  }

  const setF = (k, v) => { state[k] = v; const el = $(`[name=${k}]`, filter); if (el) el.value = v; };
  filter.addEventListener('change', (e) => {
    const n = e.target.name; if (!KEYS.includes(n)) return;
    state[n] = e.target.value;
    if (n === 'price' && state.price && state.deal !== '매매') setF('deal', '매매');
    if (n === 'deal' && state.deal && state.deal !== '매매' && state.price) setF('price', '');
    update();
  });
  let qT; $('[name=q]', filter).addEventListener('input', (e) => { clearTimeout(qT); qT = setTimeout(() => { state.q = e.target.value.trim(); update(); }, 180); });
  sortEl.addEventListener('change', () => { state.sort = sortEl.value; update({ refit: false }); });
  document.addEventListener('click', (e) => {
    const v = e.target.closest('[data-view]');
    if (v) { state.view = v.dataset.view; update(); if (state.view === 'map') $('.sr-map').scrollIntoView({ block: 'nearest' }); return; }
    if (e.target.closest('[data-reset]')) {
      KEYS.forEach((k) => { state[k] = ''; const el = $(`[name=${k}]`, filter); if (el) el.value = ''; });
      update();
    }
  });
  list.addEventListener('mouseover', (e) => { const r = e.target.closest('.sr-row'); if (!r) return; $$('.mk').forEach((m) => m.classList.toggle('on', m.dataset.mk === r.dataset.id)); });

  update();
})();
