'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const Firm = require(path.join(ROOT, 'src/firm.js'));
global.Firm = Firm;
const Engine = require(path.join(ROOT, 'src/engine.js'));
global.Engine = Engine;
const Slownik = require(path.join(ROOT, 'src/slownik.js'));
global.Slownik = Slownik;
const Receipts = require(path.join(ROOT, 'src/receipts.js'));
global.Receipts = Receipts;
const Bank = require(path.join(ROOT, 'src/bank.js'));
global.Bank = Bank;
const Insights = require(path.join(ROOT, 'src/insights.js'));
const Ai = require(path.join(ROOT, 'src/ai.js'));
const Mail = require(path.join(ROOT, 'src/mail.js'));

test('wszystkie pliki JS (src, web, docs) przechodzą node --check', () => {
  for (const dir of ['src', 'web', 'docs']) {
    for (const f of fs.readdirSync(path.join(ROOT, dir))) {
      if (!f.endsWith('.js')) continue;
      const r = cp.spawnSync(process.execPath, ['--check', path.join(ROOT, dir, f)], { encoding: 'utf8' });
      assert.equal(r.status, 0, `Błąd składni w ${dir}/${f}: ${r.stderr}`);
    }
  }
});

test('build.py generuje poprawne docs/sw.js (tylko ukośniki /, bez ciężkich bibliotek) i UTF-8', () => {
  const sw = fs.readFileSync(path.join(ROOT, 'docs/sw.js'), 'utf8');
  const m = sw.match(/CORE = (\[[^\n]+\])/);
  assert.ok(m, 'Brak listy CORE w docs/sw.js');
  const core = JSON.parse(m[1]);
  assert.ok(core.includes('./') && core.includes('app.js'));
  for (const entry of core) {
    assert.ok(!entry.includes('\\'), `Odwrotny ukośnik w CORE: ${entry}`);
    assert.ok(!/^vendor\/(core|tesseract|worker|pol|pdf)/.test(entry), `Ciężki plik w CORE: ${entry}`);
  }
  const html = fs.readFileSync(path.join(ROOT, 'docs/index.html'), 'utf8');
  assert.ok(html.includes('Wczytuję Twoje dane'), 'Uszkodzone polskie znaki w docs/index.html');
  for (const sub of ['src', 'web']) {
    for (const f of fs.readdirSync(path.join(ROOT, sub))) {
      if (f === 'index.html' || f === 'sw.js' || f.endsWith('.png')) continue;
      const a = fs.readFileSync(path.join(ROOT, sub, f));
      const b = fs.readFileSync(path.join(ROOT, 'docs', f));
      assert.deepEqual(b, a, `docs/${f} nie jest zsynchronizowane z ${sub}/${f}`);
    }
  }
});

test('Engine.jarFlow działa dla skarbonki z krokiem bez daty from', () => {
  const s = Engine.normalize({
    settings: { start: '2026-01', end: '2026-06' },
    jars: [{ id: 'j1', name: 'Wakacje', amt: 1000, steps: [{ from: '', amt: 500 }] }]
  });
  const f = Engine.jarFlow(s, s.jars[0], '2026-06');
  assert.equal(f.c['2026-01'], 500);
  assert.equal(f.c['2026-06'], 500);
  assert.equal(f.bal, 4000);
  // przed startem (jarHeld) nie powinno podwajać wpłat
  const pre = Engine.jarFlow(s, s.jars[0], '2025-12');
  assert.equal(pre.bal, 1000);
});

test('Engine.compute uwzględnia used przed policzeniem odsetek w 1. miesiącu', () => {
  const s = Engine.normalize({
    settings: { start: '2026-01', end: '2026-02', round: 0, cashRate: 12, accD: '2026-01-15' },
    accounts: [{ id: 'a1', name: 'Konto', amt: 10000, now: true }],
    groups: [{ id: 'g1', name: 'Wydatki', type: 'out' }],
    streams: [{ id: 's1', name: 'Jedzenie', grp: 'g1', steps: [{ from: '2026-01', amt: 2000 }] }],
    tx: { '2026-01': [{ id: 't1', d: '2026-01-10', cat: 's1', amt: 1000 }] }
  });
  const c = Engine.compute(s);
  // bal skorygowane o used = 10000 + 1000 = 11000; odsetki 12%/12 = 1% -> 110 zł; net = 110 - 2000 = -1890; plan = 9110
  assert.equal(c.rows[0].used, 1000);
  assert.equal(c.rows[0].bal, 9110);
});

test('Engine.diff i Engine.patch poprawnie łączą niezależne zmiany', () => {
  const base = [{ id: '1', name: 'A', amt: 10 }, { id: '2', name: 'B', amt: 20 }];
  const devA = [{ id: '1', name: 'A', amt: 15 }, { id: '2', name: 'B', amt: 20 }];
  const devB = [{ id: '1', name: 'A', amt: 10 }, { id: '2', name: 'B', amt: 25 }, { id: '3', name: 'C', amt: 30 }];
  const merged = Engine.patch(devB, Engine.diff(base, devA));
  assert.deepEqual(merged, [{ id: '1', name: 'A', amt: 15 }, { id: '2', name: 'B', amt: 25 }, { id: '3', name: 'C', amt: 30 }]);
});

test('Bank.read nie wstawia fałszywego salda 0 i rozpoznaje Alior ze spacjami w IBAN', () => {
  const csv = [
    'Numer rachunku;12 2490 0005 0000 4000 1234 5678',
    'Saldo poczatkowe;',
    'Data operacji;Opis operacji;Kwota;Waluta',
    '2026-12-01;Zakup Biedronka;-50,00;PLN'
  ].join('\n');
  const r = Bank.read(csv);
  assert.equal(r.name, 'Alior');
  assert.deepEqual(r.led.pts, {});
  assert.equal(r.ops.length, 1);
  assert.equal(r.ops[0].nm, 'Biedronka');
  assert.equal(r.ops[0].amt, 50);

  // prawdziwe saldo 0,00 powinno nadal działać
  const csvZero = [
    'Saldo poczatkowe;0,00',
    'Data operacji;Opis operacji;Kwota;Waluta',
    '2026-12-01;Zakup Lidl;-20,00;PLN'
  ].join('\n');
  const r0 = Bank.read(csvZero);
  assert.deepEqual(r0.led.pts['2026-11-30'], [0]);
});

test('Receipts.text parsuje paragony z Lidla >= 1000 zł, a Receipts.clean radzi sobie z przecinkami', () => {
  const lidl = 'Lidl\n2026-12-01\nRower miejski 1050,00 A\nSuma PLN 1 050,00\n';
  const parsed = Receipts.text(lidl);
  assert.ok(parsed);
  assert.equal(parsed.shop, 'Lidl');
  assert.equal(parsed.total, 1050);

  const cleaned = Receipts.clean({
    shop: 'Lidl',
    date: '2026-12-01',
    total: '1 050,50',
    lines: [{ n: 'Rower', a: '1 050,50', q: '1', c: 'sport', k: 'sport i auto' }]
  }, '2026-12-31');
  assert.ok(cleaned);
  assert.equal(cleaned.total, 1050.5);
  assert.equal(cleaned.lines[0].a, 1050.5);
});

test('Receipts.fiscal obsługuje storno, rabat i kaucję', () => {
  const j = {
    headerTextLines: 'JERONIMO MARTINS POLSKA',
    date: '2026-12-10T12:00:00Z',
    body: [
      { sellLine: { name: 'Mleko 1L C', vatId: 'C', total: 499, quantity: '1' } },
      { discountLine: { isPercent: false, isDiscount: true, value: 100 } },
      { sellLine: { name: 'Błąd', vatId: 'A', total: 999, quantity: '1' } },
      { sellLine: { name: 'Błąd', vatId: 'A', total: 999, isStorno: true } }
    ],
    fiscalTotal: 399,
    totalWithPacks: 449
  };
  const r = Receipts.fiscal(j);
  assert.equal(r.shop, 'Biedronka');
  assert.equal(r.total, 4.49);
  assert.equal(r.lines.length, 2);
  assert.equal(r.lines[0].a, 3.99);
  assert.equal(r.lines[1].n, 'Kaucja');
  assert.equal(r.lines[1].a, 0.5);
});

test('Firm.book nie dzieli przez zero gdy zapłacony PIT = 0 i liczy ryczałt/dni robocze', () => {
  const fb = Firm.book({
    form: 'ryczalt',
    start: '2026-01',
    ops: [
      { t: 'inv', nm: 'Klient', per: '2026-01', d: '2026-01-31', amt: 12300, vat: 2300 },
      { t: 'pit', per: '2026-01', d: '2026-02-20', amt: 0 }
    ]
  }, [], [], '2026-03-01');
  assert.equal(Number.isFinite(fb.rate.Klient), true);
  assert.equal(fb.months.length, 1);
  // 2026-06-20 to sobota -> termin 20. przechodzi na poniedziałek 2026-06-22
  assert.equal(Firm.due('2026-06', 20), '2026-06-22');
});

test('Insights, Ai i Mail: redakcja PII, halucynacje liczb i OKI', () => {
  const red = Mail.redact('Kontakt: jan@example.com, tel. +48 600 123 456, konto PL 12 3456 7890 1234 5678 9012 3456, PESEL 90010112345 https://sklep.pl/x');
  assert.ok(!red.includes('jan@example.com'));
  assert.ok(!red.includes('600 123 456'));
  assert.ok(!red.includes('90010112345'));
  assert.ok(!red.includes('https://'));

  const odd = Ai.odd({ a: 'Wydałeś 999 zł na kawę.', p: [] }, { sum: 120 });
  assert.deepEqual(odd, ['999']);

  const oki = Insights.okiTax({ inv: 80000, sav: 30000, bez: 0 }, 0.85, 100000, 25000);
  // ex = min(100000, 80000 + min(30000, 25000)) = 100000; base = 110000 - 100000 = 10000; tax = 85
  assert.equal(oki.ex, 100000);
  assert.equal(oki.base, 10000);
  assert.equal(oki.tax, 85);
});

test('cloud.js czyści fin-bank i fin-ai przy wylogowaniu i zachowuje own[id] przy błędzie sieci', () => {
  const cloud = fs.readFileSync(path.join(ROOT, 'web/cloud.js'), 'utf8');
  assert.ok(cloud.includes("'fin-bank'") && cloud.includes("'fin-ai'"), 'Brak czyszczenia fin-bank/fin-ai przy wylogowaniu');
  assert.ok(cloud.includes("e?.code === 'permission-denied'") && cloud.includes('setTimeout(redo, 5000, id)'), 'Błąd sieci w write() powinien planować redo');
  assert.ok(cloud.includes("if (problem) { problem = ''; banner(); }"), 'sent() powinno ukrywać baner po udanym zapisie');
  const app = fs.readFileSync(path.join(ROOT, 'src/app.js'), 'utf8');
  assert.ok(!app.includes("h.name === 'From'"), 'Nagłówek From w app.js powinien być porównywany bez wrażliwości na wielkość liter');
});
