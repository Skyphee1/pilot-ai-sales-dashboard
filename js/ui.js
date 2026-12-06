// Komponen UI kecil: elemen, toast, modal, form, drawer, chart, tabel.
(function () {
  // h('div.card', {onclick}, child1, child2...)
  function h(tag, attrs, ...kids) {
    const [name, ...cls] = tag.split('.');
    const el = document.createElement(name || 'div');
    if (cls.length) el.className = cls.join(' ');
    if (attrs != null && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) { kids.unshift(attrs); attrs = null; }
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className += ' ' + v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'html') el.innerHTML = v; // hanya untuk teks statis milik kita sendiri
      else if (k in el && k !== 'list') { try { el[k] = v; } catch (e) { el.setAttribute(k, v); } }
      else el.setAttribute(k, v === true ? '' : v);
    }
    kids.flat(Infinity).forEach((c) => { if (c == null || c === false) return; el.append(c instanceof Node ? c : document.createTextNode(String(c))); });
    return el;
  }

  function toast(msg) {
    const t = h('div.toast', msg);
    document.getElementById('toasts').append(t);
    setTimeout(() => t.remove(), 3200);
  }

  // ---------- Modal ----------
  const modal = document.getElementById('modal');
  const box = document.getElementById('modal-box');
  function openModal({ title, sub, body, foot }) {
    box.replaceChildren(
      h('div.modal-head', h('h3', title), sub ? h('p', sub) : null),
      h('div.modal-body', body),
      foot ? h('div.modal-foot', foot) : null
    );
    modal.hidden = false;
    const f = box.querySelector('input, select, textarea, button'); if (f) f.focus();
  }
  function closeModal() { modal.hidden = true; box.replaceChildren(); }
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (!modal.hidden) closeModal(); else closeDrawer(); } });

  // ---------- Form builder ----------
  // fields: [{name,label,type:'text|number|date|datetime|select|textarea|range',options:[[v,l]],value,required,min,max,step,hint,half}]
  function openForm({ title, sub, fields, submitLabel = 'Simpan', onSubmit, extra, onInput }) {
    const form = h('form');
    const rows = [];
    let grid = null;
    fields.forEach((f) => {
      const id = 'f_' + f.name;
      let input;
      if (f.type === 'select') {
        input = h('select', { id, name: f.name, required: f.required });
        f.options.forEach(([v, l]) => input.append(h('option', { value: v }, l)));
        if (f.value != null) input.value = f.value;
      } else if (f.type === 'textarea') {
        input = h('textarea', { id, name: f.name, rows: 3, required: f.required, placeholder: f.placeholder || '' });
        input.value = f.value || '';
      } else if (f.type === 'range') {
        const out = h('output', String(f.value ?? 0));
        const r = h('input', { type: 'range', id, name: f.name, min: f.min ?? 0, max: f.max ?? 3, step: 1, value: f.value ?? 0, oninput: () => { out.value = r.value; } });
        input = h('div.range-row', r, out);
      } else {
        input = h('input', { id, name: f.name, type: f.type === 'datetime' ? 'datetime-local' : (f.type || 'text'), required: f.required, min: f.min, max: f.max, step: f.step, placeholder: f.placeholder || '' });
        if (f.value != null) input.value = f.value;
      }
      const row = h('div.form-row', h('label', { for: id }, f.label, f.hint ? h('span.hint', ' · ' + f.hint) : null), input);
      if (f.half) { if (!grid) { grid = h('div.form-grid'); rows.push(grid); } grid.append(row); if (grid.children.length === 2) grid = null; }
      else { grid = null; rows.push(row); }
    });
    form.append(...rows);
    if (extra) form.append(extra);
    const read = () => {
      const o = {};
      fields.forEach((f) => { const el = form.elements[f.name]; let v = el.value; if (f.type === 'number' || f.type === 'range') v = v === '' ? null : Number(v); o[f.name] = v; });
      return o;
    };
    if (onInput) { form.addEventListener('input', () => onInput(read(), form)); setTimeout(() => onInput(read(), form)); }
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const res = onSubmit(read());
      if (res !== false) closeModal();
    });
    const btnSave = h('button.btn.btn-primary', { type: 'submit' }, submitLabel);
    btnSave.setAttribute('form', 'modal-form'); form.id = 'modal-form';
    openModal({ title, sub, body: form, foot: [h('button.btn', { type: 'button', onclick: closeModal }, 'Batal'), btnSave] });
  }

  function confirmBox(title, text, onYes, yesLabel = 'Ya, lanjutkan') {
    openModal({
      title, sub: text, body: null,
      foot: [h('button.btn', { onclick: closeModal }, 'Batal'), h('button.btn.btn-danger', { onclick: () => { closeModal(); onYes(); } }, yesLabel)]
    });
  }

  // ---------- Drawer ----------
  const drawer = document.getElementById('drawer');
  const backdrop = document.getElementById('drawer-backdrop');
  function openDrawer({ title, sub, body, foot }) {
    drawer.replaceChildren(
      h('div.drawer-head', h('div', h('h3', title), sub ? h('div.hint', sub) : null), h('button.btn.btn-sm', { onclick: closeDrawer, 'aria-label': 'Tutup' }, '✕')),
      h('div.drawer-body', body),
      foot ? h('div.drawer-foot', foot) : null
    );
    drawer.hidden = false; backdrop.hidden = false;
  }
  function closeDrawer() { drawer.hidden = true; backdrop.hidden = true; }
  backdrop.addEventListener('click', closeDrawer);

  // ---------- Chart ----------
  const charts = [];
  function chart(canvas, config) {
    if (!window.Chart) { canvas.replaceWith(h('div.empty', 'Grafik butuh koneksi internet (Chart.js dari CDN).')); return null; }
    Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
    Chart.defaults.color = '#667085';
    Chart.defaults.borderColor = '#eef0f3';
    const c = new Chart(canvas, config); charts.push(c); return c;
  }
  function destroyCharts() { while (charts.length) charts.pop().destroy(); }
  const COLORS = { ai: '#2563eb', kontrol: '#ea8a1a', target: '#98a2b3', muted: '#cbd2dc', hot: '#c0262d', warm: '#d97706', cold: '#64748b', ok: '#15803d' };
  const SALES_COLORS = ['#2563eb', '#0f9488', '#ea8a1a', '#7c3aed', '#db2777', '#4b5563'];

  // ---------- Tabel yang bisa di-sort ----------
  // cols: [{key,label,get(row),fmt(v,row),align:'r',sort:true}]
  function table({ cols, rows, onRow, rowClass, pageSize = 0, state }) {
    state = state || { sortKey: null, dir: 1, page: 0 };
    const wrap = h('div');
    function render() {
      let data = rows.slice();
      if (state.sortKey) {
        const c = cols.find((x) => x.key === state.sortKey);
        data.sort((a, b) => { const va = c.get ? c.get(a) : a[c.key]; const vb = c.get ? c.get(b) : b[c.key]; return (va > vb ? 1 : va < vb ? -1 : 0) * state.dir; });
      }
      const total = data.length;
      const pages = pageSize ? Math.max(1, Math.ceil(total / pageSize)) : 1;
      if (state.page >= pages) state.page = pages - 1;
      if (pageSize) data = data.slice(state.page * pageSize, (state.page + 1) * pageSize);
      const thead = h('thead', h('tr', cols.map((c) => h('th', {
        class: (c.align === 'r' ? 'r ' : '') + (c.sort !== false ? 'sortable' : ''),
        onclick: c.sort !== false ? () => { state.dir = state.sortKey === c.key ? -state.dir : 1; state.sortKey = c.key; render(); } : null
      }, c.label, state.sortKey === c.key ? (state.dir > 0 ? ' ▲' : ' ▼') : ''))));
      const tbody = h('tbody');
      if (!data.length) tbody.append(h('tr', h('td.empty', { colSpan: cols.length }, 'Belum ada data untuk filter ini.')));
      data.forEach((r) => {
        const tr = h('tr', { class: (onRow ? 'click ' : '') + (rowClass ? rowClass(r) || '' : ''), onclick: onRow ? () => onRow(r) : null },
          cols.map((c) => { const v = c.get ? c.get(r) : r[c.key]; const out = c.fmt ? c.fmt(v, r) : v; return h('td', { class: c.align === 'r' ? 'r' : '' }, out ?? '—'); }));
        tbody.append(tr);
      });
      const pager = pageSize && pages > 1 ? h('div.pager',
        h('span', `${state.page * pageSize + 1}–${Math.min(total, (state.page + 1) * pageSize)} dari ${total}`),
        h('div', h('button.btn.btn-sm', { disabled: state.page === 0, onclick: () => { state.page--; render(); } }, '‹ Sebelumnya'), ' ',
          h('button.btn.btn-sm', { disabled: state.page >= pages - 1, onclick: () => { state.page++; render(); } }, 'Berikutnya ›'))) : null;
      wrap.replaceChildren(h('div.table-wrap', h('table.tbl', thead, tbody)), pager);
    }
    render();
    return wrap;
  }

  function download(name, text, type = 'text/plain') {
    const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
    document.body.append(a); a.click(); a.remove();
  }
  function toCSV(rows, cols) {
    const esc = (v) => { v = v == null ? '' : String(v); return /[",\n;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    return [cols.map((c) => esc(c.label)).join(','), ...rows.map((r) => cols.map((c) => esc(c.get ? c.get(r) : r[c.key])).join(','))].join('\n');
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast('Disalin ke clipboard'); }
    catch (e) { toast('Gagal menyalin — salin manual dari kotak teks.'); }
  }

  window.UI = { h, toast, openModal, closeModal, openForm, confirmBox, openDrawer, closeDrawer, chart, destroyCharts, COLORS, SALES_COLORS, table, download, toCSV, copy };
})();
