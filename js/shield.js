// Erby zemí a pomocné 2D plátno pro panel a minimapu.
(function (VV) {
  'use strict';
  VV.canvas = function (w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  VV.drawShield = function (g, country, x, y, s) {
    const c = VV.COUNTRIES[country];
    g.canvas.redraw = () => { g.clearRect(0, 0, g.canvas.width, g.canvas.height); VV.drawShield(g, country, x, y, s); };
    g.save(); g.translate(x, y); g.scale(s / 100, s / 100);
    const shape = () => { g.beginPath(); g.moveTo(-40, -48); g.lineTo(40, -48); g.lineTo(40, 0); g.bezierCurveTo(40, 30, 16, 46, 0, 54); g.bezierCurveTo(-16, 46, -40, 30, -40, 0); g.closePath(); };
    shape(); g.save(); g.clip();
    g.fillStyle = c.color; g.fillRect(-50, -60, 100, 120);
    g.fillStyle = '#f0cf62';
    if (country === 'cz') {
      g.fillStyle = '#f2ead8'; g.fillRect(-50, -60, 100, 58);
      g.fillStyle = '#e2b53c'; g.strokeStyle = '#7c5410'; g.lineWidth = 2.5; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(-24, 20); g.lineTo(-29, -16); g.lineTo(-14, -2); g.lineTo(0, -26); g.lineTo(14, -2); g.lineTo(29, -16); g.lineTo(24, 20); g.closePath(); g.fill(); g.stroke();
      g.fillRect(-24, 11, 48, 9); g.strokeRect(-24, 11, 48, 9);
      for (const [a, b] of [[-29, -18], [0, -29], [29, -18]]) { g.beginPath(); g.arc(a, b, 4, 0, 7); g.fill(); g.stroke(); }
    } else if (country === 'fr') {
      const lily = (X, Y, k) => {
        g.save(); g.translate(X, Y); g.scale(k, k);
        g.beginPath(); g.moveTo(0, -20); g.bezierCurveTo(9, -9, 7, 0, 3, 8); g.lineTo(-3, 8); g.bezierCurveTo(-7, 0, -9, -9, 0, -20); g.fill();
        for (const m of [1, -1]) { g.save(); g.scale(m, 1); g.beginPath(); g.moveTo(4, 8); g.bezierCurveTo(6, -4, 12, -12, 18, -7); g.bezierCurveTo(22, -2, 19, 4, 14, 3); g.bezierCurveTo(17, -2, 11, -3, 8, 8); g.fill(); g.beginPath(); g.moveTo(2, 11); g.quadraticCurveTo(8, 14, 10, 20); g.quadraticCurveTo(3, 19, 2, 11); g.fill(); g.restore(); }
        g.fillRect(-10, 7, 20, 4); g.beginPath(); g.moveTo(-2, 11); g.lineTo(2, 11); g.lineTo(0, 23); g.fill(); g.restore();
      };
      lily(-18, -22, 0.85); lily(18, -22, 0.85); lily(0, 19, 0.95);
    } else if (VV.COUNTRIES[country].everything) { // barvy všech zemí a uprostřed hvězda
      ['cz', 'fr', 'os', 'jp'].forEach((k, i) => { g.fillStyle = VV.COUNTRIES[k].color; g.fillRect(i % 2 ? 0 : -50, i > 1 ? 0 : -60, 50, 60); });
      g.fillStyle = '#f0cf62'; g.fillRect(-2, -60, 4, 120); g.fillRect(-50, -2, 100, 4);
      g.fillStyle = c.color; g.strokeStyle = '#f0cf62'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 21, 0, 7); g.fill(); g.stroke();
      g.fillStyle = '#fff2cc'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 6 : 15; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill();
    } else if (country === 'jp') { // květ sakury
      g.fillStyle = '#fbe9ee'; g.strokeStyle = c.dark; g.lineWidth = 2; g.lineJoin = 'round';
      for (let i = 0; i < 5; i++) { g.save(); g.rotate((i * Math.PI * 2) / 5); g.beginPath(); g.moveTo(0, -3); g.bezierCurveTo(-17, -12, -14, -30, -5, -33); g.lineTo(0, -27); g.lineTo(5, -33); g.bezierCurveTo(14, -30, 17, -12, 0, -3); g.fill(); g.stroke(); g.restore(); }
      g.fillStyle = '#f0cf62'; for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i * Math.PI * 2) / 5; g.beginPath(); g.arc(Math.cos(a) * 12, Math.sin(a) * 12, 2.4, 0, 7); g.fill(); }
      g.beginPath(); g.arc(0, 0, 5.5, 0, 7); g.fill();
    } else {
      g.fillStyle = '#f6efdc'; g.beginPath(); g.arc(-4, 0, 25, 0, 7); g.fill();
      g.fillStyle = c.color; g.beginPath(); g.arc(5, -1, 20, 0, 7); g.fill();
      g.fillStyle = '#f6efdc'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 4 : 10; g.lineTo(13 + Math.cos(a) * r, Math.sin(a) * r); } g.fill();
    }
    const sh = g.createLinearGradient(-40, -40, 40, 50); sh.addColorStop(0, 'rgba(255,255,255,.28)'); sh.addColorStop(0.5, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(0,0,0,.35)'); g.fillStyle = sh; g.fillRect(-50, -60, 100, 120);
    g.restore(); shape(); g.strokeStyle = '#2b1a0c'; g.lineWidth = 7; g.stroke(); g.strokeStyle = '#d3a94e'; g.lineWidth = 3.5; g.stroke(); g.restore();
  };
})(globalThis.VV = globalThis.VV || {});
