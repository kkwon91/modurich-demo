/* 매물 상세의 위치 지도(동 단위 개략 원)와 회사소개의 오시는 길 지도 */
(() => {
  if (typeof L === 'undefined') return;
  const tiles = (map) => L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; OpenStreetMap' }).addTo(map);
  const im = document.getElementById('imap');
  if (im) {
    const c = [+im.dataset.lat, +im.dataset.lng];
    const map = L.map(im, { scrollWheelZoom: false }).setView(c, 15);
    tiles(map);
    L.circle(c, { radius: 280, color: '#80563a', weight: 2, fillColor: '#ad805d', fillOpacity: 0.22 }).addTo(map);
  }
  const om = document.getElementById('omap');
  if (om) {
    const c = [+om.dataset.lat, +om.dataset.lng];
    const map = L.map(om, { scrollWheelZoom: false }).setView(c, 16);
    tiles(map);
    L.marker(c, { icon: L.divIcon({ className: '', iconSize: [0, 0], html: `<span class="mk on">${om.dataset.name}</span>` }) }).addTo(map);
  }
})();
