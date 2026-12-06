// Penyimpanan data (localStorage) + perhitungan metrik.
// Nanti bagian ini yang diganti kalau pindah ke database sungguhan (mis. Supabase / Google Sheets).
(function () {
  const KEY = 'pilotDash.data.v1';
  const SESSION_KEY = 'pilotDash.session.v1';
  const clone = (o) => JSON.parse(JSON.stringify(o));

  function load() {
    try { const raw = localStorage.getItem(KEY); if (raw) return JSON.parse(raw); } catch (e) { /* abaikan */ }
    return clone(window.DEMO_DATA);
  }

  const Store = {
    db: load(),
    session: (() => { try { return JSON.parse(localStorage.getItem(SESSION_KEY)) || { role: 'admin', salesId: null }; } catch (e) { return { role: 'admin', salesId: null }; } })(),
    listeners: [],

    save() { localStorage.setItem(KEY, JSON.stringify(this.db)); this.listeners.forEach((f) => f()); },
    saveSession() { localStorage.setItem(SESSION_KEY, JSON.stringify(this.session)); },
    onChange(f) { this.listeners.push(f); },
    resetDemo() { this.db = clone(window.DEMO_DATA); this.save(); },
    clearAll() {
      const keep = clone(this.db);
      this.db = { ...keep, log: [], leads: [], followup: [], insiden: [] };
      this.save();
    },
    importJSON(obj) {
      if (!obj || !Array.isArray(obj.leads) || !Array.isArray(obj.log)) throw new Error('Format file tidak dikenali.');
      this.db = obj; this.save();
    },

    newId(prefix, list) {
      let max = 0;
      list.forEach((x) => { const n = parseInt(String(x.id).replace(/\D/g, ''), 10); if (n > max) max = n; });
      return prefix + String(max + 1).padStart(3, '0');
    },
    upsert(listName, item, prefix) {
      const list = this.db[listName];
      if (!item.id) { item.id = this.newId(prefix, list); list.push(item); }
      else { const i = list.findIndex((x) => x.id === item.id); if (i >= 0) list[i] = item; else list.push(item); }
      this.save(); return item;
    },
    remove(listName, id) { this.db[listName] = this.db[listName].filter((x) => x.id !== id); this.save(); },

    sales(id) { return this.db.sales.find((s) => s.id === id); },
    salesName(id) { const s = this.sales(id); return s ? s.nama : '—'; },
    produk(id) { return this.db.produk.find((p) => p.id === id); },
    lead(id) { return this.db.leads.find((l) => l.id === id); }
  };

  // ---------- Tanggal & periode ----------
  const pad = (n) => String(n).padStart(2, '0');
  const D = {
    today() { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; },
    nowLocal() { const d = new Date(); return `${D.today()}T${pad(d.getHours())}:${pad(d.getMinutes())}`; },
    parse(s) { return new Date(s.length <= 10 ? s + 'T00:00' : s); },
    week(dateStr) {
      const start = D.parse(Store.db.pengaturan.pilotStart);
      return Math.floor((D.parse(dateStr.slice(0, 10)) - start) / (7 * 864e5));
    },
    weekLabel(w) { return w <= 0 ? 'Baseline' : w <= Store.db.pengaturan.pilotMinggu ? 'Minggu ' + w : 'Setelah pilot'; },
    fmt(s) { if (!s) return '—'; const d = D.parse(s); return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }); },
    fmtLong(s) { if (!s) return '—'; const d = D.parse(s); return d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) + (s.length > 10 ? ' ' + s.slice(11, 16) : ''); },
    hoursBetween(a, b) { return (D.parse(b) - D.parse(a)) / 36e5; }
  };

  function inPeriod(dateStr, periode) {
    if (!dateStr) return false;
    const w = D.week(dateStr);
    const n = Store.db.pengaturan.pilotMinggu;
    switch (periode) {
      case 'semua': return true;
      case 'baseline': return w <= 0;
      case 'pilot': return w >= 1 && w <= n;
      case 'setelah': return w > n;
      default: { const m = /^m(\d+)$/.exec(periode); return m ? w === +m[1] : true; }
    }
  }

  // ---------- Skor lead ----------
  function heat(skor) {
    const t = (+skor.ukuran || 0) + (+skor.rute || 0) + (+skor.produk || 0);
    return { total: t, label: t >= 7 ? 'Hot' : t >= 4 ? 'Warm' : 'Cold' };
  }

  // ---------- Metrik ----------
  // filter: { periode, salesIds: [..] | null }
  function slice(filter) {
    const ok = (sid) => !filter.salesIds || filter.salesIds.includes(sid);
    const today = D.today();
    return {
      log: Store.db.log.filter((r) => ok(r.salesId) && inPeriod(r.tanggal, filter.periode)),
      leads: Store.db.leads.filter((r) => ok(r.salesId) && inPeriod(r.masuk, filter.periode)),
      followup: Store.db.followup.filter((r) => ok(r.salesId) && inPeriod(r.jatuhTempo, filter.periode) && r.jatuhTempo <= today),
      insiden: Store.db.insiden.filter((r) => ok(r.salesId) && inPeriod(r.tanggal, filter.periode))
    };
  }

  function metrics(filter) {
    const s = slice(filter);
    const avg = (arr, f) => arr.length ? arr.reduce((a, x) => a + f(x), 0) / arr.length : null;
    const kontak = s.leads.filter((l) => l.kontakPertama);
    const tepat = s.followup.filter((f) => f.selesai && f.selesai <= f.jatuhTempo).length;
    const deal = s.leads.filter((l) => l.status === 'Deal').length;
    return {
      jamMeja: avg(s.log, (r) => r.menitMeja / 60),
      kunjungan: avg(s.log, (r) => +r.kunjungan),
      jamKontak: avg(kontak, (l) => D.hoursBetween(l.masuk, l.kontakPertama)),
      followupTepat: s.followup.length ? 100 * tepat / s.followup.length : null,
      insiden: s.insiden.length,
      nLog: s.log.length, nLead: s.leads.length, nDeal: deal, nFollowup: s.followup.length,
      konversi: s.leads.length ? 100 * deal / s.leads.length : null
    };
  }

  // definisi metrik & arah "baik"
  const METRIK = [
    { key: 'jamMeja', label: 'Waktu kerja di meja', unit: 'jam/hari', lower: true, page: 'aktivitas', desc: 'Rata-rata jam per sales per hari untuk riset, catatan, pesan & persiapan.' },
    { key: 'kunjungan', label: 'Kunjungan toko', unit: 'per hari', lower: false, page: 'aktivitas', desc: 'Rata-rata kunjungan per sales per hari.' },
    { key: 'jamKontak', label: 'Lead → kontak pertama', unit: 'jam', lower: true, page: 'leads', desc: 'Rata-rata jam dari lead masuk sampai pesan pertama terkirim.' },
    { key: 'followupTepat', label: 'Follow-up tepat waktu', unit: '%', lower: false, page: 'followup', desc: 'Follow-up yang dilakukan pada hari yang dijanjikan.' },
    { key: 'insiden', label: 'Harga/fakta salah ke pelanggan', unit: 'kali', lower: true, page: 'kualitas', desc: 'Kesalahan dari draf AI yang lolos ke pelanggan.' }
  ];
  function meetsTarget(key, v) {
    const m = METRIK.find((x) => x.key === key); const t = Store.db.pengaturan.target[key];
    if (v == null) return null;
    if (key === 'insiden') return v <= t;
    return m.lower ? v <= t : v >= t;
  }

  const fmtNum = (n, d = 1) => (n == null || isNaN(n)) ? '—' : Number(n).toLocaleString('id-ID', { maximumFractionDigits: d, minimumFractionDigits: 0 });
  const rupiah = (n) => 'Rp ' + Number(n).toLocaleString('id-ID');

  window.Store = Store; window.D = D;
  window.Calc = { inPeriod, heat, slice, metrics, METRIK, meetsTarget, fmtNum, rupiah };
})();
