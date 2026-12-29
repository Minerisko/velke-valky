// Spojení dvou hráčů přes internet. Kód hry propojí prohlížeče (PeerJS), hra pak běží přímo mezi nimi.
(function (VV) {
  'use strict';
  const VERSION = 16; // zvýšit při každé změně zpráv, jinak by si různé verze hry nerozuměly
  const PREFIX = 'velke-valky-', ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', LENGTH = 6;
  const PATIENCE = 20000; // jak dlouho čekat na navázání spojení

  const newCode = () => [...crypto.getRandomValues(new Uint32Array(LENGTH))].map((n) => ALPHABET[n % ALPHABET.length]).join('');
  VV.cleanCode = (s) => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, LENGTH);
  VV.CODE_LENGTH = LENGTH;

  const ERRORS = {
    'peer-unavailable': 'Hra s tímto kódem neexistuje. Zkontroluj kód a jestli soupeř pořád čeká.',
    'browser-incompatible': 'Tenhle prohlížeč hru po síti neumí. Zkus Chrome, Edge nebo Firefox.',
  };
  const errorText = (e) => ERRORS[e && e.type] || 'Nepodařilo se připojit k síti. Zkontroluj internet a zkus to znovu.';

  // on: { code(kód), open(), message(zpráva), closed(), error(text) }
  class Link {
    constructor(on) { this.on = on; this.dead = false; this.conn = null; this.heard = performance.now(); }

    static host(on) { const l = new Link(on); l.role = 'host'; l.listen(); return l; }
    static join(code, on) { const l = new Link(on); l.role = 'guest'; l.dial(code); return l; }

    peer(id) {
      const p = this.p = id ? new Peer(id, VV.PEER_OPTIONS) : new Peer(VV.PEER_OPTIONS);
      p.on('error', (e) => {
        if (this.dead || p !== this.p) return;
        if (e.type === 'unavailable-id' && !this.conn) { p.destroy(); this.listen(); return; }
        // Rozjeté hře výpadek seznamovacího serveru nevadí.
        if (!this.conn || !this.conn.open) this.fail(errorText(e));
      });
      p.on('disconnected', () => { if (!this.dead && p === this.p && !p.destroyed && !this.conn) setTimeout(() => { if (!this.dead && !p.destroyed && p.disconnected) p.reconnect(); }, 1500); });
      return p;
    }

    listen() {
      const code = newCode(), p = this.peer(PREFIX + code);
      p.on('open', () => { if (!this.dead) this.on.code(code); });
      p.on('connection', (c) => {
        if (this.conn) { c.on('open', () => { c.send({ type: 'full' }); setTimeout(() => c.close(), 500); }); return; }
        this.use(c);
      });
    }

    dial(code) {
      const p = this.peer();
      this.timer = setTimeout(() => this.fail('Spojení se nepovedlo navázat. Může ho blokovat firewall nebo síť jednoho z vás.'), PATIENCE);
      p.on('open', () => { if (!this.dead && !this.conn) this.use(p.connect(PREFIX + code, { reliable: true })); });
    }

    use(c) {
      this.conn = c;
      c.on('open', () => { if (this.dead) return; clearTimeout(this.timer); this.opened = true; this.heard = performance.now(); this.on.open(); });
      c.on('data', (m) => {
        this.heard = performance.now();
        if (this.dead || !m || typeof m !== 'object' || m.type === 'ping') return;
        this.on.message(m);
      });
      c.on('close', () => {
        if (this.dead) return;
        if (this.role === 'host' && !this.opened) { this.conn = null; return; }
        this.close(); this.on.closed();
      });
    }

    send(m) { if (this.conn && this.conn.open) this.conn.send(m); }
    // Jak dlouho o druhé straně nic nevíme (v sekundách).
    get silence() { return this.opened ? (performance.now() - this.heard) / 1000 : 0; }

    fail(text) { if (this.dead) return; this.close(); this.on.error(text); }
    close() {
      if (this.dead) return;
      this.dead = true; clearTimeout(this.timer);
      const p = this.p; setTimeout(() => p.destroy(), 400); // ať stihne odejít poslední zpráva
    }
  }

  // Časovač, který prohlížeč nezpomalí ani na skryté kartě. Bez něj by přepnutí okna zastavilo hru oběma.
  VV.steadyTimer = function (ms, fn) {
    try {
      const url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${ms})`], { type: 'text/javascript' }));
      const w = new Worker(url); w.onmessage = fn; return () => { w.terminate(); URL.revokeObjectURL(url); };
    } catch { const t = setInterval(fn, ms); return () => clearInterval(t); }
  };

  VV.Link = Link;
  VV.NET_VERSION = VERSION;
})(globalThis.VV = globalThis.VV || {});
