// Membuat data demo (fiktif) ke data/demo-data.js
// Jalankan: node tools/generate-demo.js
// Ubah CONFIG di bawah lalu jalankan ulang untuk data yang berbeda.

const fs = require('fs');
const path = require('path');

const CONFIG = {
  seed: 7,
  pilotStart: '2026-11-02', // Senin minggu Baseline
  weeks: 5,                 // 1 minggu baseline + 4 minggu pilot
  sales: [
    { id: 's1', nama: 'Andi', grup: 'AI' },
    { id: 's2', nama: 'Rina', grup: 'AI' },
    { id: 's3', nama: 'Budi', grup: 'Kontrol' }
  ]
};

// RNG dengan seed supaya hasilnya sama setiap kali dijalankan
let s = CONFIG.seed;
const rnd = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const between = (a, b) => a + rnd() * (b - a);
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const isoTime = (d) => `${iso(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const skipWeekend = (d) => { const x = new Date(d); while (x.getDay() === 0 || x.getDay() === 6) x.setDate(x.getDate() + 1); return x; };

const produk = [
  { id: 'p1', nama: 'Udang vaname beku 1 kg', harga: 98000 },
  { id: 'p2', nama: 'Fillet kakap merah 500 g', harga: 62000 },
  { id: 'p3', nama: 'Cumi beku 1 kg', harga: 75000 },
  { id: 'p4', nama: 'Bandeng presto isi 5', harga: 45000 },
  { id: 'p5', nama: 'Bakso ikan 500 g', harga: 28000 }
];

const nama1 = ['Toko', 'Minimarket', 'Mart', 'Grosir', 'Frozen'];
const nama2 = ['Sejahtera', 'Makmur', 'Berkah', 'Sumber Rezeki', 'Amanah', 'Mandiri', 'Barokah', 'Sinar', 'Cahaya', 'Mulia', 'Bahari', 'Segar'];
const area = ['Panakkukang', 'Tamalanrea', 'Rappocini', 'Biringkanaya', 'Tallo', 'Mariso', 'Gowa', 'Maros', 'Manggala', 'Tamalate'];
const sumber = ['Referral', 'Google Ads', 'Instagram', 'Landing page'];

const start = new Date(CONFIG.pilotStart + 'T00:00');
const log = [], leads = [], followup = [], insiden = [];
let leadNo = 1, fuNo = 1, logNo = 1;

for (let w = 0; w < CONFIG.weeks; w++) {
  for (let d = 0; d < 5; d++) {
    const day = addDays(start, w * 7 + d);
    for (const sp of CONFIG.sales) {
      const ai = sp.grup === 'AI' && w > 0;
      const p = ai ? Math.min(w, 4) / 4 : 0; // progres adopsi AI 0..1

      log.push({
        id: 'l' + logNo++, tanggal: iso(day), salesId: sp.id,
        menitMeja: Math.round(210 - p * 130 + between(-15, 15)),
        kunjungan: Math.max(1, Math.round(3 + p * 2 + between(-0.6, 0.6))),
        catatan: ''
      });

      const nLead = pick([1, 2, 2, 3]);
      for (let k = 0; k < nLead; k++) {
        const masuk = new Date(day); masuk.setHours(Math.floor(between(8, 16)), Math.floor(between(0, 59)));
        const jamKontak = (48 - p * 44) * between(0.75, 1.25);
        const kontak = new Date(masuk.getTime() + jamKontak * 3600e3);
        const skor = { ukuran: Math.floor(between(0, 4)), rute: Math.floor(between(0, 4)), produk: Math.floor(between(0, 4)) };
        const total = skor.ukuran + skor.rute + skor.produk;
        const r = rnd() + total / 18 + p * 0.1;
        const status = r > 1.15 ? 'Deal' : r > 0.95 ? 'Negosiasi' : r > 0.75 ? 'Kunjungan' : r > 0.4 ? 'Dihubungi' : (rnd() < 0.5 ? 'Gugur' : 'Dihubungi');
        const lead = {
          id: 'L' + String(leadNo++).padStart(3, '0'),
          toko: `${pick(nama1)} ${pick(nama2)} ${pick(area)}`,
          tipe: rnd() < 0.6 ? 'Minimarket' : 'Reseller online',
          area: pick(area), sumber: pick(sumber), salesId: sp.id,
          produkId: pick(produk).id,
          masuk: isoTime(masuk), kontakPertama: isoTime(kontak),
          skor, status, catatan: ''
        };
        leads.push(lead);

        if (status !== 'Gugur') {
          const nFu = pick([1, 1, 2]);
          for (let f = 0; f < nFu; f++) {
            const due = skipWeekend(addDays(kontak, 2 + f * 3 + Math.floor(between(0, 2))));
            const rate = 0.4 + p * 0.55;
            const today = new Date('2026-12-06T00:00');
            let selesai = null;
            if (due < today) selesai = rnd() < rate ? iso(due) : (rnd() < 0.7 ? iso(skipWeekend(addDays(due, 1 + Math.floor(between(0, 3))))) : null);
            followup.push({ id: 'F' + String(fuNo++).padStart(3, '0'), leadId: lead.id, salesId: sp.id, jatuhTempo: iso(due), selesai, catatan: f === 0 ? 'Kirim penawaran & tanya jadwal kunjungan' : 'Cek keputusan order pertama' });
          }
        }
      }
    }
  }
}

insiden.push({ id: 'I001', tanggal: iso(addDays(start, 9)), salesId: 's2', jenis: 'Harga salah', keterangan: 'Draf AI memakai harga lama udang vaname (Rp 92.000). Dikoreksi ke pelanggan hari itu juga.' });

const data = {
  versi: 1,
  dibuat: new Date().toISOString(),
  catatan: 'DATA DEMO FIKTIF untuk uji konsep. PT Laut Timur Pangan adalah perusahaan fiktif.',
  pengaturan: {
    namaPerusahaan: 'PT Laut Timur Pangan',
    pilotStart: CONFIG.pilotStart,
    pilotMinggu: 4,
    target: { jamMeja: 1.5, kunjungan: 5, jamKontak: 8, followupTepat: 95, insiden: 0 }
  },
  sales: CONFIG.sales,
  produk, log, leads, followup, insiden,
  rincianTugas: [
    { tugas: 'Riset toko', sebelum: 60, sesudah: 20 },
    { tugas: 'Catatan setelah telepon', sebelum: 45, sesudah: 15 },
    { tugas: 'Pesan pertama', sebelum: 40, sesudah: 15 },
    { tugas: 'Follow-up', sebelum: 35, sesudah: 15 },
    { tugas: 'Persiapan kunjungan', sebelum: 30, sesudah: 15 }
  ]
};

const out = path.join(__dirname, '..', 'data', 'demo-data.js');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, '// Data demo fiktif. Boleh diedit langsung, atau buat ulang dengan: node tools/generate-demo.js\nwindow.DEMO_DATA = ' + JSON.stringify(data, null, 2) + ';\n');
console.log(`OK: ${log.length} log, ${leads.length} lead, ${followup.length} follow-up -> ${out}`);
