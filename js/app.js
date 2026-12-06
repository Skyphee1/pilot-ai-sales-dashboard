// Shell aplikasi: navigasi, filter global, mode demo (Admin / Sales), menu input.
(function () {
  const { h, openModal, closeModal, toast, destroyCharts } = UI;
  const view = document.getElementById('view');
  const fPer = document.getElementById('f-periode');
  const fSales = document.getElementById('f-sales');

  const App = {
    state: { page: 'ringkasan', periode: 'm4', sales: 'all' },
    ui: {}, // state kecil per halaman (filter tabel, tab grafik, dll.)

    salesIds() {
      const s = this.state.sales; const all = Store.db.sales;
      if (Store.session.role === 'sales') return [Store.session.salesId];
      if (s === 'all') return all.map((x) => x.id);
      if (s === 'AI' || s === 'Kontrol') return all.filter((x) => x.grup === s).map((x) => x.id);
      return [s];
    },
    periodeLabel() { return fPer.options[fPer.selectedIndex].text; },
    setPeriode(p) { this.state.periode = p; fPer.value = p; this.render(); },
    setSales(s) { this.state.sales = s; fSales.value = s; this.render(); },
    go(page) { location.hash = page; },

    refreshSalesFilter() {
      const sess = Store.session;
      fSales.replaceChildren();
      if (sess.role === 'sales') {
        const me = Store.sales(sess.salesId);
        fSales.append(h('option', { value: sess.salesId }, me ? me.nama : '—'));
        fSales.disabled = true; this.state.sales = sess.salesId;
      } else {
        fSales.disabled = false;
        fSales.append(h('option', { value: 'all' }, 'Semua sales'), h('option', { value: 'AI' }, 'Kelompok AI'), h('option', { value: 'Kontrol' }, 'Kelompok Kontrol'));
        Store.db.sales.forEach((s) => fSales.append(h('option', { value: s.id }, `${s.nama} (${s.grup})`)));
        if (![...fSales.options].some((o) => o.value === this.state.sales)) this.state.sales = 'all';
      }
      fSales.value = this.state.sales;
      const me = sess.role === 'sales' ? Store.sales(sess.salesId) : null;
      document.getElementById('role-label').textContent = sess.role === 'admin' ? 'Demo: Admin' : `Demo: Sales · ${me ? me.nama : ''}`;
      document.querySelectorAll('[data-admin]').forEach((el) => { el.hidden = sess.role !== 'admin'; });
      this.render();
    },

    render() {
      let page = this.state.page;
      if (!Pages[page] || (page === 'pengaturan' && Store.session.role !== 'admin')) page = this.state.page = 'ringkasan';
      const P = Pages[page];
      document.querySelectorAll('#nav a').forEach((a) => a.classList.toggle('active', a.dataset.page === page));
      document.getElementById('page-title').textContent = P.title;
      document.getElementById('page-sub').textContent = P.sub();
      document.title = P.title + ' · Pilot AI Sales';
      const y = window.scrollY;
      destroyCharts();
      view.replaceChildren();
      try { P.render(view); } catch (e) { console.error(e); view.append(h('div.card', h('h2', 'Terjadi error'), h('pre', String(e.stack || e)))); }
      window.scrollTo(0, y);
      // badge follow-up terlambat di menu
      const today = D.today(); const ids = this.salesIds();
      const n = Store.db.followup.filter((f) => ids.includes(f.salesId) && !f.selesai && f.jatuhTempo <= today).length;
      const b = document.getElementById('badge-fu'); b.hidden = !n; b.textContent = n;
    }
  };
  window.App = App;

  // ---------- Mode demo ----------
  function openDemo() {
    let role = Store.session.role; let sid = Store.session.salesId || Store.db.sales[0]?.id;
    const body = h('div');
    const draw = () => {
      const pick = h('select', { onchange: () => { sid = pick.value; } }, Store.db.sales.map((s) => h('option', { value: s.id, selected: s.id === sid }, `${s.nama} (${s.grup})`)));
      body.replaceChildren(
        h('div.role-cards',
          h('button.role-card', { type: 'button', class: role === 'admin' ? 'on' : '', onclick: () => { role = 'admin'; draw(); } }, h('h4', '👔 Admin / Supervisor'), h('p', 'Melihat semua sales, mengubah target, harga, tim, dan data.')),
          h('button.role-card', { type: 'button', class: role === 'sales' ? 'on' : '', onclick: () => { role = 'sales'; draw(); } }, h('h4', '🧑‍💼 Sales'), h('p', 'Hanya melihat & mengisi data sendiri: log harian, lead, follow-up.'))),
        role === 'sales' ? h('div.form-row', h('label', 'Masuk sebagai'), pick) : null,
        h('div.card', { style: { boxShadow: 'none' } },
          h('h2', { style: { fontSize: '14px' } }, 'Data demo'),
          h('p.hint', 'Semua data disimpan di browser ini saja. Tidak ada yang terkirim ke server.'),
          h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
            h('button.btn.btn-sm', { type: 'button', onclick: () => { Store.resetDemo(); App.refreshSalesFilter(); toast('Data demo dipulihkan'); } }, '↺ Reset ke data demo'),
            h('button.btn.btn-sm.btn-danger', { type: 'button', onclick: () => { Store.clearAll(); App.setPeriode('semua'); toast('Data dikosongkan — silakan isi sendiri'); } }, '🗑 Kosongkan & isi sendiri'))));
    };
    draw();
    openModal({
      title: 'Mode Demo', sub: 'Pilih peran untuk mencoba dashboard. Ini simulasi tanpa login sungguhan.',
      body,
      foot: [h('button.btn', { onclick: closeModal }, 'Batal'), h('button.btn.btn-primary', { onclick: () => {
        Store.session = { role, salesId: role === 'sales' ? sid : null }; Store.saveSession();
        closeModal(); App.refreshSalesFilter(); toast(role === 'admin' ? 'Masuk sebagai Admin' : `Masuk sebagai ${Store.salesName(sid)} (Sales)`);
      } }, 'Masuk')]
    });
  }

  function openInputMenu() {
    const q = (icon, t, s, fn) => h('button.quick', { type: 'button', onclick: () => { closeModal(); setTimeout(fn, 0); } }, h('b', icon + ' ' + t), h('span', s));
    openModal({
      title: 'Input data', sub: Store.session.role === 'sales' ? `Sebagai ${Store.salesName(Store.session.salesId)}` : 'Sebagai Admin (bisa mengisi untuk sales mana saja)',
      body: h('div.quick-grid',
        q('🗓', 'Log harian', 'Menit di meja & jumlah kunjungan hari ini', () => Forms.log()),
        q('🏪', 'Lead baru', 'Toko baru + skor Hot/Warm/Cold', () => Forms.lead()),
        q('↻', 'Follow-up', 'Jadwalkan janji follow-up', () => Forms.followup()),
        q('⚠', 'Insiden', 'Harga/fakta salah sampai ke pelanggan', () => Forms.insiden())),
      foot: [h('button.btn', { onclick: closeModal }, 'Tutup')]
    });
  }

  // ---------- Event ----------
  fPer.value = App.state.periode;
  fPer.addEventListener('change', () => { App.state.periode = fPer.value; App.render(); });
  fSales.addEventListener('change', () => { App.state.sales = fSales.value; App.render(); });
  document.getElementById('btn-demo').addEventListener('click', openDemo);
  document.getElementById('btn-input').addEventListener('click', openInputMenu);
  const banner = document.getElementById('demo-banner');
  if (localStorage.getItem('pilotDash.bannerClosed')) banner.hidden = true;
  document.getElementById('banner-close').addEventListener('click', () => { banner.hidden = true; localStorage.setItem('pilotDash.bannerClosed', '1'); });
  window.addEventListener('hashchange', () => { App.state.page = location.hash.slice(1) || 'ringkasan'; window.scrollTo(0, 0); App.render(); });
  Store.onChange(() => App.render());

  App.state.page = location.hash.slice(1) || 'ringkasan';
  App.refreshSalesFilter();
})();
