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
global.Insights = Insights;
const Ai = require(path.join(ROOT, 'src/ai.js'));
const Mail = require(path.join(ROOT, 'src/mail.js'));
const Ui = require(path.join(ROOT, 'src/ui.js'));
global.Ui = Ui;
const Ledger = require(path.join(ROOT, 'src/ledger.js'));
global.Ledger = Ledger;
const Pay = require(path.join(ROOT, 'src/pay.js'));
global.Pay = Pay;
const Cloud = require(path.join(ROOT, 'web/cloud.js'));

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
  assert.ok(cloud.includes("if (problem) { problem = ''; banner(); }"), 'onProblem powinno ukrywać baner po udanym zapisie');
  assert.ok(cloud.includes('snap.data()?.b?.toUint8Array()'), 'kop.get powinno bezpiecznie sprawdzać pole b');
  assert.ok(cloud.includes('if (own[id]?.n === n) vals[id] = prevV'), 'write() powinno cofać vals[id] przy błędzie zapisu');
  const app = fs.readFileSync(path.join(ROOT, 'src/app.js'), 'utf8');
  assert.ok(!app.includes("h.name === 'From'"), 'Nagłówek From w app.js powinien być porównywany bez wrażliwości na wielkość liter');
});

test('Engine: jarFlow z pustym pierwszym krokiem i ov oraz koszt remontu kredytu bez/ze skarbonką', () => {
  const s1 = Engine.normalize({
    settings: { start: '2026-01', end: '2026-06', round: 0 },
    jars: [{ id: 'j1', name: 'Remont', amt: 100, steps: [{ from: '', amt: 0 }, { from: '2026-04', amt: 500 }], ov: { '2026-02': 200 } }]
  });
  const f = Engine.jarFlow(s1, s1.jars[0], '2026-06');
  assert.equal(f.c['2026-02'], 200);
  assert.equal(f.c['2026-04'], 500);
  assert.equal(f.bal, 1800);

  // Kredyt BEZ skarbonki: buy powinno zawierać down + costs + rem
  const s2 = Engine.normalize({
    settings: { start: '2026-01', end: '2026-03', round: 0 },
    accounts: [{ id: 'a1', name: 'Konto', amt: 200000, now: true }],
    groups: [{ id: 'g1', name: 'Dom', type: 'out' }],
    loans: [{ id: 'l1', name: 'Hipoteka', grp: 'g1', amount: 400000, down: 50000, costs: 10000, rem: 25000, buy: '2026-02', first: '2026-03', term: 120, rates: [{ from: '', amt: 6 }] }]
  });
  const c2 = Engine.compute(s2);
  assert.equal(c2.byM['2026-02'].v['l1:buy'], 85000);

  // Kredyt ZE skarbonką: rem nie powinno być policzone podwójnie
  const s3 = Engine.normalize({
    settings: { start: '2026-01', end: '2026-03', round: 0 },
    accounts: [{ id: 'a1', name: 'Konto', amt: 200000, now: true }],
    groups: [{ id: 'g1', name: 'Dom', type: 'out' }],
    jars: [{ id: 'j1', name: 'Wkład', amt: 50000, steps: [] }],
    loans: [{ id: 'l1', name: 'Hipoteka', grp: 'g1', jar: 'j1', price: 500000, costs: 10000, rem: 25000, buy: '2026-02', first: '2026-03', term: 120, rates: [{ from: '', amt: 6 }] }]
  });
  const c3 = Engine.compute(s3);
  assert.equal(c3.byM['2026-02'].v['l1:buy'], 0);
});

test('Firm.book liczy zdrowotną według formy opodatkowania (liniowy/skala vs ryczałt)', () => {
  const ops = [{ t: 'inv', nm: 'Klient', per: '2026-03', d: '2026-03-31', amt: 24600, vat: 4600 }];
  const lin = Firm.book({ form: 'liniowy', start: '2026-01', ulga: true, costs: 0, ops }, [], [], '2026-04-01');
  const ska = Firm.book({ form: 'skala', start: '2026-01', ulga: true, costs: 0, ops }, [], [], '2026-04-01');
  const ryc = Firm.book({ form: 'ryczalt', start: '2026-01', ulga: true, costs: 0, ops }, [], [], '2026-04-01');
  // 20 000 netto -> liniowy 4.9% = 980, skala 9% = 1800, ryczałt h1 = 498.35
  assert.equal(lin.months[0].it.find(x => x.t === 'zus').amt, 980);
  assert.equal(ska.months[0].it.find(x => x.t === 'zus').amt, 1800);
  assert.equal(ryc.months[0].it.find(x => x.t === 'zus').amt, 498.35);
});

test('Receipts.text parsuje pozycje >= 1000 zł ze spacją tysięczną', () => {
  const lidl = 'Lidl\n2026-12-01\nRower miejski 1 050,00 A\nSuma PLN 1 050,00\n';
  const r = Receipts.text(lidl);
  assert.ok(r);
  assert.equal(r.lines[0].n, 'Rower miejski');
  assert.equal(r.lines[0].a, 1050);
  assert.equal(r.total, 1050);
});

test('Bank.read nie zaczytuje kolejnego wiersza z etykietą jako salda, ale czyta mBankowe saldo z następnego wiersza', () => {
  const csvWithNextLabel = [
    'Saldo poczatkowe;',
    'Numer rachunku;12 2490 0005 0000 4000 1234 5678',
    'Data operacji;Opis operacji;Kwota;Waluta',
    '2026-12-01;Zakup Biedronka;-50,00;PLN'
  ].join('\n');
  const r1 = Bank.read(csvWithNextLabel);
  assert.deepEqual(r1.led.pts, {});

  const csvMbankNextRow = [
    '#Saldo poczatkowe',
    '1 234,56 PLN',
    'Data operacji;Opis operacji;Kwota;Waluta',
    '2026-12-01;Zakup Lidl;-20,00;PLN'
  ].join('\n');
  const r2 = Bank.read(csvMbankNextRow);
  assert.deepEqual(r2.led.pts['2026-11-30'], [1234.56]);
});

test('Ai i Mail obsługują kwoty z przecinkiem i redakcję PII z twardą spacją (NBSP)', () => {
  const exp = Ai.added([{ amt: '1 050,50', my: '525,25', who: 'Jan', d: '2026-12-01', n: 'Rower', c: 'sport' }], { today: '2026-12-31', cats: [{ id: 'sport', name: 'Sport' }] });
  assert.equal(exp.length, 1);
  assert.equal(exp[0].amt, 1050.5);
  assert.equal(exp[0].my, 525.25);

  const ctr = Ai.signed({ name: 'Acme', mode: 'godz', rate: '150,50', days: '14', vat: '23', hours: '160' });
  assert.equal(ctr.rate, 150.5);
  assert.equal(ctr.hours, 160);

  const hrs = Ai.worked([{ d: '2026-12-02', h: '7,5' }], '2026-12');
  assert.deepEqual(hrs, [{ d: '2026-12-02', h: 7.5 }]);

  const pill = Ai.pill({ firm: 'X', name: 'Magnez', pack: '120', dose: '2', price: '49,90' });
  assert.equal(pill.price, 49.9);

  const zw = Mail.gave({ typ: 'zwrot', shop: 'Allegro', a: '1 234,56', done: true });
  assert.equal(zw.a, 1234.56);

  const red = Mail.redact('Konto: PL\u00a012\u00a03456\u00a07890\u00a01234\u00a05678\u00a09012\u00a03456, tel. (+48)\u00a0600\u00a0123\u00a0456, stacj. tel. 22 123 45 67');
  assert.ok(!red.includes('3456'));
  assert.ok(!red.includes('600'));
  assert.ok(!red.includes('123 45 67'));

  assert.equal(Slownik.place('Stara Pączkarnia')?.k, 'słodycze i przekąski');
});

test('app.js i moduły src/: kluczowe zabezpieczenia synchronizacji, XSS i logiki są na miejscu', () => {
  const app = fs.readFileSync(path.join(ROOT, 'src/app.js'), 'utf8');
  const ui = fs.readFileSync(path.join(ROOT, 'src/ui.js'), 'utf8');
  assert.ok(app.includes('catch (e) { base[k] = was; fails[k] = 1;'), 'flush() powinno przywracać base[k] przy błędzie');
  assert.ok(ui.includes('return Number.isFinite(r) ? r : NaN;') && Number.isNaN(Ui.num('10/0')), 'num() powinno odrzucać Infinity przy dzieleniu przez 0');
  assert.ok(app.includes('if (i < 0) return;'), 'A.del powinno ignorować brak elementu zamiast splice(-1, 1)');
  assert.ok(app.includes('const doneIds = new Set(B.ops.map(o => o.id)); bqDone('), 'A.bksave powinno zachowywać nieprzetworzone operacje w fin-bank');
  assert.ok(app.includes('const b = pay || mailBank(s, q, took);'), 'A.rcsave powinno ponownie użyć znalezionego pay');
  assert.ok(app.includes("if (!(v > 0)) return toast('Wpisz kwotę.')"), 'A.txsave powinno blokować ujemne kwoty');
  assert.ok(app.includes('if (old?.zw || old?.zf || old?.zs)'), 'A.txsave powinno przeliczać zamrożony zwrot (zf)');
  assert.ok(app.includes('/^(allegro|amazon|al|gm):/'), 'isWeb powinno obejmować zakupy Allegro z Gmaila');
  assert.ok(app.includes("const c = esc(q.cur || 'zł')"), 'D.kont powinno escapować walutę');
  assert.ok(app.includes("esc(oz.name)"), 'D.spl powinno escapować nazwę kategorii');
  assert.ok(app.includes('esc(fxT(g.fx))') && app.includes('esc(fxSay(cur.fx))'), 'ZV.paragony powinno escapować walutę');
});

test('Nowe UI fintech: domyślny automatyczny motyw dzień/noc, palety i wygładzone wykresy', () => {
  const def = Engine.normalize(null);
  assert.equal(def.settings.skin, 'auto', 'Domyślny motyw powinien być automatyczny (dzień/noc)');
  const app = fs.readFileSync(path.join(ROOT, 'src/app.js'), 'utf8');
  assert.ok(Ui.SKINS.some(s => s[0] === 'auto') && Ui.SKINS.some(s => s[0] === 'jasny') && Ui.SKINS.some(s => s[0] === 'noc'), 'Brak motywów auto/jasny/noc w Ui.SKINS');
  assert.ok(app.includes("matchMedia('(prefers-color-scheme: dark)')"), 'Brak nasłuchiwania systemowego trybu ciemnego');
  assert.ok(typeof Ui.curve === 'function' && Ui.curve([[0, 10], [10, 20], [20, 15]]).includes('C') && app.includes('linearGradient id="cg-'), 'Wykresy powinny używać wygładzonej krzywej i gradientów');
  const css = fs.readFileSync(path.join(ROOT, 'src/style.css'), 'utf8');
  assert.ok(css.includes('body[data-skin=jasny]') && css.includes('body[data-skin=noc]') && css.includes('prefers-color-scheme:dark'), 'Brak reguł dzień/noc w style.css');
  assert.equal((css.match(/\{/g) || []).length, (css.match(/\}/g) || []).length, 'Niezamknięty nawias klamrowy w style.css');
});

// ---------- wyciągi CSV i przypadki brzegowe (dane zmyślone) ----------
const APP = fs.readFileSync(path.join(ROOT, 'src/app.js'), 'utf8').replace(/\r\n/g, '\n');
const LEDGER_SRC = fs.readFileSync(path.join(ROOT, 'src/ledger.js'), 'utf8').replace(/\r\n/g, '\n');
const sum = (L, f) => L.reduce((a, x) => a + (+f(x) || 0), 0);

test('CSV: eksport z aplikacji nie jest wyciągiem z banku', () => {
  const wyd = '\ufeff"Data";"Pozycja";"Kwota";"Sklep";"Notatka"\r\n2026-12-01;"Jedzenie";12,5;"Sklep A";""\r\n2026-12-02;"Dom";40;"Sklep B";""';
  assert.equal(Bank.read(wyd), null);
  assert.ok(Ledger.ownCsv(wyd));
  assert.ok(Ledger.ownCsv('\ufeff"Miesiąc";"Wypłata";"Saldo";"Faktyczne saldo"\r\n2026-12;1;2;3'));
  assert.ok(!Ledger.ownCsv('Data operacji;Opis operacji;Kwota\n2026-12-01;X;-1,00'));
});

test('CSV: VeloBank, dni z jedną cyfrą i różne zapisy kwot', () => {
  const r = Bank.read(['VeloBank;;;', 'Data operacji;Opis operacji;Kwota;Waluta', '1.12.2026;Sklep Testowy;-1.234,56;PLN', '2.12.2026;Kwiaciarnia;(12,30);PLN', '3.12.2026;Apteka;45,00-;PLN', '9.12.2026;Zwrot;10,00;PLN'].join('\n'));
  assert.equal(r.name, 'VeloBank');
  assert.deepEqual(r.ops.map(o => [o.d, o.amt]), [['2026-12-01', 1234.56], ['2026-12-02', 12.3], ['2026-12-03', 45], ['2026-12-09', 10]]);
  assert.deepEqual(r.led.o.map(o => o.a), [-1234.56, -12.3, -45, 10]);
});

test('CSV: daty amerykańskie MM/DD tylko wtedy, gdy plik to potwierdza', () => {
  const mk = L => Bank.read(['Date,Type,Description,Amount,Currency', ...L.map(d => `${d},Card,Sklep,-5.00,PLN`)].join('\n')).ops.map(o => o.d);
  assert.deepEqual(mk(['12/03/2026', '12/25/2026']), ['2026-12-03', '2026-12-25']);
  assert.deepEqual(mk(['03/12/2026', '25/12/2026']), ['2026-12-03', '2026-12-25']);
});

test('CSV: niezamknięty cudzysłów nie połyka kolejnych wierszy', () => {
  const r = Bank.read(['Data operacji;Opis operacji;Kwota;Waluta', '2026-12-01;"Sklep Alfa;-10,00;PLN', '2026-12-02;Sklep Beta;-20,00;PLN', '2026-12-03;Sklep Gamma;-30,00;PLN'].join('\n'));
  assert.deepEqual(r.ops.map(o => o.amt), [10, 20, 30]);
});

test('CSV: osobne kolumny Obciążenia i Uznania dają dobry znak', () => {
  const r = Bank.read(['Data operacji;Opis;Obciążenia;Uznania;Saldo', '2026-12-01;Sklep Alfa;-50,00;;950,00', '2026-12-02;Wpłata;;200,00;1150,00'].join('\n'));
  assert.deepEqual(r.led.o.map(o => o.a), [-50, 200]);
});

test('CSV: PKO z dodatkowymi kolumnami bez nagłówka czyta sklep z lokalizacji', () => {
  const r = Bank.read(['"Data operacji","Data waluty","Typ transakcji","Kwota","Waluta","Saldo po transakcji","Opis transakcji","","",""', '"2026-12-05","2026-12-04","Płatność kartą","-23.40","PLN","+976.60","Tytuł: 000123 456","Lokalizacja: Adres: PIEKARNIA TESTOWA Miasto: POZNAŃ Kraj: POLSKA","Data i czas operacji: 2026-12-04","Oryginalna kwota operacji: 23.40"', '"2026-12-06","2026-12-06","Przelew z rachunku","-100.00","PLN","+876.60","Rachunek odbiorcy: 00 0000","Nazwa odbiorcy: FIRMA PRZYKŁAD","Tytuł: FAKTURA",""'].join('\n'));
  assert.equal(r.name, 'PKO BP');
  assert.deepEqual(r.ops.map(o => o.amt), [23.4, 100]);
  assert.match(r.ops[0].nm, /piekarnia/i);
  assert.match(r.ops[1].nm + r.ops[1].note, /przyk/i);
});

test('CSV: Alior Business podaje prawdziwy sklep i dzień zakupu', () => {
  const r = Bank.read(['Alior Business;;;;;', 'Data transakcji;Data księgowania;Nazwa nadawcy;Nazwa odbiorcy;Szczegóły transakcji;Kwota operacji;Waluta operacji', '03-12-2026;03-12-2026;;;"OBCIĄŻENIE; www.sklep-testowy.pl; na kwotę 12.00PLN z dnia 2026-12-01";-12,00;PLN'].join('\n'));
  assert.equal(r.name, 'Alior Business');
  assert.equal(r.ops[0].d, '2026-12-01');
  assert.equal(r.ops[0].kind, 'out');
  assert.match(r.ops[0].nm, /sklep/i);
});

test('CSV: waluta konta z większości wierszy, a UTF-16 i Windows-1250 czytają się tak samo', () => {
  const t = ['Data operacji;Opis operacji;Kwota;Waluta', '2026-12-01;Żabka;-1,00;EUR', '2026-12-02;Żabka;-2,00;EUR', '2026-12-03;Żabka;-3,00;EUR'].join('\r\n');
  assert.equal(Bank.read(t).led.cur, 'EUR');
  assert.equal(Bank.decode(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(t, 'utf16le')])), t);
  assert.equal(Bank.decode(Buffer.from([0xaf, 0x61])), 'Ża');
  assert.equal(Bank.decode(new TextEncoder().encode('Żabka')), 'Żabka');
});

test('Plan: konto „Wypłata grudzień 2026” wskazuje właściwy miesiąc', () => {
  const mon = (name, start) => { const s = Engine.normalize(null); s.settings.start = start; s.settings.end = '2030-12'; s.accounts = [{ id: 'w', name, amt: 5000, now: true }]; if (!s.streams.some(x => x.link === 'b2b')) s.streams.push({ id: 'b2b', name: 'Praca', dir: 1, link: 'b2b', steps: [] }); return Engine.compute(s).payM; };
  assert.equal(mon('Wypłata grudzień 2026', '2027-01'), '2026-12');
  assert.equal(mon('Wypłata grudnia', '2027-01'), '2026-12');
  assert.equal(mon('Wypłata 12', '2027-01'), '2026-12');
  assert.equal(mon('Wypłata 2026-12', '2027-01'), '2026-12');
});

test('Firma: wypłata z konta „Wypłata…” nie liczy się drugi raz, a termin to dni po końcu miesiąca', () => {
  const mk = (lag, acc) => { const s = Engine.normalize(null); s.settings.start = '2027-01'; s.settings.end = '2027-12'; s.accounts = acc ? [{ id: 'w', name: 'Wypłata grudzień 2026', amt: 5000, now: true }] : []; s.groups = [{ id: 'g', name: 'Przychody', type: 'in' }]; s.streams = []; s.streams.push({ id: 'b2b', grp: 'g', name: 'Praca', link: 'b2b', steps: [{ from: '', amt: 0 }] }); s.contracts = [{ id: 'k', name: 'Firma Testowa', mode: 'mies', steps: [{ from: '', amt: 6000 }, { from: '2027-01', amt: 9000 }], from: '2026-12', to: '', lag, vat: 23, ry: 12 }]; return Engine.compute(s).rows.slice(0, 3).map(r => r.in); };
  assert.ok(mk(0, true)[0] > 0);
  assert.deepEqual(mk(1, true), mk(0, true));
  const { payDay } = Firm;
  assert.equal(payDay({ pd: 20 }, '2026-12'), '2027-01-20'); assert.equal(payDay({ pd: 7 }, '2026-12'), '2027-01-07'); assert.equal(payDay({}, '2026-12'), '');
  assert.ok(!APP.includes('setlag'));
});

const BIZ = (acc, f = {}, y = {}) => { const s = Engine.normalize(null); s.settings.start = '2027-01'; s.settings.end = '2027-12'; s.accounts = acc; s.groups = [{ id: 'g', name: 'Przychody', type: 'in' }]; s.streams = [{ id: 'b2b', grp: 'g', name: 'Praca', link: 'b2b', steps: [{ from: '', amt: 0 }] }]; s.contracts = [{ id: 'k1', name: 'Alfa', mode: 'godz', steps: [{ from: '', amt: 100 }], from: '2026-09', to: '', lag: 0, vat: 23, ry: 12, pd: 20, hw: { '2026-12': { h: 100, d: '2026-12-31' } } }, { id: 'k2', name: 'Beta', mode: 'godz', steps: [{ from: '', amt: 80 }], from: '2026-09', to: '', lag: 0, vat: 23, ry: 12, pd: 7, hw: { '2026-12': { h: 50, d: '2026-12-31' } } }]; Object.assign(s.firm, f); return Object.assign(s, y); };
const INV = (id, nm, d, per, net, y = {}) => ({ id, t: 'inv', nm, d, per, amt: Math.round(net * 123) / 100, vat: Math.round(net * 23) / 100, no: '', ...y });

test('Firma: z kontem „Wypłata…” każdy miesiąc w planie to kwota na rękę, także gdy konto jest już puste', () => {
  const inn = acc => { const c = Engine.compute(BIZ(acc)); return [c.payM, ...c.rows.slice(0, 3).map(r => Math.round(r.in))]; }, net = Engine.compute(BIZ([])).firm, want = ['2027-01', '2027-02', '2027-03'].map(m => Math.round(net.get(m).net));
  assert.deepEqual(inn([{ id: 'w', name: 'Wypłata grudzień 2026', amt: 9000, now: true }]), ['2026-12', ...want]);
  assert.deepEqual(inn([{ id: 'w', name: 'Wypłata grudzień 2026', amt: 0, pz: '2026-12', now: true }]), ['2026-12', ...want]);
  assert.equal(inn([{ id: 'w', name: 'Wypłata grudzień 2026', amt: 0, now: true }])[0], '', 'puste konto bez znacznika to zwykłe konto');
  assert.equal(inn([{ id: 'w', name: 'Wypłata listopad 2026', amt: 0, pz: '2026-11', now: true }])[0], '', 'stare puste konto już nic nie znaczy');
  assert.equal(inn([{ id: 'a', name: 'Wypłata listopad 2026', amt: 500, now: true }, { id: 'b', name: 'Wypłata grudzień 2026', amt: 9000, now: true }])[0], '2026-12', 'liczy się najnowsza');
});

test('Firma: jednorazowa faktura nie zastępuje wpisanych godzin', () => {
  const one = INV('a', 'Alfa', '2027-01-04', '2026-12', 50000), s = BIZ([], { ops: [one] }), rev = ops => Firm.make({ ...s.firm, ops }, s.contracts).get('2026-12').rev;
  assert.equal(rev([]), 14000); assert.equal(rev([one]), 64000);
  assert.equal(rev([one, INV('b', 'Alfa', '2027-01-20', '2026-12', 9900)]), 50000 + 9900 + 4000);
  assert.equal(rev([{ ...one, one: false }]), 54000, 'ręcznie oznaczona jako zwykła');
  const p = Firm.past({ ...s.firm, ops: [one, INV('b', 'Alfa', '2027-01-20', '2026-12', 9900)] }, s.contracts[0]); assert.equal(p[0].h, 99); assert.equal(p[0].one, 50000); assert.equal(p[0].x, false);
  assert.equal(Firm.past(s.firm, s.contracts[0])[0].x, true);
  assert.equal(Firm.regular(s.firm, s.contracts, s.contracts[0], '2026-12').length, 0);
});

test('Firma: faktura bez miesiąca w numerze trafia do miesiąca z terminu zapłaty', () => {
  const s = BIZ([]), per = (nm, d, ops = [], K = s.contracts) => Firm.perOf({ ops }, K, INV('x', nm, d, d.slice(0, 7), 5000));
  assert.equal(per('Alfa', '2027-01-20'), '2026-12'); assert.equal(per('Alfa', '2027-02-03'), '2026-12', 'dwa tygodnie po terminie');
  assert.equal(per('Alfa', '2027-02-03', [INV('y', 'Alfa', '2027-01-20', '2026-12', 5000)]), '2027-01', 'grudzień jest już zapłacony');
  assert.equal(per('Beta', '2027-01-08'), '2026-12'); assert.equal(per('Beta', '2026-12-30'), '2026-12');
  assert.equal(per('Alfa', '2027-01-20', [], [{ ...s.contracts[0], pd: null }]), '2027-01', 'bez terminu zostaje miesiąc wpływu');
  assert.ok(APP.includes('o.pg ? Firm.perOf(s.firm, s.contracts, o)'));
});

// rozliczanie wypłaty: moduł Pay.bind na wymyślonych danych
const PAY = (S, now = '2027-01-25') => {
  const ui = {}, calc = () => Engine.compute(S);
  const A = Pay.bind({
    s: () => S, c: calc, iso: () => now, today: () => now.slice(0, 7),
    mn: m => ({ '2026-12': 'Grudzień 2026', '2027-01': 'Styczeń 2027' })[m] || Ui.mn(m),
    num: Ui.num, paid: () => ui.paid, cpay: () => ui.cpay, b2b: () => true
  });
  return { ...A, ui, calc };
};
test('Wypłata: przelew od klienta schodzi z konta „Wypłata…”, a ostatni je zeruje', () => {
  const S = BIZ([{ id: 'w', name: 'Wypłata grudzień 2026', amt: 0, now: true }, { id: 'a', name: 'Konto', amt: 1000, now: true }]), net = Engine.compute(S).firm.get('2026-12').net; S.accounts[0].amt = Math.floor(net);
  const P = PAY(S); assert.equal(P.payIn().length, 0);
  S.firm.ops = [INV('b', 'Beta', '2027-01-08', '2026-12', 4000), INV('z', 'Alfa', '2026-12-20', '2026-11', 9000), INV('j', 'Alfa', '2027-01-10', '2026-12', 50000)];
  assert.deepEqual(P.payIn().map(q => [q.k.id, q.m, q.L.map(o => o.id)]), [['k2', '2026-12', ['b']]], 'stare i jednorazowe faktury nie są wypłatą');
  S.firm.ops.pop(); const p = P.paidPlan('k2', '2026-12'); assert.equal(p.last, false); assert.equal(p.v, Math.floor(net * 4000 / 14000)); assert.equal(p.rest, S.accounts[0].amt - p.v);
  P.ui.paid = '2500'; assert.equal(P.paidPlan('k2', '2026-12').v, 2500); P.ui.paid = null;
  S.firm.got['k2:2026-12'] = ['b']; S.accounts[0].amt = p.rest; assert.equal(P.payIn().length, 0, 'nie pyta drugi raz');
  S.firm.ops.push(INV('c', 'Alfa', '2027-01-20', '2026-12', 10000)); const l = P.paidPlan('k1', '2026-12'); assert.equal(l.last, true); assert.equal(l.v, p.rest); assert.equal(l.rest, 0);
});

test('Wypłata: przypomnienie przychodzi dopiero po terminie i znika po wpłacie', () => {
  const S = BIZ([]), late = now => PAY(S, now).payLate().map(q => [q.k.id, q.m, q.d]); S.contracts.forEach(k => { k.from = '2026-12'; });
  assert.deepEqual(late('2027-01-07'), []); assert.deepEqual(late('2027-01-08'), [['k2', '2026-12', '2027-01-07']]);
  S.firm.ops = [INV('b', 'Beta', '2027-01-07', '2026-12', 4000)]; assert.deepEqual(late('2027-01-20'), []); assert.deepEqual(late('2027-01-21'), [['k1', '2026-12', '2027-01-20']]);
  S.firm.got['k1:2026-12'] = ['man']; assert.deepEqual(late('2027-01-21'), []);
  S.contracts[0].pd = 16; S.contracts[1].pd = null; delete S.firm.got['k1:2026-12']; assert.deepEqual(late('2027-01-18'), [], '16 stycznia 2027 to sobota'); assert.equal(late('2027-01-19').length, 1);
  assert.deepEqual(late('2027-03-20').map(q => q[1]), ['2027-02', '2027-01'], 'stare zaległości przestają wracać');
});

test('Wypłata: zamknięcie miesiąca przygotowuje następną i plan się zgadza', () => {
  const S = BIZ([{ id: 'w', name: 'Wypłata grudzień 2026', amt: 0, pz: '2026-12', now: true }, { id: 'a', name: 'Konto', amt: 10000, now: true }]); S.contracts.forEach(k => { k.hw['2027-01'] = { h: 60, d: '2027-01-31' }; });
  const P = PAY(S, '2027-01-31'), n = P.payNext(P.calc()), net = P.calc().firm.get('2027-01').net; S.history['2026-12'] = { now: 10000 };
  assert.equal(n.name, 'Wypłata styczeń 2027'); assert.equal(n.old, 'w'); assert.equal(n.def, Math.floor(net / 10) * 10);
  assert.ok(Math.abs(P.planEnd(P.calc()) - (10000 + n.def)) < 11, 'miało być = jest');
  S.accounts[0].amt = 500; assert.equal(P.payNext(P.calc()).old, '', 'niepustego konta nie ruszam');
  S.accounts.push({ id: 'x', name: 'Wypłata styczeń 2027', amt: 10, now: true }); assert.equal(P.payNext(P.calc()), null, 'konto na ten miesiąc już jest');
  S.accounts = [{ id: 'a', name: 'Konto', amt: 10000, now: true }]; assert.equal(P.payNext(P.calc()), null, 'kto nie ma konta „Wypłata…”, ten nic nie widzi');
});

test('Wypłata: rozliczenia z dwóch urządzeń się łączą', () => {
  const a = { got: {} }, x = { got: { 'k1:2026-12': ['a'] } }, y = { got: { 'k2:2026-12': ['b'] } };
  assert.deepEqual(Engine.patch(x, Engine.diff(a, y)).got, { 'k1:2026-12': ['a'], 'k2:2026-12': ['b'] });
  assert.deepEqual(Engine.normalize({ firm: { got: { z: 5, k: ['a'] } } }).firm.got, { k: ['a'] });
  const S = BIZ([{ id: 'w', name: 'Wypłata grudzień 2026', amt: 4000, now: true }]), P = PAY(S); S.firm.got = { 'k1:2026-12': ['a'] }; assert.equal(P.payRest().length, 0);
  S.firm.got['k2:2026-12'] = ['b']; assert.deepEqual(P.payRest().map(q => q[1]), ['2026-12'], 'reszta po rozliczeniu na dwóch urządzeniach'); S.accounts[0].amt = 0; assert.equal(P.payRest().length, 0);
  const old = [{ id: 'a', amt: 1 }], one = [...old, { id: 'wyp-2027-01', amt: 5 }]; assert.equal(Engine.patch(one, Engine.diff(old, one)).length, 2, 'miesiąc zamknięty dwa razy daje jedno konto'); assert.ok(APP.includes("'wyp-' + m"));
});

test('IKZE: limit firmowy nie jest mnożony drugi raz', () => {
  const s = Engine.normalize(null); s.settings.ikzeFirm = true;
  s.retirement.limits = { 2026: { ikze: 11304 } }; assert.equal(Engine.limit(s, 2026, 'ikze'), 16956);
  s.retirement.limits = { 2026: { ikze: 16956 } }; assert.equal(Engine.limit(s, 2026, 'ikze'), 16956);
  assert.ok(APP.includes('[[2026, 11304], [2027, 12039.6]]') && APP.includes('s.settings.ikzeFirm = true;'));
});

test('Firmy: skrót i pełna nazwa z przelewu to ten sam klient', () => {
  assert.ok(Firm.same('ABC', 'Alfa Beta Consulting Sp. z o.o.'));
  assert.ok(Firm.same('Nowapol', 'NOWAPOL POLSKA SPÓŁKA Z OGRANICZONĄ ODPOWIEDZIALNOŚCIĄ'));
  assert.ok(!Firm.same('Nowapol', 'Staropol sp. z o.o.'));
  assert.ok(!Firm.same('', 'Nowapol'));
});

test('Reguły dostają stałe id, a uszkodzone wpisy nie wywracają odczytu', () => {
  const a = Engine.normRules([{ n: 'mleko', c: 'x' }, null, { n: 'mleko', c: 'y' }, { n: 'chleb', c: 'z' }]);
  assert.deepEqual(a.map(r => [r.n, r.c]), [['mleko', 'y'], ['chleb', 'z']]);
  assert.deepEqual(a.map(r => r.id), Engine.normRules(a).map(r => r.id));
  assert.deepEqual(Engine.normRules({}), []);
  const s = Engine.normalize({ tx: { '2026-12': [null, { id: 'a', d: '2026-12-01', amt: 5, cat: '' }] }, accounts: null, rules: null });
  assert.equal(s.tx['2026-12'].length, 1); assert.ok(Array.isArray(s.accounts));
  const n = Ledger.normal({ tx: { '2026-12': [{ id: 'a', d: '2026-12-01', amt: 5, cat: '', it: 'zepsute' }, { id: 'b', d: '2026-12-01', amt: 5, cat: '', it: [null, { n: 'Mleko', a: 5 }] }] } }).tx['2026-12'];
  assert.equal(n[0].it, undefined); assert.equal(n[1].it.length, 1);
});

test('Eksport CSV: formuły są zabezpieczone, a kwoty ujemne zostają liczbami', () => {
  const { csvq } = Ui;
  for (const t of ['=1+1', ' =1+1', '\t@x', '+cmd', '-cmd', '＝1']) assert.ok(csvq(t).startsWith('"\''), t);
  assert.equal(csvq('-12,50'), '"-12,50"'); assert.equal(csvq('a"b'), '"a""b"');
});

test('Zwroty: kolejne wpisy zmniejszają kwotę, na którą czekasz, i nie liczą się podwójnie', () => {
  const E = Ledger;
  const mk = () => ({ tx: { '2026-12': [{ id: 'p', d: '2026-12-01', amt: 200, cat: 'c', shop: 'Sklep' }] }, receivables: [{ id: 'r', name: 'Sklep: buty', amt: 100, kind: 'Zwroty', k: 'p' }], supplements: [] });
  let s = mk(), z = () => s.tx['2026-12'][0].zs;
  E.zPut(s, 'p', 'w', 100); E.zPut(s, 'p', 'b', { id: 'b1', a: 40 });
  assert.equal(z().w, 60); assert.equal(s.receivables[0].amt, 60); assert.equal(s.tx['2026-12'][0].amt, 100);
  E.zPut(s, 'p', 'm', { a: 40 }); assert.equal(z().w, 60, 'mail o tym samym zwrocie nie zmniejsza drugi raz');
  E.zPut(s, 'p', 'o', { a: 0, w: 0 }); assert.equal(z().w, 60, 'brak kwoty ze sklepu niczego nie kasuje');
  E.zPut(s, 'p', 'b', { id: 'b2', a: 60 }); assert.equal(z().w, undefined); assert.equal(s.receivables.length, 0); assert.equal(s.tx['2026-12'][0].amt, 100);
  // ostatni wpis usunięty: własna należność zostaje, założona przez aplikację znika
  s = mk(); s.receivables.push({ id: 'q', name: 'Moja notatka', amt: 5, kind: 'Zwroty', k: 'p' }); E.zPut(s, 'p', 'w', 100);
  E.dropTx(s, '2026-12', x => x.id === 'p');
  assert.deepEqual(s.receivables, [{ id: 'q', name: 'Moja notatka', amt: 5, kind: 'Zwroty' }]);
  // usunięta jedna część zakupu: zwrot przechodzi na drugą
  s = mk(); s.tx['2026-12'] = [{ id: 'a', rid: 'p', d: '2026-12-01', amt: 50, cat: 'c', shop: 'Sklep' }, { id: 'b', rid: 'p', d: '2026-12-01', amt: 150, cat: 'd', shop: 'Sklep' }];
  E.zPut(s, 'p', 'b', { id: 'b1', a: 30 }); E.dropTx(s, '2026-12', x => x.id === 'a');
  assert.equal(s.tx['2026-12'].length, 1); assert.equal(s.tx['2026-12'][0].amt, 120); assert.equal(s.tx['2026-12'][0].zw, 30);
});

test('Zamykanie miesiąca: przyszły zablokowany, trwający wymaga potwierdzenia', () => {
  const mk = d => m => Ledger.closeEarly(m, d, d.slice(0, 7));
  assert.equal(mk('2027-01-01')('2027-02'), 2); assert.equal(mk('2027-01-01')('2027-01'), 1);
  assert.equal(mk('2027-01-31')('2027-01'), 0); assert.equal(mk('2027-02-01')('2027-01'), 0);
});

test('app.js i ledger.js: wyciąg zapisuje salda dopiero przy zapisie, a konta z banku można usunąć', () => {
  assert.ok(APP.includes('kontAl(seen, nk.kont);') && APP.includes('zenTops(nk.kont)'));
  assert.ok(APP.includes('if (B.led?.length) kontPut(s, B.led);'));
  assert.ok(LEDGER_SRC.includes('!s.kont[L.k] && !L.o.length) continue;'), 'puste konto nie powinno powstawać');
  assert.ok(APP.includes('  konty() {') && APP.includes('  kontdel: d => {'));
  assert.ok(APP.includes('nextState.rules = Engine.normRules(nextState.rules)'));
});

test('cloud.js: pełna pamięć urządzenia nie kasuje niewysłanych zmian', () => {
  const c = fs.readFileSync(path.join(ROOT, 'web/cloud.js'), 'utf8').replace(/\r\n/g, '\n'), a = c.indexOf('const there = {}'), b = c.indexOf('const heal = ');
  assert.ok(a > 0 && b > a);
  const own = { rules: { n: 40, log: Array.from({ length: 40 }, (_, i) => [i + 1, { o: { ['k' + i]: { x: 'y'.repeat(50) } } }]) } };
  const store = {}, localStorage = { setItem: (k, v) => { if (v.length > 1500) throw Error('QuotaExceededError'); store[k] = v; }, removeItem: k => delete store[k] };
  const { save, trimLog } = new Function('own', 'hist', 'dev', 'user', 'localStorage', c.slice(a, b) + 'return { save, trimLog };')(own, {}, 'u1', { uid: 'x' }, localStorage);
  assert.equal(save(), false, 'niepełny zapis nie może udawać pełnego');
  assert.equal(own.rules.log.length, 40, 'w pamięci zostaje komplet');
  const kept = JSON.parse(store['fin-own']).log.rules.log; assert.ok(kept.length > 0 && kept.length < 40); assert.equal(kept.at(-1)[0], 40);
  assert.deepEqual(trimLog([[1, { o: {} }], [2, { s: [] }], [3, { o: {} }]]).map(q => q[0]), [2, 3]);
});

// ---------- nowe testy techniczne: SW, synchronizacja 2 urządzeń, sharding, morph, CSP, CI ----------
function makeFakeFirestore() {
  const DEL = Symbol('DEL');
  class FieldPath {
    constructor(...parts) { this.parts = parts; }
    static documentId() { return new FieldPath('__id__'); }
  }
  const Blob = {
    fromUint8Array: u8 => { const copy = new Uint8Array(u8); return { toUint8Array: () => new Uint8Array(copy), size: copy.length }; }
  };
  const docs = new Map(), watchers = [];
  const cloneDoc = v => {
    if (!v || typeof v !== 'object') return v;
    if (typeof v.toUint8Array === 'function') return Blob.fromUint8Array(v.toUint8Array());
    if (Array.isArray(v)) return v.map(cloneDoc);
    const o = {}; for (const k in v) o[k] = cloneDoc(v[k]); return o;
  };
  const applyVal = (target, src) => {
    for (const k of Object.keys(src)) {
      if (src[k] === DEL) delete target[k];
      else if (src[k] && typeof src[k] === 'object' && !Array.isArray(src[k]) && typeof src[k].toUint8Array !== 'function') {
        target[k] = target[k] && typeof target[k] === 'object' ? cloneDoc(target[k]) : {};
        applyVal(target[k], src[k]);
      } else target[k] = cloneDoc(src[k]);
    }
  };
  const notify = changed => {
    for (const w of watchers) {
      const filt = changed.filter(([id]) => !w.lt || id < w.lt);
      if (!filt.length) continue;
      const all = [...docs.entries()].filter(([id]) => !w.lt || id < w.lt).sort(([a], [b]) => a < b ? -1 : 1)
        .map(([id, data]) => ({ id, metadata: { hasPendingWrites: false }, data: () => cloneDoc(data) }));
      const chs = filt.map(([id, type]) => ({
        type,
        doc: { id, metadata: { hasPendingWrites: false }, data: () => cloneDoc(docs.get(id)) }
      }));
      w.cb({ empty: !all.length, metadata: { fromCache: false }, docs: all, docChanges: () => chs });
    }
  };
  const writeOne = (id, data, opts, changes) => {
    const had = docs.has(id), cur = had ? cloneDoc(docs.get(id)) : {};
    if (opts?.mergeFields) {
      for (const fp of opts.mergeFields) {
        const parts = fp instanceof FieldPath ? fp.parts : String(fp).split('.');
        let s = data, t = cur;
        for (let i = 0; i < parts.length - 1; i++) { s = s?.[parts[i]]; t = (t[parts[i]] = t[parts[i]] && typeof t[parts[i]] === 'object' ? t[parts[i]] : {}); }
        const last = parts.at(-1), val = s?.[last];
        if (val === DEL) delete t[last]; else t[last] = cloneDoc(val);
      }
      docs.set(id, cur);
    } else if (opts?.merge) {
      applyVal(cur, data); docs.set(id, cur);
    } else {
      const next = {}; applyVal(next, data); docs.set(id, next);
    }
    changes.push([id, had ? 'modified' : 'added']);
  };
  const docRef = id => ({
    id,
    get: async () => ({ id, exists: docs.has(id), data: () => docs.has(id) ? cloneDoc(docs.get(id)) : undefined }),
    set: async (data, opts) => { const ch = []; writeOne(id, data, opts, ch); notify(ch); },
    delete: async () => { if (docs.delete(id)) notify([[id, 'removed']]); }
  });
  const col = {
    doc: id => docRef(id),
    where: (_fp, op, lt) => ({
      onSnapshot: cb => {
        const all = [...docs.entries()].filter(([id]) => op !== '<' || id < lt).sort(([a], [b]) => a < b ? -1 : 1)
          .map(([id, data]) => ({ id, metadata: { hasPendingWrites: false }, data: () => cloneDoc(data) }));
        const w = { lt: op === '<' ? lt : null, cb };
        watchers.push(w);
        cb({ empty: !all.length, metadata: { fromCache: false }, docs: all, docChanges: () => all.map(doc => ({ type: 'added', doc })) });
        return () => { const i = watchers.indexOf(w); if (i >= 0) watchers.splice(i, 1); };
      }
    })
  };
  const fsMock = {
    collection: () => ({ doc: () => ({ collection: () => col }) }),
    runTransaction: async fn => {
      const staged = [];
      const tx = {
        get: ref => ref.get(),
        set: (ref, data, opts) => staged.push([ref.id, data, opts])
      };
      const res = await fn(tx);
      const ch = [];
      for (const [id, data, opts] of staged) writeOne(id, data, opts, ch);
      if (ch.length) notify(ch);
      return res;
    },
    batch: () => {
      const ops = [];
      return {
        set: (ref, data, opts) => ops.push(['set', ref.id, data, opts]),
        delete: ref => ops.push(['del', ref.id]),
        commit: async () => {
          const ch = [];
          for (const op of ops) {
            if (op[0] === 'set') writeOne(op[1], op[2], op[3], ch);
            else if (docs.delete(op[1])) ch.push([op[1], 'removed']);
          }
          if (ch.length) notify(ch);
        }
      };
    }
  };
  const firebase = { firestore: { FieldPath, Blob, FieldValue: { delete: () => DEL } } };
  return { firebase, fs: fsMock, docs };
}

function makeDevice(env, devId, online = true) {
  const store = { 'fin-dev': devId }, listeners = {};
  const nav = { onLine: online };
  let failNet = !online, flushSnap = () => {};
  const problems = [];
  const fsProxy = {
    ...env.fs,
    collection: () => ({
      doc: () => ({
        collection: () => {
          const realCol = env.fs.collection().doc().collection();
          return {
            ...realCol,
            doc: id => {
              const r = realCol.doc(id);
              return { ...r, set: (...a) => failNet ? Promise.reject({ code: 'unavailable' }) : r.set(...a) };
            },
            // bez internetu zmiany z innych urządzeń nie docierają; po powrocie przychodzi jeden odczyt ze wszystkim, co się zmieniło
            where: (...w) => ({
              onSnapshot: cb => {
                let snap = null; const missed = new Map();
                flushSnap = () => { if (!snap) return; const q = snap, L = [...missed.values()]; snap = null; missed.clear(); cb({ ...q, docChanges: () => L }); };
                return realCol.where(...w).onSnapshot(q => {
                  if (!failNet) return cb(q);
                  snap = q; q.docChanges().forEach(c => missed.set(c.doc.id, c));
                });
              }
            })
          };
        }
      })
    }),
    runTransaction: fn => failNet ? Promise.reject({ code: 'unavailable' }) : env.fs.runTransaction(fn)
  };
  const inst = Cloud.makeCloudDb({
    firebase: env.firebase, fs: fsProxy, user: { uid: 'u1' },
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => delete store[k] },
    crypto: require('node:crypto').webcrypto, Engine, navigator: nav,
    addEventListener: (ev, fn) => { (listeners[ev] ||= []).push(fn); },
    onProblem: m => { if (m) problems.push(m); }
  });
  let state = {};
  inst.db.collection('fin').onSnapshot(q => {
    const o = {}; q.docs.forEach(d => { o[d.id] = d.data().v; }); state = o;
  }, () => {});
  return {
    ...inst, store, problems, getState: () => state,
    setOnline: v => { nav.onLine = v; failNet = !v; if (v) { (listeners.online || []).forEach(fn => fn()); flushSnap(); } }
  };
}

test('Synchronizacja 2 urządzeń (cloudDb): równoczesne wydatki online/offline, transakcje sekcji i przyrostowe docChanges', async () => {
  const env = makeFakeFirestore();
  // Wstępne dane: 25 historycznych miesięcy + sekcja streams
  for (let m = 1; m <= 12; m++) {
    const id = `tx_2025-${String(m).padStart(2, '0')}`, t = { id: 'h' + m, d: `2025-${String(m).padStart(2, '0')}-10`, amt: 100 + m, cat: 's1' };
    await env.fs.collection().doc().collection().doc(id).set({ e: { [t.id]: { n: m, j: JSON.stringify(t) } }, h: { seed: 1 } });
  }
  const baseStreams = [{ id: 's1', name: 'Jedzenie', amt: 1600 }, { id: 's2', name: 'Prąd', amt: 200 }];
  await env.fs.collection().doc().collection().doc('streams').set({ v: JSON.stringify(baseStreams), h: { seed: 1 } });

  const devA = makeDevice(env, 'devA', true);
  const devB = makeDevice(env, 'devB', true);
  assert.equal(devA.getState().streams.length, 2);

  // Przyrostowy odczyt: dodanie 1 wydatku na devA parsuje na devB tylko 1 nowy wpis, a nie 12 starych miesięcy
  let parses = 0;
  const origParse = JSON.parse;
  JSON.parse = (...a) => { parses++; return origParse(...a); };
  try {
    await devA.db.doc('fin/tx_2027-01').set({ v: [{ id: 'tA', d: '2027-01-02', amt: 45, shop: 'Żabka' }], b: [] });
  } finally {
    JSON.parse = origParse;
  }
  assert.ok(parses <= 4, `Oczekiwano przyrostowego JSON.parse (<=4), a wykonano ${parses}`);
  assert.equal(devB.getState()['tx_2027-01'].length, 1);

  // Praca offline na devB i równoczesny zapis na devA: żaden wydatek ani zmiana budżetu nie ginie
  devB.setOnline(false);
  await devB.db.doc('fin/tx_2027-01').set({
    v: [...devB.getState()['tx_2027-01'], { id: 'tB_off', d: '2027-01-02', amt: 120, shop: 'Lidl' }],
    b: devB.getState()['tx_2027-01']
  });
  await devB.db.doc('fin/streams').set({
    v: [{ id: 's1', name: 'Jedzenie', amt: 1600 }, { id: 's2', name: 'Prąd', amt: 320 }],
    b: baseStreams
  });

  // W tym czasie devA (online) zmienia inną pozycję w streams i dodaje swój wydatek
  await devA.db.doc('fin/tx_2027-01').set({
    v: [...devA.getState()['tx_2027-01'], { id: 'tA2', d: '2027-01-02', amt: 80, shop: 'Orlen' }],
    b: devA.getState()['tx_2027-01']
  });
  await devA.db.doc('fin/streams').set({
    v: [{ id: 's1', name: 'Jedzenie', amt: 2200 }, { id: 's2', name: 'Prąd', amt: 200 }],
    b: baseStreams
  });

  // Bez internetu devB nie widzi zmian z devA, a jego własne czekają w dzienniku i nie są zgłaszane jako błąd
  assert.deepEqual(devB.getState()['tx_2027-01'].map(t => t.id), ['tA']);
  assert.deepEqual(devB.getState().streams, baseStreams);
  assert.deepEqual(Object.keys(JSON.parse(devB.store['fin-own']).log).sort(), ['streams', 'tx_2027-01']);
  assert.deepEqual(devB.problems, []);

  // Powrót internetu na devB
  devB.setOnline(true);
  await new Promise(r => setTimeout(r, 450));

  const txIdsA = devA.getState()['tx_2027-01'].map(t => t.id).sort();
  const txIdsB = devB.getState()['tx_2027-01'].map(t => t.id).sort();
  assert.deepEqual(txIdsA, ['tA', 'tA2', 'tB_off']);
  assert.deepEqual(txIdsB, ['tA', 'tA2', 'tB_off']);
  assert.deepEqual(devA.getState().streams, [{ id: 's1', name: 'Jedzenie', amt: 2200 }, { id: 's2', name: 'Prąd', amt: 320 }]);
  assert.deepEqual(devB.getState().streams, [{ id: 's1', name: 'Jedzenie', amt: 2200 }, { id: 's2', name: 'Prąd', amt: 320 }]);
});

test('Zapis bez internetu (cloudDb): cofnięta zmiana nie wraca, a to, czego dziennik nie wyśle, nadal zgłasza błąd', async () => {
  const env = makeFakeFirestore(), a = { id: 'a', d: '2027-01-02', amt: 10 }, b = { id: 'b', d: '2027-01-02', amt: 20 };
  await env.fs.collection().doc().collection().doc('tx_2027-01').set({ e: { a: { n: 1, j: JSON.stringify(a) } }, h: { seed: 1 } });
  const dev = makeDevice(env, 'devC', true), put = (v, was) => dev.db.doc('fin/tx_2027-01').set({ v, b: was });
  dev.setOnline(false);
  await put([a, b], [a]);
  await put([a], [a, b]);
  await assert.rejects(dev.db.doc('fin/goals').set({ v: [{ id: 'g' }], b: [] }), { code: 'unavailable' }, 'nowej sekcji redo nie wyśle, więc aplikacja musi ponowić');
  await assert.rejects(dev.keep('klucz-testowy'), { code: 'unavailable' }, 'klucza nie ma w dzienniku');
  assert.deepEqual(dev.problems, []);
  dev.setOnline(true);
  await new Promise(r => setTimeout(r, 350));
  assert.deepEqual(dev.getState()['tx_2027-01'].map(t => t.id), ['a']);
  assert.deepEqual(Object.keys(env.docs.get('tx_2027-01').e), ['a']);
  assert.ok(env.docs.get('tx_2027-01').h.devC > 0, 'zaległy zapis powinien dojść do chmury');
});

test('Kopie dzienne w chmurze (zkop_*): podział powyżej 800 KB omija limit 1 MB Firestore i sprząta wszystkie części', async () => {
  const env = makeFakeFirestore();
  const dev = makeDevice(env, 'devK', true);
  // 1,95 MB danych skompresowanych -> 3 części po <= 800 KB
  const big = new Uint8Array(1950000);
  for (let i = 0; i < big.length; i++) big[i] = (i * 31 + 7) & 255;

  await dev.kop.put('2027-01-01', { t: 1000, n: 1934 }, big, []);
  assert.ok(env.docs.has('zkop_2027-01-01') && env.docs.has('zkop_2027-01-01~1') && env.docs.has('zkop_2027-01-01~2'));
  assert.ok(env.docs.get('zkop_2027-01-01').b.size <= Cloud.KCHUNK);
  assert.ok(env.docs.get('zkop_2027-01-01~1').b.size <= Cloud.KCHUNK);

  const list1 = await dev.kop.list();
  assert.equal(list1['2027-01-01'].c, 3);
  const out = await dev.kop.get('2027-01-01');
  assert.equal(out.length, big.length);
  assert.equal(Buffer.compare(Buffer.from(out), Buffer.from(big)), 0);

  // Rotacja starej wieloczęściowej kopii usuwa dokument główny i wszystkie części ~1..~2
  await dev.kop.put('2027-01-02', { t: 2000, n: 1940 }, new Uint8Array([1, 2, 3]), ['2027-01-01']);
  assert.equal(env.docs.has('zkop_2027-01-01'), false);
  assert.equal(env.docs.has('zkop_2027-01-01~1'), false);
  assert.equal(env.docs.has('zkop_2027-01-01~2'), false);
  assert.deepEqual([...(await dev.kop.get('2027-01-02'))], [1, 2, 3]);
});

test('Ledger.flat i Ledger.unflat: osobne dokumenty kont_<id>, migracja ze starego fin/kont i usuwanie (tombstone)', () => {
  const known = new Map();
  const legacyRaw = {
    settings: { start: '2027-01' },
    kont: {
      'PKO BP': { n: 'PKO BP', per: [['2026-12-01', '2026-12-31']], pts: {}, o: [{ id: 'o1', d: '2026-12-05', a: -25, n: 'Żabka' }] },
      'Alior Business / PLN': { n: 'Alior Business', per: [['2026-12-01', '2026-12-31']], pts: {}, o: [{ id: 'o2', d: '2026-12-10', a: 5000, n: 'Klient' }] }
    }
  };
  const s1 = Ledger.unflat(legacyRaw, known);
  assert.equal(Object.keys(s1.kont).length, 2);
  assert.equal(s1.kont['PKO BP'].o[0].a, -25);

  for (const k of ['PKO BP', 'Alior Business / PLN', 'żął/spacja..test']) {
    const docId = Ledger.kontDoc(k);
    assert.match(docId, /^kont_[a-zA-Z0-9_-]+$/);
    assert.ok(docId < 'zdj_', `${docId} musi być alfabetycznie przed zdj_`);
  }

  // Usunięcie jednego konta tworzy tombstone { k, x: 1 }, który wygrywa nawet ze starym fin/kont
  delete s1.kont['Alior Business / PLN'];
  s1.kont['PKO BP'].o.push({ id: 'o3', d: '2026-12-12', a: -50, n: 'Lidl' });
  const f1 = Ledger.flat(s1, known, false);
  const aliorDoc = Ledger.kontDoc('Alior Business / PLN'), pkoDoc = Ledger.kontDoc('PKO BP');
  assert.deepEqual(f1[aliorDoc], { k: 'Alior Business / PLN', x: 1 });
  assert.equal(f1[pkoDoc].v.o.length, 2);

  const mergedWithLegacy = Ledger.unflat({ ...legacyRaw, ...f1 });
  assert.deepEqual(Object.keys(mergedWithLegacy.kont), ['PKO BP']);
  assert.equal(mergedWithLegacy.kont['PKO BP'].o.length, 2);
});

test('Service Worker (docs/sw.js): błyskawiczny cache-first dla nawigacji i plików CORE oraz aktualizacja w tle', async () => {
  const swSrc = fs.readFileSync(path.join(ROOT, 'docs/sw.js'), 'utf8');
  const handlers = {};
  const store = new Map();
  let updateCalls = 0, fetchCalls = [];
  const caches = {
    open: async name => {
      if (!store.has(name)) store.set(name, new Map());
      const bucket = store.get(name);
      return {
        addAll: async reqs => { for (const r of reqs) { const u = typeof r === 'string' ? r : r.url; bucket.set(new URL(u, 'https://example.test/finanse/').href, { url: u, body: 'cached:' + u }); } },
        match: async (req, opts) => {
          const raw = typeof req === 'string' ? req : req.url;
          const u = new URL(raw, 'https://example.test/finanse/');
          if (opts?.ignoreSearch) u.search = '';
          return bucket.get(u.href) || null;
        },
        put: async (req, res) => { const raw = typeof req === 'string' ? req : req.url; bucket.set(new URL(raw, 'https://example.test/finanse/').href, res); }
      };
    },
    keys: async () => [...store.keys()],
    delete: async k => store.delete(k)
  };
  await caches.open('finanse-oldversion');
  await caches.open('udostepnione');
  const self = {
    addEventListener: (ev, fn) => { handlers[ev] = fn; },
    skipWaiting: () => {},
    clients: { claim: () => {} },
    registration: { update: async () => { updateCalls++; } }
  };
  class FakeRequest { constructor(url, o = {}) { this.url = new URL(url, 'https://example.test/finanse/').href; this.cache = o.cache; this.method = o.method || 'GET'; this.mode = o.mode || 'cors'; } }
  const FakeResponse = { error: () => ({ ok: false, status: 0 }), redirect: (u, s) => ({ redirect: u, status: s }) };
  const fakeFetch = async req => { fetchCalls.push(req.url); return { ok: true, url: req.url, body: 'net:' + req.url, clone() { return { ...this }; } }; };

  new Function('self', 'caches', 'Request', 'Response', 'URL', 'location', 'fetch', swSrc)(
    self, caches, FakeRequest, FakeResponse, URL, new URL('https://example.test/finanse/sw.js'), fakeFetch
  );

  let waitP;
  handlers.install({ waitUntil: p => { waitP = p; } });
  await waitP;
  handlers.activate({ waitUntil: p => { waitP = p; } });
  await waitP;
  assert.equal(store.has('finanse-oldversion'), false, 'Stary cache finanse-* powinien zostać usunięty');
  assert.equal(store.has('udostepnione'), true, 'Cache udostepnione nie może być skasowany');

  // Nawigacja ./?dodaj=1 idzie natychmiast z pamięci (0 zapytań sieciowych fetch) i zleca update() w tle
  let respP;
  handlers.fetch({ request: new FakeRequest('https://example.test/finanse/?dodaj=1', { mode: 'navigate' }), respondWith: p => { respP = p; } });
  const navRes = await respP;
  assert.equal(navRes.body, 'cached:https://example.test/finanse/');
  assert.equal(fetchCalls.length, 0, 'Nawigacja nie powinna czekać na sieć');
  assert.equal(updateCalls, 1, 'Nawigacja powinna wywołać registration.update() w tle');

  // Ciężka biblioteka spoza CORE (np. pol.traineddata.gz) pobiera się przy pierwszym użyciu i trafia do cache
  handlers.fetch({ request: new FakeRequest('https://example.test/finanse/vendor/pol.traineddata.gz'), respondWith: p => { respP = p; } });
  const ocr1 = await respP;
  assert.equal(fetchCalls.length, 1);
  assert.ok(ocr1.body.startsWith('net:'));
  handlers.fetch({ request: new FakeRequest('https://example.test/finanse/vendor/pol.traineddata.gz'), respondWith: p => { respP = p; } });
  const ocr2 = await respP;
  assert.equal(fetchCalls.length, 1, 'Drugi odczyt ciężkiej biblioteki powinien pójść z cache');
  assert.equal(ocr2.body, ocr1.body);
});

test('Ui.morph: zachowuje aktywny fokus, kursor w input/textarea i brudne pola nawet przy pojawieniu się banera u góry', () => {
  class MiniNode {
    constructor(nodeType, nodeName) {
      this.nodeType = nodeType; this.nodeName = nodeName; this.childNodes = []; this.attrs = new Map(); this.parentNode = null; this.dataset = {};
    }
    get firstChild() { return this.childNodes[0] || null; }
    get nextSibling() { if (!this.parentNode) return null; const i = this.parentNode.childNodes.indexOf(this); return this.parentNode.childNodes[i + 1] || null; }
    get attributes() { return [...this.attrs.entries()].map(([name, value]) => ({ name, value })); }
    get id() { return this.attrs.get('id') || ''; }
    get textContent() { return this.nodeType === 3 ? this.data : this.childNodes.map(c => c.textContent).join(''); }
    hasAttribute(n) { return this.attrs.has(n); }
    getAttribute(n) { return this.attrs.has(n) ? this.attrs.get(n) : null; }
    setAttribute(n, v) { this.attrs.set(n, String(v)); if (n.startsWith('data-')) this.dataset[n.slice(5)] = String(v); }
    removeAttribute(n) { this.attrs.delete(n); }
    appendChild(c) { if (c.parentNode) c.remove(); c.parentNode = this; this.childNodes.push(c); return c; }
    append(...cs) { cs.forEach(c => this.appendChild(c)); }
    insertBefore(n, ref) { if (!ref) return this.appendChild(n); if (n.parentNode) n.remove(); const i = this.childNodes.indexOf(ref); n.parentNode = this; this.childNodes.splice(i, 0, n); return n; }
    remove() { if (!this.parentNode) return; const i = this.parentNode.childNodes.indexOf(this); if (i >= 0) this.parentNode.childNodes.splice(i, 1); this.parentNode = null; }
    replaceWith(n) { if (!this.parentNode) return; if (n.parentNode) n.remove(); const p = this.parentNode, i = p.childNodes.indexOf(this); this.parentNode = null; n.parentNode = p; p.childNodes[i] = n; }
    contains(target) { if (this === target) return true; return this.childNodes.some(c => c.contains?.(target)); }
  }
  const el = (tag, attrs = {}, ...kids) => {
    const n = new MiniNode(1, tag.toUpperCase());
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (tag.toUpperCase() === 'INPUT') { n.type = attrs.type || 'text'; n.value = attrs.value ?? ''; }
    if (tag.toUpperCase() === 'TEXTAREA') { n.value = kids[0]?.data ?? ''; }
    kids.forEach(k => n.appendChild(typeof k === 'string' ? Object.assign(new MiniNode(3, '#text'), { data: k }) : k));
    return n;
  };

  // Ekran z formularzem (input + textarea + nieaktywne brudne pole #ppl-in)
  const inpAmt = el('input', { id: 'tx-amt', value: '' });
  const areaNote = el('textarea', { id: 'k-add' }, '');
  const dirtyUnfocused = el('input', { id: 'ppl-in', value: '' });
  const panel = el('section', { class: 'panel' }, inpAmt, areaNote, dirtyUnfocused);
  const root = el('main', {}, panel);

  // Użytkownik wpisał tekst do #ppl-in (już bez fokusu) oraz właśnie pisze w #tx-amt (aktywny fokus)
  Ui.markDirty(dirtyUnfocused);
  dirtyUnfocused.value = 'Jan Kowalski';
  Ui.markDirty(inpAmt);
  inpAmt.value = '45,5';
  const doc = { activeElement: inpAmt };
  let panelDetached = false;
  const origReplace = panel.replaceWith.bind(panel);
  panel.replaceWith = (...a) => { panelDetached = true; return origReplace(...a); };

  // W tle pojawia się baner nad formularzem!
  const next1 = el('main', {},
    el('div', { class: 'note' }, 'Rozpoznaję produkty w tle: 40%'),
    el('section', { class: 'panel' },
      el('input', { id: 'tx-amt', value: '' }),
      el('textarea', { id: 'k-add' }, ''),
      el('input', { id: 'ppl-in', value: '' })
    )
  );
  Ui.morph(root, next1, doc);
  assert.equal(panelDetached, false, 'Panel z aktywnym polem nie może zostać odpięty ani podmieniony przy wstawieniu banera');
  assert.equal(root.childNodes.length, 2);
  assert.equal(root.childNodes[1], panel);
  assert.equal(inpAmt.value, '45,5', 'Aktywne pole zachowuje wpisywaną kwotę');
  assert.equal(dirtyUnfocused.value, 'Jan Kowalski', 'Nieaktywne brudne pole zachowuje niewysłany tekst');

  // Teraz użytkownik przenosi fokus do textarea, a baner u góry znika!
  doc.activeElement = areaNote;
  Ui.markDirty(areaNote);
  areaNote.value = 'wczoraj kawa 14 i taksówka 38';
  const next2 = el('main', {},
    el('section', { class: 'panel' },
      el('input', { id: 'tx-amt', value: '' }),
      el('textarea', { id: 'k-add' }, ''),
      el('input', { id: 'ppl-in', value: '' })
    )
  );
  Ui.morph(root, next2, doc);
  assert.equal(panelDetached, false, 'Panel z aktywnym textarea nie może zostać odpięty przy usunięciu banera');
  assert.equal(root.childNodes.length, 1);
  assert.equal(root.childNodes[0], panel);
  assert.equal(areaNote.value, 'wczoraj kawa 14 i taksówka 38');
  assert.equal(inpAmt.value, '45,5');

  // Po wysłaniu formularza (_done = true) pole wraca do nowej wartości z widoku
  inpAmt._done = true;
  Ui.morph(root, el('main', {}, el('section', { class: 'panel' }, el('input', { id: 'tx-amt', value: '' }), el('textarea', { id: 'k-add' }, ''), el('input', { id: 'ppl-in', value: '' }))), { activeElement: null });
  assert.equal(inpAmt.value, '');
});

test('Bezpieczeństwo CSP, brak inline onclick oraz wczesny start motywu i workflow CI', () => {
  const html = fs.readFileSync(path.join(ROOT, 'docs/index.html'), 'utf8');
  assert.ok(html.includes('http-equiv="Content-Security-Policy"'), 'Brak polityki CSP w docs/index.html');
  assert.ok(html.includes("script-src 'self' 'wasm-unsafe-eval' https://apis.google.com;"), 'CSP musi blokować inline skrypty (brak unsafe-inline w script-src)');
  assert.ok(!/script-src[^;]*\s'unsafe-(?:inline|eval)'/.test(html));

  for (const dir of ['src', 'web', 'docs']) {
    for (const f of fs.readdirSync(path.join(ROOT, dir))) {
      if (!/\.(js|html)$/.test(f)) continue;
      const txt = fs.readFileSync(path.join(ROOT, dir, f), 'utf8');
      assert.ok(!/\bon(click|load|error|change|submit|input)\s*=\s*["']/i.test(txt), `Atrybut inline event handler w ${dir}/${f} narusza CSP`);
    }
  }

  const lock = fs.readFileSync(path.join(ROOT, 'web/lock.js'), 'utf8');
  assert.ok(lock.includes("localStorage.getItem('fin-skin')"), 'lock.js powinien nakładać zapamiętany motyw przed pierwszym rysowaniem');

  const ci = fs.readFileSync(path.join(ROOT, '.github/workflows/test.yml'), 'utf8');
  assert.ok(ci.includes('python3 build.py') && ci.includes('git diff --exit-code docs/') && ci.includes('node --test tests/test_finanse.js'));
});

test('Engine.perMonth i nextDate: kwota i „co ile” dają miesięczną część i następny termin', () => {
  assert.equal(Engine.perMonth(100, 6, 'w'), 73);
  assert.equal(Engine.perMonth(280, 1, 'm'), 280);
  assert.equal(Engine.perMonth(600, 6, 'm'), 100);
  assert.equal(Engine.perMonth(100, 3, 'm'), 34);
  for (const q of [[0, 6, 'w'], [100, 0, 'w'], [null, 1, 'm'], [100, 'x', 'm']]) assert.equal(Engine.perMonth(...q), 0);
  assert.equal(Engine.nextDate('2026-12-21', 6, 'w'), '2027-02-01');
  assert.equal(Engine.nextDate('2027-01-31', 1, 'm'), '2027-02-28');
  assert.equal(Engine.nextDate('2026-11-30', 3, 'm'), '2027-02-28');
  assert.equal(Engine.nextDate('2027-03-28', 1, 'w'), '2027-04-04');
});

test('Engine.rhythm: średnia z pełnych miesięcy, bez bieżącego, i propozycja zgodna ze średnią', () => {
  const rzadko = Engine.rhythm([{ d: '2026-09-04', amt: 90 }, { d: '2026-12-17', amt: 60 }, { d: '2026-12-21', amt: 160 }, { d: '2027-01-02', amt: 999 }], '2027-01-02');
  assert.deepEqual([rzadko.avg, rzadko.cost, rzadko.ev, rzadko.un, rzadko.lo, rzadko.hi, rzadko.uneven], [77.5, 90, 5, 'w', 0, 220, true]);
  assert.ok(Math.abs(Engine.perMonth(rzadko.cost, rzadko.ev, rzadko.un) - rzadko.avg) < 10);
  const czesto = Engine.rhythm([321, 235, 78, 220, 244, 134, 8, 174, 434, 50, 763, 404].flatMap((v, i) => [5, 20].map(d => ({ d: `2026-${String(i + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`, amt: v / 2 }))), '2027-01-02');
  assert.deepEqual([czesto.cost, czesto.ev, czesto.un, czesto.n, czesto.uneven], [260, 1, 'm', 12, true]);
  const rowno = Engine.rhythm(Array.from({ length: 6 }, (_, i) => ({ d: `2026-0${i + 4}-10`, amt: 50 })), '2026-10-05');
  assert.equal(rowno.uneven, false);
  assert.equal(Engine.rhythm([{ d: '2027-01-02', amt: 5 }], '2027-01-02'), null);
});

test('Skarbonka co jakiś czas: niewydane przechodzi dalej, a plan nie liczy kategorii drugi raz', () => {
  const s = Engine.normalize({
    settings: { start: '2027-01', now: 5000 }, groups: [{ id: 'g', name: 'Życie', type: 'out' }],
    supplements: [{ id: 'u', name: 'Omega', price: 426, pack: 30, dose: 1 }],
    streams: [{ id: 'sup', name: 'Suplementy', grp: 'g', link: 'supl', steps: [{ from: '', amt: 0 }], jar: 'j', jf: '2027-01' }],
    jars: [{ id: 'j', name: 'Suplementy', typ: 'rep', cost: 280, ev: 1, un: 'm', amt: 0, goal: null, stop: true, steps: [{ from: '2027-01', amt: 280 }], log: [] }],
    tx: { '2027-02': [{ id: 't', d: '2027-02-10', amt: 700, cat: 'sup' }] }
  });
  assert.deepEqual([s.jars[0].cost, s.jars[0].ev, s.jars[0].un, s.jars[0].typ], [280, 1, 'm', 'rep']);
  assert.equal(Engine.jarFlow(s, s.jars[0], '2027-01').bal, 280);
  assert.equal(Engine.jarFlow(s, s.jars[0], '2027-02').bal, -140);
  assert.equal(Engine.jarFlow(s, s.jars[0], '2027-03').bal, 140);
  const r = Engine.compute(s).byM['2027-03'];
  assert.equal(r.v.sup, 0); assert.equal(r.v['jar:j'], 280);
});
