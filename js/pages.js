// Isi setiap halaman dashboard + form input + template pesan.
(function () {
  const { h, chart, table, COLORS, SALES_COLORS, openForm, openDrawer, closeDrawer, toast, confirmBox, copy, download, toCSV } = UI;
  const { heat, metrics, METRIK, meetsTarget, fmtNum, rupiah, slice } = Calc;
  const STATUS = ['Baru', 'Dihubungi', 'Kunjungan', 'Negosiasi', 'Deal', 'Gugur'];
  const db = () => Store.db;

  // ---------- Helper umum ----------
  const isAdmin = () => Store.session.role === 'admin';
  const canEdit = (rec) => isAdmin() || (rec && rec.salesId === Store.session.salesId);
  const idsOfGroup = (g) => db().sales.filter((s) => s.grup === g).map((s) => s.id);
  const heatBadge = (skor) => { const x = heat(skor); return h('span.badge.b-' + x.label.toLowerCase(), `${x.label} · ${x.total}/9`); };
  const grupBadge = (g) => h('span.badge.' + (g === 'AI' ? 'b-ai' : 'b-kontrol'), g);
  const statusBadge = (s) => h('span.badge.' + (s === 'Deal' ? 'b-ok' : s === 'Gugur' ? 'b-muted' : s === 'Negosiasi' ? 'b-warn' : 'b-muted'), s);
  const card = (title, sub, ...body) => h('div.card', h('div.card-head', h('div', h('h2', title), sub ? h('p', sub) : null)), ...body);
  const cardWith = (title, sub, actions, ...body) => h('div.card', h('div.card-head', h('div', h('h2', title), sub ? h('p', sub) : null), actions), ...body);
  const seg = (options, value, onPick) => h('div.seg', options.map(([v, l]) => h('button', { class: v === value ? 'on' : '', type: 'button', onclick: () => onPick(v) }, l)));
  const maxWeek = () => Math.max(db().pengaturan.pilotMinggu, ...db().log.map((r) => D.week(r.tanggal)), 0);
  const weekKeys = () => { const a = []; for (let w = 0; w <= maxWeek(); w++) a.push(w); return a; };
  const weekShort = (w) => w === 0 ? 'Baseline' : w <= db().pengaturan.pilotMinggu ? 'M' + w : 'M' + w + '*';

  // Siapa yang dibandingkan, sesuai filter Sales
  function scope() {
    const sel = App.state.sales;
    if (sel === 'all') return { primary: idsOfGroup('AI'), primaryLabel: 'Kelompok AI', compare: idsOfGroup('Kontrol'), compareLabel: 'Kontrol', comparePeriode: null };
    if (sel === 'AI' || sel === 'Kontrol') return { primary: idsOfGroup(sel), primaryLabel: 'Kelompok ' + sel, compare: idsOfGroup(sel), compareLabel: 'Baseline', comparePeriode: 'baseline' };
    return { primary: [sel], primaryLabel: Store.salesName(sel), compare: [sel], compareLabel: 'Baseline', comparePeriode: 'baseline' };
  }
  const visibleIds = () => App.salesIds();

  // ---------- Template pesan (nanti diganti draf AI) ----------
  const Tpl = {
    pesanPertama(l) {
      const p = Store.produk(l.produkId) || db().produk[0];
      const sales = Store.salesName(l.salesId); const pt = db().pengaturan.namaPerusahaan;
      if (l.tipe === 'Reseller online') {
        return `Halo Kak, saya ${sales} dari ${pt} (pemasok seafood beku di Makassar).\n\nSaya lihat ${l.toko} jualan online di area ${l.area}. Banyak reseller kami laris dengan ${p.nama} — harga ${rupiah(p.harga)} sesuai daftar harga resmi, kemasan sudah siap kirim.\n\nKalau Kakak tertarik, saya bisa kirim sampel minggu ini. Boleh saya kirim katalog lengkapnya?`;
      }
      return `Selamat siang Bapak/Ibu pemilik ${l.toko}, saya ${sales} dari ${pt}, pemasok seafood beku di Makassar.\n\nKami sudah rutin mengirim ke beberapa minimarket di area ${l.area}. Produk yang paling cepat laku untuk minimarket adalah ${p.nama} — harga ${rupiah(p.harga)} (daftar harga resmi).\n\nBoleh saya mampir minggu ini untuk bawa sampel dan cek ruang freezer-nya?`;
    },
    followup(f) {
      const l = Store.lead(f.leadId) || { toko: 'toko', tipe: 'Minimarket' };
      return `Halo ${l.tipe === 'Reseller online' ? 'Kak' : 'Bapak/Ibu'}, saya ${Store.salesName(f.salesId)} dari ${db().pengaturan.namaPerusahaan}. Menindaklanjuti obrolan kita sebelumnya untuk ${l.toko}: ${f.catatan || 'apakah ada yang bisa saya bantu'}.\n\nApakah minggu ini ada waktu sebentar?`;
    },
    brief(l) {
      const x = heat(l.skor); const p = Store.produk(l.produkId);
      return `BRIEF KUNJUNGAN — ${l.toko}\n• Tipe: ${l.tipe}, area ${l.area}, sumber ${l.sumber}\n• Skor: ${x.label} (${x.total}/9) — ukuran ${l.skor.ukuran}, rute ${l.skor.rute}, produk ${l.skor.produk}\n• Produk utama: ${p ? p.nama + ' (' + rupiah(p.harga) + ')' : '—'}\n• Tanyakan: kapasitas freezer, volume per minggu, cara bayar yang diinginkan\n• Bawa: sampel, katalog, daftar harga resmi\n• Ingat: diskon & termin bayar → minta persetujuan supervisor`;
    }
  };
  const waLink = (text) => 'https://wa.me/?text=' + encodeURIComponent(text);
  function messageBlock(title, text) {
    return h('div', h('div.card-head', h('h2', { style: { fontSize: '14px' } }, title),
      h('div', h('button.btn.btn-sm', { onclick: () => copy(text) }, 'Salin'), ' ',
        h('a.btn.btn-sm', { href: waLink(text), target: '_blank', rel: 'noopener' }, 'Buka di WhatsApp'))),
      h('div.msg-box', text),
      h('p.hint', '⚠ Template sementara. Nanti diganti draf dari AI (Claude). Sales tetap membaca & mengedit sebelum mengirim. Harga selalu dari daftar harga resmi.'));
  }

  // ---------- Form input ----------
  const salesOptions = () => (isAdmin() ? db().sales : db().sales.filter((s) => s.id === Store.session.salesId)).map((s) => [s.id, `${s.nama} (${s.grup})`]);
  const defaultSales = () => Store.session.role === 'sales' ? Store.session.salesId : (['all', 'AI', 'Kontrol'].includes(App.state.sales) ? db().sales[0]?.id : App.state.sales);
  function afterSave(dateStr) {
    if (dateStr && !Calc.inPeriod(dateStr, App.state.periode)) { App.setPeriode('semua'); toast('Tersimpan. Periode diganti ke "Semua data" supaya data baru terlihat.'); }
    else toast('Tersimpan ✓');
  }

  const Forms = {
    log(rec) {
      rec = rec || {};
      openForm({
        title: rec.id ? 'Edit log harian' : 'Input log harian',
        sub: 'Diisi sales setiap sore (± 1 menit).',
        fields: [
          { name: 'tanggal', label: 'Tanggal', type: 'date', value: rec.tanggal || D.today(), required: true, half: true },
          { name: 'salesId', label: 'Sales', type: 'select', options: salesOptions(), value: rec.salesId || defaultSales(), required: true, half: true },
          { name: 'menitMeja', label: 'Menit kerja di meja', hint: 'riset, catatan, pesan, follow-up, persiapan', type: 'number', min: 0, max: 600, value: rec.menitMeja ?? '', required: true, half: true },
          { name: 'kunjungan', label: 'Jumlah kunjungan toko', type: 'number', min: 0, max: 20, value: rec.kunjungan ?? '', required: true, half: true },
          { name: 'catatan', label: 'Catatan (opsional)', type: 'textarea', value: rec.catatan, placeholder: 'mis. hujan, 1 toko tutup' }
        ],
        onSubmit: (v) => {
          const dup = db().log.find((r) => r.tanggal === v.tanggal && r.salesId === v.salesId && r.id !== rec.id);
          if (dup) { toast(`Log ${Store.salesName(v.salesId)} tanggal itu sudah ada. Edit dari tabel.`); return false; }
          Store.upsert('log', { ...rec, ...v }, 'l'); afterSave(v.tanggal);
        }
      });
    },

    lead(rec) {
      rec = rec || {};
      const sk = rec.skor || { ukuran: 2, rute: 2, produk: 2 };
      const preview = h('div.heat-preview');
      openForm({
        title: rec.id ? 'Edit lead ' + rec.id : 'Tambah lead baru',
        sub: 'Hanya info publik (Google Maps, Instagram, Tokopedia). Jangan simpan no. HP / data pribadi pelanggan di sini.',
        fields: [
          { name: 'toko', label: 'Nama toko', value: rec.toko, required: true, placeholder: 'mis. Minimarket Berkah Panakkukang' },
          { name: 'tipe', label: 'Tipe pembeli', type: 'select', options: [['Minimarket', 'Minimarket'], ['Reseller online', 'Reseller online']], value: rec.tipe, half: true },
          { name: 'area', label: 'Area', value: rec.area, required: true, half: true },
          { name: 'sumber', label: 'Sumber lead', type: 'select', options: ['Referral', 'Google Ads', 'Instagram', 'Landing page', 'Lainnya'].map((x) => [x, x]), value: rec.sumber, half: true },
          { name: 'produkId', label: 'Produk paling cocok', type: 'select', options: db().produk.map((p) => [p.id, p.nama]), value: rec.produkId, half: true },
          { name: 'salesId', label: 'Sales', type: 'select', options: salesOptions(), value: rec.salesId || defaultSales(), half: true },
          { name: 'status', label: 'Status', type: 'select', options: STATUS.map((s) => [s, s]), value: rec.status || 'Baru', half: true },
          { name: 'masuk', label: 'Lead masuk', type: 'datetime', value: rec.masuk || D.nowLocal(), required: true, half: true },
          { name: 'kontakPertama', label: 'Kontak pertama', hint: 'kosongkan jika belum', type: 'datetime', value: rec.kontakPertama || '', half: true },
          { name: 'ukuran', label: 'Skor ukuran toko (0–3)', type: 'range', value: sk.ukuran },
          { name: 'rute', label: 'Skor dekat rute pengiriman (0–3)', type: 'range', value: sk.rute },
          { name: 'produk', label: 'Skor kecocokan produk (0–3)', type: 'range', value: sk.produk },
          { name: 'catatan', label: 'Catatan', type: 'textarea', value: rec.catatan }
        ],
        extra: preview,
        onInput: (v) => { preview.replaceChildren(h('span', 'Hasil skor:'), heatBadge(v), h('span.hint', 'Hot 7–9 · Warm 4–6 · Cold 0–3')); },
        onSubmit: (v) => {
          if (v.kontakPertama && v.kontakPertama < v.masuk) { toast('Kontak pertama tidak boleh sebelum lead masuk.'); return false; }
          const item = { ...rec, toko: v.toko.trim(), tipe: v.tipe, area: v.area.trim(), sumber: v.sumber, produkId: v.produkId, salesId: v.salesId, status: v.status, masuk: v.masuk, kontakPertama: v.kontakPertama || null, skor: { ukuran: v.ukuran, rute: v.rute, produk: v.produk }, catatan: v.catatan };
          if (item.kontakPertama && item.status === 'Baru') item.status = 'Dihubungi';
          Store.upsert('leads', item, 'L'); afterSave(v.masuk);
        }
      });
    },

    followup(rec, leadId) {
      rec = rec || {};
      const leads = db().leads.filter((l) => l.status !== 'Gugur' && visibleIds().includes(l.salesId)).sort((a, b) => b.masuk.localeCompare(a.masuk));
      if (!leads.length) { toast('Belum ada lead aktif. Tambah lead dulu.'); return; }
      openForm({
        title: rec.id ? 'Edit follow-up' : 'Jadwalkan follow-up',
        fields: [
          { name: 'leadId', label: 'Lead', type: 'select', options: leads.map((l) => [l.id, `${l.id} · ${l.toko} (${Store.salesName(l.salesId)})`]), value: rec.leadId || leadId, required: true },
          { name: 'jatuhTempo', label: 'Jatuh tempo (hari dijanjikan)', type: 'date', value: rec.jatuhTempo || D.today(), required: true, half: true },
          { name: 'selesai', label: 'Selesai pada', hint: 'kosongkan jika belum', type: 'date', value: rec.selesai || '', half: true },
          { name: 'catatan', label: 'Yang dijanjikan', type: 'textarea', value: rec.catatan, placeholder: 'mis. kirim penawaran 10 dus udang' }
        ],
        onSubmit: (v) => {
          const lead = Store.lead(v.leadId);
          Store.upsert('followup', { ...rec, leadId: v.leadId, salesId: lead.salesId, jatuhTempo: v.jatuhTempo, selesai: v.selesai || null, catatan: v.catatan }, 'F');
          afterSave(v.jatuhTempo <= D.today() ? v.jatuhTempo : null);
        }
      });
    },

    insiden(rec) {
      rec = rec || {};
      openForm({
        title: rec.id ? 'Edit insiden' : 'Laporkan insiden',
        sub: 'Catat setiap harga/fakta salah dari draf AI yang sampai ke pelanggan. Jujur di sini = pengaman makin kuat.',
        fields: [
          { name: 'tanggal', label: 'Tanggal', type: 'date', value: rec.tanggal || D.today(), required: true, half: true },
          { name: 'salesId', label: 'Sales', type: 'select', options: salesOptions(), value: rec.salesId || defaultSales(), half: true },
          { name: 'jenis', label: 'Jenis', type: 'select', options: [['Harga salah', 'Harga salah'], ['Fakta salah', 'Fakta salah'], ['Data pribadi terkirim ke AI', 'Data pribadi terkirim ke AI'], ['Pesan terkirim tanpa dicek', 'Pesan terkirim tanpa dicek']], value: rec.jenis },
          { name: 'keterangan', label: 'Apa yang terjadi & perbaikannya', type: 'textarea', value: rec.keterangan, required: true }
        ],
        onSubmit: (v) => { Store.upsert('insiden', { ...rec, ...v }, 'I'); afterSave(v.tanggal); }
      });
    },

    produk(rec) {
      openForm({
        title: 'Edit daftar harga', sub: 'Semua draf pesan mengambil harga dari sini.',
        fields: [
          { name: 'nama', label: 'Nama produk', value: rec.nama, required: true },
          { name: 'harga', label: 'Harga (Rp)', type: 'number', min: 0, step: 500, value: rec.harga, required: true }
        ],
        onSubmit: (v) => { Store.upsert('produk', { ...rec, ...v }, 'p'); toast('Harga diperbarui ✓'); }
      });
    },

    sales(rec) {
      rec = rec || {};
      openForm({
        title: rec.id ? 'Edit sales' : 'Tambah sales',
        fields: [
          { name: 'nama', label: 'Nama', value: rec.nama, required: true, half: true },
          { name: 'grup', label: 'Kelompok', type: 'select', options: [['AI', 'AI (pakai workflow)'], ['Kontrol', 'Kontrol (cara lama)']], value: rec.grup, half: true }
        ],
        onSubmit: (v) => {
          if (!rec.id) { rec.id = 's' + (Math.max(0, ...db().sales.map((s) => +s.id.slice(1) || 0)) + 1); db().sales.push(rec); }
          Object.assign(rec, v); Store.save(); App.refreshSalesFilter(); toast('Tersimpan ✓');
        }
      });
    }
  };

  // ---------- Drawer detail lead ----------
  function openLead(l) {
    const x = heat(l.skor);
    const p = Store.produk(l.produkId);
    const fus = db().followup.filter((f) => f.leadId === l.id).sort((a, b) => a.jatuhTempo.localeCompare(b.jatuhTempo));
    const msgArea = h('div');
    const editable = canEdit(l);
    const statusSel = h('select', { disabled: !editable, onchange: () => { l.status = statusSel.value; Store.save(); toast('Status → ' + l.status); } }, STATUS.map((s) => h('option', { value: s, selected: s === l.status }, s)));
    const jamK = l.kontakPertama ? D.hoursBetween(l.masuk, l.kontakPertama) : null;
    openDrawer({
      title: l.toko, sub: `${l.id} · ${l.tipe} · ${l.area}`,
      body: [
        h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' } }, heatBadge(l.skor), grupBadge(Store.sales(l.salesId)?.grup), h('span.hint', 'Status'), statusSel),
        h('dl.kv',
          h('dt', 'Sales'), h('dd', Store.salesName(l.salesId)),
          h('dt', 'Sumber'), h('dd', l.sumber),
          h('dt', 'Produk cocok'), h('dd', p ? `${p.nama} — ${rupiah(p.harga)}` : '—'),
          h('dt', 'Lead masuk'), h('dd', D.fmtLong(l.masuk)),
          h('dt', 'Kontak pertama'), h('dd', l.kontakPertama ? `${D.fmtLong(l.kontakPertama)} (${fmtNum(jamK)} jam)` : 'Belum dihubungi'),
          h('dt', 'Skor'), h('dd', `Ukuran ${l.skor.ukuran} · Rute ${l.skor.rute} · Produk ${l.skor.produk} = ${x.total}/9`),
          h('dt', 'Catatan'), h('dd', l.catatan || '—')),
        h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
          h('button.btn', { onclick: () => msgArea.replaceChildren(messageBlock('Draf pesan pertama', Tpl.pesanPertama(l))) }, '✉ Draf pesan pertama'),
          h('button.btn', { onclick: () => msgArea.replaceChildren(messageBlock('Brief kunjungan', Tpl.brief(l))) }, '📋 Brief kunjungan'),
          !l.kontakPertama && editable ? h('button.btn', { onclick: () => { l.kontakPertama = D.nowLocal(); if (l.status === 'Baru') l.status = 'Dihubungi'; Store.save(); toast('Kontak pertama dicatat sekarang'); openLead(l); } }, '✓ Tandai sudah dihubungi') : null),
        msgArea,
        h('div', h('div.card-head', h('h2', { style: { fontSize: '14px' } }, `Follow-up (${fus.length})`), editable ? h('button.btn.btn-sm', { onclick: () => Forms.followup(null, l.id) }, '+ Jadwalkan') : null),
          fus.length ? h('div.list', fus.map((f) => fuItem(f, () => openLead(l)))) : h('p.hint', 'Belum ada follow-up.'))
      ],
      foot: editable ? [
        h('button.btn.btn-danger', { onclick: () => confirmBox('Hapus lead?', `${l.toko} dan follow-up-nya akan dihapus.`, () => { db().followup = db().followup.filter((f) => f.leadId !== l.id); Store.remove('leads', l.id); closeDrawer(); toast('Lead dihapus'); }, 'Hapus') }, 'Hapus'),
        h('button.btn.btn-primary', { onclick: () => { closeDrawer(); Forms.lead(l); } }, 'Edit lead')
      ] : [h('span.hint', 'Mode baca saja — lead milik sales lain.')]
    });
  }

  function fuItem(f, after) {
    const l = Store.lead(f.leadId);
    const late = !f.selesai && f.jatuhTempo < D.today();
    const cb = h('input', {
      type: 'checkbox', checked: !!f.selesai, disabled: !canEdit(f), 'aria-label': 'Tandai selesai',
      onchange: () => { f.selesai = cb.checked ? D.today() : null; Store.save(); toast(cb.checked ? (f.selesai <= f.jatuhTempo ? 'Selesai tepat waktu ✓' : 'Selesai (terlambat)') : 'Ditandai belum selesai'); if (after) after(); }
    });
    return h('div.list-item', cb,
      h('div.grow',
        h('div.t', l ? l.toko : f.leadId),
        h('div.s', `${Store.salesName(f.salesId)} · jatuh tempo ${D.fmt(f.jatuhTempo)}`, f.selesai ? ` · selesai ${D.fmt(f.selesai)}` : '', ' · ', f.catatan || '')),
      late ? h('span.badge.b-bad', 'Terlambat') : f.selesai ? (f.selesai <= f.jatuhTempo ? h('span.badge.b-ok', 'Tepat') : h('span.badge.b-warn', 'Telat')) : f.jatuhTempo === D.today() ? h('span.badge.b-warn', 'Hari ini') : h('span.badge.b-muted', D.fmt(f.jatuhTempo)),
      h('button.btn.btn-sm', { title: 'Draf pesan follow-up', onclick: () => UI.openModal({ title: 'Draf follow-up', body: messageBlock(l ? l.toko : '', Tpl.followup(f)), foot: [h('button.btn', { onclick: UI.closeModal }, 'Tutup')] }) }, '✉'));
  }

  // ---------- KPI card ----------
  function kpiCard(m, v, cmpLabel, cmpV) {
    const t = db().pengaturan.target[m.key];
    const ok = meetsTarget(m.key, v);
    let pct = 0;
    if (v != null) pct = m.key === 'insiden' ? (v <= t ? 1 : 0.15) : m.lower ? Math.min(1, t / Math.max(v, 0.01)) : Math.min(1, v / t);
    const tTxt = m.key === 'insiden' ? 'Target 0' : `Target ${m.lower ? '≤' : '≥'} ${fmtNum(t)}${m.unit === '%' ? '%' : ''}`;
    return h('button.card.kpi', { type: 'button', onclick: () => App.go(m.page), title: m.desc },
      h('div.kpi-label', m.label),
      h('div.kpi-value', fmtNum(v, m.key === 'followupTepat' ? 0 : 1), h('small', m.unit)),
      h('div.kpi-bar', h('i', { style: { width: (pct * 100) + '%', background: ok ? 'var(--ok)' : 'var(--warn)' } })),
      h('div.kpi-meta', `${tTxt} · ${cmpLabel}: ${fmtNum(cmpV, m.key === 'followupTepat' ? 0 : 1)}`),
      ok == null ? h('span.badge.b-muted', 'Belum ada data') : ok ? h('span.badge.b-ok', '✓ Tercapai') : h('span.badge.b-warn', '! Belum tercapai'));
  }

  // ================= HALAMAN =================
  const Pages = {};

  // ---------- Ringkasan ----------
  Pages.ringkasan = {
    title: 'Ringkasan', sub: () => 'Apakah AI workflow menyelesaikan masalah waktu sales di meja?',
    render(root) {
      const sc = scope(); const per = App.state.periode;
      const a = metrics({ periode: per, salesIds: sc.primary });
      const b = metrics({ periode: sc.comparePeriode || per, salesIds: sc.compare });
      const met = METRIK.filter((m) => meetsTarget(m.key, a[m.key])).length;
      root.append(h('div.takeaway',
        `${App.periodeLabel()}: ${sc.primaryLabel} mencapai `, h('b', `${met} dari 5`), ' target. Waktu di meja ',
        h('b', fmtNum(a.jamMeja) + ' jam/hari'), ` vs ${sc.compareLabel} `, h('b', fmtNum(b.jamMeja) + ' jam'),
        ', kunjungan ', h('b', fmtNum(a.kunjungan)), ` vs `, h('b', fmtNum(b.kunjungan)), ' per hari.',
        a.nLog === 0 ? h('div.hint', 'Tidak ada log di periode ini — coba ganti Periode di kanan atas.') : null));

      root.append(h('div.grid.kpis', METRIK.map((m) => kpiCard(m, a[m.key], sc.compareLabel, b[m.key]))));

      // Tren
      const st = App.ui.ringkasan || (App.ui.ringkasan = { metric: 'jamMeja' });
      const mDef = METRIK.find((m) => m.key === st.metric);
      const cv = h('canvas');
      const trend = cardWith('Tren per minggu', `${mDef.label} (${mDef.unit}) · garis putus = target · M5* = setelah pilot`,
        seg([['jamMeja', 'Jam di meja'], ['kunjungan', 'Kunjungan'], ['jamKontak', 'Jam ke kontak'], ['followupTepat', 'Follow-up %']], st.metric, (v) => { st.metric = v; App.render(); }),
        h('div.chart-box', cv));
      const cv2 = h('canvas');
      const rincian = card('Di mana waktu hilang', 'Menit per hari per tugas — sebelum vs dengan AI (target desain)', h('div.chart-box', cv2));
      root.append(h('div.grid.cols-2', trend, rincian));

      const series = App.state.sales === 'all' || App.state.sales === 'AI' || App.state.sales === 'Kontrol'
        ? [['Kelompok AI', idsOfGroup('AI'), COLORS.ai], ['Kontrol', idsOfGroup('Kontrol'), COLORS.kontrol]]
        : [[Store.salesName(App.state.sales), [App.state.sales], COLORS.ai], ['Kontrol', idsOfGroup('Kontrol'), COLORS.kontrol]];
      const wk = weekKeys();
      chart(cv, {
        type: 'line',
        data: {
          labels: wk.map(weekShort),
          datasets: [...series.map(([label, ids, color]) => ({
            label, data: wk.map((w) => metrics({ periode: 'm' + w, salesIds: ids })[st.metric]), borderColor: color, backgroundColor: color, borderWidth: 2, pointRadius: 4, tension: 0, spanGaps: true
          })), { label: 'Target', data: wk.map(() => db().pengaturan.target[st.metric]), borderColor: COLORS.target, borderDash: [5, 4], borderWidth: 1.5, pointRadius: 0 }]
        },
        options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'bottom', labels: { boxWidth: 14, boxHeight: 3 } }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmtNum(c.parsed.y)}` } } }, scales: { y: { beginAtZero: true } } }
      });
      chart(cv2, {
        type: 'bar',
        data: { labels: db().rincianTugas.map((r) => r.tugas), datasets: [
          { label: 'Sebelum', data: db().rincianTugas.map((r) => r.sebelum), backgroundColor: COLORS.muted, borderRadius: 4 },
          { label: 'Dengan AI', data: db().rincianTugas.map((r) => r.sesudah), backgroundColor: COLORS.ai, borderRadius: 4 }] },
        options: { indexAxis: 'y', maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { boxWidth: 12 } }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${c.parsed.x} menit` } } } }
      });

      // Pipeline + follow-up hari ini
      const s = slice({ periode: per, salesIds: visibleIds() });
      const pipe = h('div.pipeline', STATUS.map((stt) => {
        const n = s.leads.filter((l) => l.status === stt).length;
        return h('button.stage', { type: 'button', onclick: () => { App.ui.leads = { ...(App.ui.leads || {}), status: stt }; App.go('leads'); } }, h('div.n', n), h('div.l', stt));
      }));
      const today = D.today();
      const due = db().followup.filter((f) => visibleIds().includes(f.salesId) && !f.selesai && f.jatuhTempo <= today).sort((a, b) => b.jatuhTempo.localeCompare(a.jatuhTempo));
      root.append(h('div.grid.cols-2',
        cardWith('Pipeline lead', `${s.leads.length} lead di periode ini · klik tahap untuk melihat daftarnya`, h('button.btn.btn-sm', { onclick: () => App.go('leads') }, 'Lihat semua →'), pipe),
        cardWith('Follow-up yang harus dikerjakan', `${due.length} terlambat / jatuh tempo hari ini`, h('button.btn.btn-sm', { onclick: () => App.go('followup') }, 'Buka →'),
          due.length ? h('div.list', due.slice(0, 4).map((f) => fuItem(f, () => App.render()))) : h('p.hint', 'Semua follow-up beres 🎉'))));
    }
  };

  // ---------- Leads ----------
  Pages.leads = {
    title: 'Leads & Pipeline', sub: () => 'Langkah 1–3: riset toko, skor kecocokan, pesan pertama',
    render(root) {
      const st = App.ui.leads = Object.assign({ status: null, heat: 'all', q: '', table: { sortKey: 'masuk', dir: -1, page: 0 } }, App.ui.leads || {});
      const all = slice({ periode: App.state.periode, salesIds: visibleIds() }).leads;
      const q = st.q.toLowerCase();
      const rows = all.filter((l) => (!st.status || l.status === st.status) && (st.heat === 'all' || heat(l.skor).label === st.heat) && (!q || (l.toko + ' ' + l.area + ' ' + l.id).toLowerCase().includes(q)));

      const pipe = h('div.pipeline', STATUS.map((s) => {
        const n = all.filter((l) => l.status === s).length;
        return h('button.stage', { type: 'button', class: st.status === s ? 'on' : '', onclick: () => { st.status = st.status === s ? null : s; st.table.page = 0; App.render(); } },
          h('div.n', n), h('div.l', s), h('div.conv', all.length ? fmtNum(100 * n / all.length, 0) + '%' : ''));
      }));
      root.append(cardWith('Pipeline', 'Klik tahap untuk menyaring tabel · klik lagi untuk batal', h('button.btn.btn-primary.btn-sm', { onclick: () => Forms.lead() }, '+ Lead baru'), pipe));

      const cv1 = h('canvas'), cv2 = h('canvas');
      const jam = all.filter((l) => l.kontakPertama).map((l) => D.hoursBetween(l.masuk, l.kontakPertama));
      const sameDay = jam.filter((x) => x <= db().pengaturan.target.jamKontak).length;
      root.append(h('div.grid.cols-3',
        card('Kualitas lead (skor)', 'Hot 7–9 · Warm 4–6 · Cold 0–3', h('div.chart-box.sm', cv1)),
        card('Sumber lead → deal', 'Jumlah lead per sumber', h('div.chart-box.sm', cv2)),
        card('Kecepatan kontak pertama', 'Target: dihubungi di hari yang sama',
          h('div.kpi-value', fmtNum(jam.length ? jam.reduce((a, b) => a + b, 0) / jam.length : null), h('small', 'jam rata-rata')),
          h('p.hint', `${sameDay} dari ${jam.length} lead (${fmtNum(jam.length ? 100 * sameDay / jam.length : null, 0)}%) dihubungi ≤ ${db().pengaturan.target.jamKontak} jam.`),
          h('p.hint', `${all.filter((l) => !l.kontakPertama).length} lead belum dihubungi.`))));
      const hc = ['Hot', 'Warm', 'Cold'].map((x) => all.filter((l) => heat(l.skor).label === x).length);
      chart(cv1, { type: 'doughnut', data: { labels: ['Hot', 'Warm', 'Cold'], datasets: [{ data: hc, backgroundColor: [COLORS.hot, COLORS.warm, COLORS.cold], borderColor: '#fff', borderWidth: 2 }] },
        options: { maintainAspectRatio: false, cutout: '62%', onClick: (e, els) => { if (els[0]) { st.heat = ['Hot', 'Warm', 'Cold'][els[0].index]; App.render(); } }, plugins: { legend: { position: 'right' } } } });
      const src = [...new Set(all.map((l) => l.sumber))];
      chart(cv2, { type: 'bar', data: { labels: src, datasets: [
        { label: 'Deal', data: src.map((s) => all.filter((l) => l.sumber === s && l.status === 'Deal').length), backgroundColor: COLORS.ok, borderRadius: 4 },
        { label: 'Belum deal', data: src.map((s) => all.filter((l) => l.sumber === s && l.status !== 'Deal').length), backgroundColor: COLORS.muted, borderRadius: 4 }] },
        options: { maintainAspectRatio: false, scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } }, plugins: { legend: { position: 'bottom', labels: { boxWidth: 12 } } } } });

      const search = h('input', { type: 'search', placeholder: 'Cari toko / area / ID…', value: st.q });
      search.addEventListener('input', () => { st.q = search.value; st.table.page = 0; clearTimeout(search._t); search._t = setTimeout(() => { App.render(); const s2 = document.querySelector('.page input[type=search]'); if (s2) { s2.focus(); s2.setSelectionRange(s2.value.length, s2.value.length); } }, 250); });
      const cols = [
        { key: 'id', label: 'ID' },
        { key: 'toko', label: 'Toko' },
        { key: 'tipe', label: 'Tipe' },
        { key: 'salesId', label: 'Sales', get: (r) => Store.salesName(r.salesId) },
        { key: 'skor', label: 'Skor', get: (r) => heat(r.skor).total, fmt: (v, r) => heatBadge(r.skor) },
        { key: 'status', label: 'Status', fmt: (v) => statusBadge(v) },
        { key: 'masuk', label: 'Masuk', fmt: (v) => D.fmt(v) },
        { key: 'jam', label: 'Jam ke kontak', align: 'r', get: (r) => r.kontakPertama ? D.hoursBetween(r.masuk, r.kontakPertama) : 9999, fmt: (v) => v === 9999 ? h('span.badge.b-bad', 'Belum') : fmtNum(v) }
      ];
      root.append(h('div.card',
        h('div.toolbar', h('div.toolbar-l', h('h2', `Daftar lead (${rows.length})`),
          seg([['all', 'Semua'], ['Hot', 'Hot'], ['Warm', 'Warm'], ['Cold', 'Cold']], st.heat, (v) => { st.heat = v; st.table.page = 0; App.render(); }),
          st.status ? h('button.chip.on', { onclick: () => { st.status = null; App.render(); } }, st.status, ' ✕') : null),
          h('div.toolbar-l', search, h('button.btn', { onclick: () => download('leads.csv', toCSV(rows, [{ key: 'id', label: 'ID' }, { key: 'toko', label: 'Toko' }, { key: 'tipe', label: 'Tipe' }, { key: 'area', label: 'Area' }, { key: 'sumber', label: 'Sumber' }, { key: 's', label: 'Sales', get: (r) => Store.salesName(r.salesId) }, { key: 'skor', label: 'Skor', get: (r) => heat(r.skor).total }, { key: 'status', label: 'Status' }, { key: 'masuk', label: 'Masuk' }, { key: 'kontakPertama', label: 'Kontak pertama' }]), 'text/csv') }, '⬇ CSV'))),
        h('div', { style: { height: '10px' } }),
        table({ cols, rows, onRow: openLead, pageSize: 15, state: st.table })));
    }
  };

  // ---------- Aktivitas ----------
  Pages.aktivitas = {
    title: 'Aktivitas Harian', sub: () => 'Waktu kerja di meja & kunjungan — diisi sales setiap hari',
    render(root) {
      const ids = visibleIds();
      const logs = slice({ periode: App.state.periode, salesIds: ids }).log;
      const m = metrics({ periode: App.state.periode, salesIds: ids });
      const T = db().pengaturan.target;
      root.append(h('div.grid.kpis',
        card('Rata-rata di meja', `Target ≤ ${fmtNum(T.jamMeja)} jam`, h('div.kpi-value', fmtNum(m.jamMeja), h('small', 'jam/hari'))),
        card('Rata-rata kunjungan', `Target ≥ ${T.kunjungan}`, h('div.kpi-value', fmtNum(m.kunjungan), h('small', 'per hari'))),
        card('Total kunjungan', 'Periode ini', h('div.kpi-value', fmtNum(logs.reduce((a, r) => a + +r.kunjungan, 0), 0))),
        card('Log terisi', 'Hari × sales', h('div.kpi-value', logs.length))));

      const st = App.ui.aktivitas = Object.assign({ view: 'menit', table: { sortKey: 'tanggal', dir: -1, page: 0 } }, App.ui.aktivitas || {});
      const cv = h('canvas');
      root.append(cardWith('Per hari per sales', 'Garis putus = target · klik nama di legenda untuk sembunyikan',
        seg([['menit', 'Jam di meja'], ['kunjungan', 'Kunjungan']], st.view, (v) => { st.view = v; App.render(); }),
        h('div.chart-box.lg', cv)));
      const dates = [...new Set(logs.map((r) => r.tanggal))].sort();
      const salesList = db().sales.filter((s) => ids.includes(s.id));
      chart(cv, {
        type: 'line',
        data: { labels: dates.map(D.fmt), datasets: [...salesList.map((s, i) => ({
          label: `${s.nama} (${s.grup})`, borderColor: SALES_COLORS[i % SALES_COLORS.length], backgroundColor: SALES_COLORS[i % SALES_COLORS.length], borderWidth: 2, pointRadius: 2.5, spanGaps: true,
          data: dates.map((d) => { const r = logs.find((x) => x.tanggal === d && x.salesId === s.id); return r ? (st.view === 'menit' ? r.menitMeja / 60 : +r.kunjungan) : null; })
        })), { label: 'Target', data: dates.map(() => st.view === 'menit' ? T.jamMeja : T.kunjungan), borderColor: COLORS.target, borderDash: [5, 4], borderWidth: 1.5, pointRadius: 0 }] },
        options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'bottom', labels: { boxWidth: 14, boxHeight: 3 } }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmtNum(c.parsed.y)}` } } }, scales: { y: { beginAtZero: true } } }
      });

      const cols = [
        { key: 'tanggal', label: 'Tanggal', fmt: (v) => D.fmtLong(v) },
        { key: 'minggu', label: 'Minggu', get: (r) => D.week(r.tanggal), fmt: (v) => D.weekLabel(v) },
        { key: 'salesId', label: 'Sales', get: (r) => Store.salesName(r.salesId) },
        { key: 'menitMeja', label: 'Menit di meja', align: 'r', fmt: (v) => h('span', { style: { color: v / 60 <= T.jamMeja ? 'var(--ok)' : 'inherit' } }, v) },
        { key: 'kunjungan', label: 'Kunjungan', align: 'r' },
        { key: 'catatan', label: 'Catatan', sort: false, fmt: (v) => v || '' }
      ];
      root.append(h('div.card',
        h('div.toolbar', h('h2', 'Log harian'), h('div.toolbar-l',
          h('button.btn', { onclick: () => download('log-harian.csv', toCSV(logs, cols.slice(0, 5).map((c) => ({ ...c, get: c.get || ((r) => r[c.key]) }))), 'text/csv') }, '⬇ CSV'),
          h('button.btn.btn-primary', { onclick: () => Forms.log() }, '+ Input log harian'))),
        h('p.hint', 'Klik baris untuk mengedit.'),
        table({ cols, rows: logs, pageSize: 15, state: st.table, onRow: (r) => canEdit(r) ? Forms.log(r) : toast('Hanya bisa mengedit log milik sendiri.') })));
    }
  };

  // ---------- Follow-up ----------
  Pages.followup = {
    title: 'Follow-up', sub: () => 'Langkah 6: pengingat setiap pagi + draf pesan · daftar tugas tidak terpengaruh filter periode',
    render(root) {
      const ids = visibleIds(); const today = D.today();
      const in7 = D.parse(today); in7.setDate(in7.getDate() + 7);
      const lim = `${in7.getFullYear()}-${String(in7.getMonth() + 1).padStart(2, '0')}-${String(in7.getDate()).padStart(2, '0')}`;
      const mine = db().followup.filter((f) => ids.includes(f.salesId));
      const late = mine.filter((f) => !f.selesai && f.jatuhTempo < today).sort((a, b) => b.jatuhTempo.localeCompare(a.jatuhTempo));
      const now = mine.filter((f) => !f.selesai && f.jatuhTempo === today);
      const next = mine.filter((f) => !f.selesai && f.jatuhTempo > today && f.jatuhTempo <= lim).sort((a, b) => a.jatuhTempo.localeCompare(b.jatuhTempo));
      const m = metrics({ periode: App.state.periode, salesIds: ids });
      root.append(h('div.grid.kpis',
        card('Terlambat', 'Belum dikerjakan, lewat jatuh tempo', h('div.kpi-value', { style: { color: late.length ? 'var(--bad)' : 'inherit' } }, late.length)),
        card('Hari ini', D.fmtLong(today), h('div.kpi-value', now.length)),
        card('7 hari ke depan', 'Sudah terjadwal', h('div.kpi-value', next.length)),
        card('Tepat waktu', `${App.periodeLabel()} · target ≥ ${db().pengaturan.target.followupTepat}%`, h('div.kpi-value', fmtNum(m.followupTepat, 0), h('small', '%')))));

      const st = App.ui.followup = Object.assign({ showAllLate: false }, App.ui.followup || {});
      const lateShown = st.showAllLate ? late : late.slice(0, 8);
      const redraw = () => App.render();
      root.append(h('div.grid.cols-2',
        cardWith('Harus dikerjakan sekarang', 'Centang = selesai hari ini · ✉ = draf pesan', h('button.btn.btn-primary.btn-sm', { onclick: () => Forms.followup() }, '+ Jadwalkan'),
          now.length + late.length ? h('div.list', [...now, ...lateShown].map((f) => fuItem(f, redraw))) : h('p.hint', 'Tidak ada yang terlambat 🎉'),
          late.length > 8 ? h('button.link', { onclick: () => { st.showAllLate = !st.showAllLate; redraw(); } }, st.showAllLate ? 'Tampilkan lebih sedikit' : `Tampilkan semua ${late.length} yang terlambat`) : null),
        card('Mendatang (7 hari)', 'Bisa dicentang lebih awal kalau sudah dikerjakan',
          next.length ? h('div.list', next.map((f) => fuItem(f, redraw))) : h('p.hint', 'Belum ada jadwal.'))));

      const cv = h('canvas'); const wk = weekKeys();
      root.append(card('Tepat waktu per minggu', 'Persentase follow-up yang dikerjakan pada hari yang dijanjikan', h('div.chart-box', cv)));
      chart(cv, { type: 'bar', data: { labels: wk.map(weekShort), datasets: [
        { label: 'Kelompok AI', data: wk.map((w) => metrics({ periode: 'm' + w, salesIds: idsOfGroup('AI') }).followupTepat), backgroundColor: COLORS.ai, borderRadius: 4 },
        { label: 'Kontrol', data: wk.map((w) => metrics({ periode: 'm' + w, salesIds: idsOfGroup('Kontrol') }).followupTepat), backgroundColor: COLORS.kontrol, borderRadius: 4 }] },
        options: { maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { boxWidth: 12 } }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmtNum(c.parsed.y, 0)}%` } } }, scales: { y: { beginAtZero: true, max: 100 } } } });
    }
  };

  // ---------- Kualitas ----------
  Pages.kualitas = {
    title: 'Kualitas & Pengaman', sub: () => '3 aturan supaya AI aman dipakai ke pelanggan',
    render(root) {
      const ids = visibleIds();
      const ins = slice({ periode: App.state.periode, salesIds: ids }).insiden;
      root.append(h('div.grid.cols-3',
        card('Aturan pengaman', null, h('ol.rules',
          h('li', h('b', 'AI tidak pernah mengirim sendiri.'), ' Sales membaca & mengedit setiap draf.'),
          h('li', h('b', 'Hanya info publik ke AI.'), ' Tidak ada no. HP, invoice, atau data pelanggan.'),
          h('li', h('b', 'Harga dari daftar harga.'), ' Diskon & termin bayar → supervisor.'))),
        card('Insiden', `${App.periodeLabel()} · target 0`, h('div.kpi-value', { style: { color: ins.length ? 'var(--bad)' : 'var(--ok)' } }, ins.length, h('small', 'kali')),
          h('p.hint', ins.length ? 'Pelajari penyebabnya dan perbaiki prompt / alur.' : 'Bersih — tidak ada kesalahan yang sampai ke pelanggan.')),
        card('Kenapa dicatat?', null, h('p.hint', 'Klaim "0 kesalahan" hanya bisa dipercaya kalau setiap kejadian dicatat. Insiden pertama biasanya menunjukkan bagian alur yang perlu dikunci, misalnya harga yang harus diambil otomatis dari daftar harga.'))));

      root.append(h('div.card',
        h('div.toolbar', h('h2', 'Catatan insiden'), h('button.btn.btn-primary', { onclick: () => Forms.insiden() }, '+ Laporkan insiden')),
        h('div', { style: { height: '10px' } }),
        table({ cols: [
          { key: 'tanggal', label: 'Tanggal', fmt: (v) => D.fmtLong(v) },
          { key: 'salesId', label: 'Sales', get: (r) => Store.salesName(r.salesId) },
          { key: 'jenis', label: 'Jenis', fmt: (v) => h('span.badge.b-bad', v) },
          { key: 'keterangan', label: 'Keterangan', sort: false }
        ], rows: ins, onRow: (r) => canEdit(r) ? Forms.insiden(r) : null })));

      root.append(h('div.card',
        h('div.card-head', h('div', h('h2', 'Daftar harga resmi'), h('p', 'Draf pesan selalu mengambil harga dari tabel ini — AI tidak boleh mengarang harga.' + (isAdmin() ? ' Klik baris untuk mengubah.' : '')))),
        table({ cols: [{ key: 'id', label: 'Kode' }, { key: 'nama', label: 'Produk' }, { key: 'harga', label: 'Harga', align: 'r', fmt: (v) => rupiah(v) }], rows: db().produk, onRow: isAdmin() ? Forms.produk : null })));
    }
  };

  // ---------- Tim ----------
  Pages.tim = {
    title: 'Tim Sales', sub: () => 'Perbandingan per orang · klik baris untuk melihat ringkasan orang itu',
    render(root) {
      const per = App.state.periode;
      const rows = db().sales.map((s) => ({ ...s, ...metrics({ periode: per, salesIds: [s.id] }) }));
      const st = App.ui.tim = Object.assign({ metric: 'jamMeja', table: { sortKey: null, dir: 1, page: 0 } }, App.ui.tim || {});
      const cv = h('canvas');
      const mDef = METRIK.find((m) => m.key === st.metric) || { label: 'Konversi', unit: '%' };
      root.append(cardWith('Bandingkan', `${mDef.label} (${mDef.unit}) · ${App.periodeLabel()}`,
        seg([['jamMeja', 'Jam meja'], ['kunjungan', 'Kunjungan'], ['jamKontak', 'Jam kontak'], ['followupTepat', 'Follow-up %'], ['konversi', 'Konversi %']], st.metric, (v) => { st.metric = v; App.render(); }),
        h('div.chart-box.sm', cv)));
      const tgt = db().pengaturan.target[st.metric];
      chart(cv, { type: 'bar', data: { labels: rows.map((r) => r.nama), datasets: [
        { label: mDef.label, data: rows.map((r) => r[st.metric]), backgroundColor: rows.map((r) => r.grup === 'AI' ? COLORS.ai : COLORS.kontrol), borderRadius: 4 },
        ...(tgt != null ? [{ type: 'line', label: 'Target', data: rows.map(() => tgt), borderColor: COLORS.target, borderDash: [5, 4], borderWidth: 1.5, pointRadius: 0 }] : [])] },
        options: { maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmtNum(c.parsed.y)}` } } }, scales: { y: { beginAtZero: true } } } });

      root.append(h('div.card', h('h2', 'Per sales'), h('div', { style: { height: '10px' } }),
        table({ cols: [
          { key: 'nama', label: 'Sales' },
          { key: 'grup', label: 'Kelompok', fmt: (v) => grupBadge(v) },
          { key: 'jamMeja', label: 'Jam di meja', align: 'r', fmt: (v) => fmtNum(v) },
          { key: 'kunjungan', label: 'Kunjungan/hari', align: 'r', fmt: (v) => fmtNum(v) },
          { key: 'jamKontak', label: 'Jam ke kontak', align: 'r', fmt: (v) => fmtNum(v) },
          { key: 'followupTepat', label: 'Follow-up tepat %', align: 'r', fmt: (v) => fmtNum(v, 0) },
          { key: 'nLead', label: 'Lead', align: 'r' },
          { key: 'nDeal', label: 'Deal', align: 'r' },
          { key: 'konversi', label: 'Konversi %', align: 'r', fmt: (v) => fmtNum(v, 0) },
          { key: 'insiden', label: 'Insiden', align: 'r' }
        ], rows, state: st.table, onRow: (r) => { if (Store.session.role === 'sales' && r.id !== Store.session.salesId) { toast('Mode sales hanya bisa membuka data sendiri.'); return; } App.setSales(r.id); App.go('ringkasan'); } })));
    }
  };

  // ---------- Pengaturan ----------
  Pages.pengaturan = {
    title: 'Pengaturan', sub: () => 'Khusus admin: target, tim, dan data',
    render(root) {
      if (!isAdmin()) { root.append(card('Khusus admin', 'Masuk sebagai Admin lewat tombol Mode Demo.')); return; }
      const P = db().pengaturan;
      const tForm = h('form.form-grid', { onsubmit: (e) => { e.preventDefault(); METRIK.forEach((m) => { P.target[m.key] = Number(tForm.elements[m.key].value); }); P.namaPerusahaan = tForm.elements.pt.value; P.pilotStart = tForm.elements.start.value; P.pilotMinggu = Number(tForm.elements.mg.value); Store.save(); toast('Pengaturan disimpan ✓'); } },
        METRIK.map((m) => h('div.form-row', h('label', `${m.label} (${m.unit})`), h('input', { type: 'number', name: m.key, step: 'any', value: P.target[m.key] }))),
        h('div.form-row', h('label', 'Nama perusahaan'), h('input', { type: 'text', name: 'pt', value: P.namaPerusahaan })),
        h('div.form-row', h('label', 'Mulai baseline (Senin)'), h('input', { type: 'date', name: 'start', value: P.pilotStart })),
        h('div.form-row', h('label', 'Lama pilot (minggu)'), h('input', { type: 'number', name: 'mg', min: 1, max: 12, value: P.pilotMinggu })),
        h('div', { style: { alignSelf: 'end' } }, h('button.btn.btn-primary', { type: 'submit' }, 'Simpan pengaturan')));
      root.append(card('Target & pilot', 'Mengubah target langsung mengubah status ✓/! di semua halaman', tForm));

      root.append(h('div.card', h('div.toolbar', h('h2', 'Tim sales'), h('button.btn.btn-primary', { onclick: () => Forms.sales() }, '+ Tambah sales')), h('div', { style: { height: '10px' } }),
        table({ cols: [{ key: 'id', label: 'ID' }, { key: 'nama', label: 'Nama' }, { key: 'grup', label: 'Kelompok', fmt: (v) => grupBadge(v) }], rows: db().sales, onRow: Forms.sales })));

      const file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: async () => {
        try { Store.importJSON(JSON.parse(await file.files[0].text())); App.refreshSalesFilter(); toast('Data diimpor ✓'); } catch (e) { toast('Gagal impor: ' + e.message); }
      } });
      const stamp = D.today();
      root.append(card('Data', 'Semua data tersimpan di browser ini (localStorage). Backup dengan Export JSON.',
        h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
          h('button.btn', { onclick: () => download(`pilot-data-${stamp}.json`, JSON.stringify(db(), null, 2), 'application/json') }, '⬇ Export JSON (backup)'),
          h('button.btn', { onclick: () => file.click() }, '⬆ Import JSON'), file,
          h('button.btn', { onclick: () => download(`followup-${stamp}.csv`, toCSV(db().followup, [{ key: 'id', label: 'ID' }, { key: 'leadId', label: 'Lead' }, { key: 's', label: 'Sales', get: (r) => Store.salesName(r.salesId) }, { key: 'jatuhTempo', label: 'Jatuh tempo' }, { key: 'selesai', label: 'Selesai' }, { key: 'catatan', label: 'Catatan' }]), 'text/csv') }, '⬇ CSV follow-up'),
          h('button.btn.btn-danger', { onclick: () => confirmBox('Kembalikan data demo?', 'Semua perubahan akan hilang dan diganti data demo awal.', () => { Store.resetDemo(); App.refreshSalesFilter(); toast('Data demo dipulihkan'); }) }, '↺ Reset ke data demo'),
          h('button.btn.btn-danger', { onclick: () => confirmBox('Kosongkan semua data?', 'Log, lead, follow-up dan insiden dihapus. Sales, produk & target tetap. Cocok untuk mulai isi sendiri dari nol.', () => { Store.clearAll(); App.setPeriode('semua'); toast('Data dikosongkan'); }, 'Kosongkan') }, '🗑 Kosongkan data'))));
    }
  };

  window.Pages = Pages; window.Forms = Forms;
})();
