const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const context = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../static/home-calendar.js'), 'utf8'), context);
const overview = vm.runInContext(fs.readFileSync(path.join(__dirname, '../static/money-overview.js'), 'utf8') + '\nMoneyOverview', context);
const { months } = overview;
const plain = (value) => JSON.parse(JSON.stringify(value));
const plan = (id, changes = {}) => ({ id, date: '2026-10-28', operation: 'incoming', amount: 10001, ...changes });

// Empty months are present across the year boundary; nothing is fabricated.
assert.deepEqual(plain(months([], '2026-12')).map((month) => [month.key, month.income, month.expense]), [
  ['2026-12', 0, 0], ['2027-01', 0, 0],
]);

// Separate equal-valued plans remain distinct, with exact kopecks and date order.
const records = Object.freeze([
  Object.freeze(plan('later', { date: '2026-10-30' })),
  Object.freeze(plan('earlier')),
  Object.freeze(plan('expense', { operation: 'outgoing', amount: 20002 })),
  Object.freeze(plan('free', { path: '', amount: 99 })),
]);
let result = plain(months(records, '2026-10'));
assert.equal(result[0].income, 20101);
assert.equal(result[0].expense, 20002);
assert.equal(result[0].income - result[0].expense, 99);
assert.deepEqual(result[0].incoming.map((item) => item.id), ['earlier', 'free', 'later']);
assert.equal(records[0].id, 'later');

// Only future cash flow is counted, never invoice issuance or unknown flags.
result = plain(months([
  plan('valid'), plan('inactive', { is_inactive: true }), plan('done', { is_completed: true }),
  plan('unknown-inactive', { is_inactive: null }), plan('unknown-completion', { is_completed: 1 }),
  plan('invoice', { operation: 'invoice' }), plan('zero', { amount: 0 }), plan('negative', { amount: -1 }),
  plan('string', { amount: '100' }), plan('fraction', { amount: 12.34 }), plan('other-month', { date: '2026-09-30' }),
  plan('beyond-range', { date: '2027-01-01' }),
], '2026-10'));
assert.deepEqual(result[0].incoming.map((item) => item.id), ['valid']);
assert.equal(result[0].income, 10001);

// A weekly payment crossing a month is counted once in its Monday's month.
result = plain(months([
  plan('weekly', { date: '2026-08-31', period: 'week', amount: 70000 }),
  plan('daily', { date: '2026-09-01', amount: 12345 }),
], '2026-08'));
assert.equal(result[0].income, 70000);
assert.equal(result[1].income, 12345);
assert.equal(result.reduce((sum, month) => sum + month.income, 0), 82345);

// Both forecasts include the signed rows of their own scenario.
const nodes = new Map();
const credit = { id: 'credit-r3', kind: 'card', title: 'Карта & кредит', balance: 3500000 };
context.MoneyCredits = {
  get(id) { return id === credit.id ? credit : null; },
  show() {},
};
context.Date = class extends Date {
  constructor(...args) { super(...(args.length ? args : ['2026-10-28T12:00:00Z'])); }
};
context.document = {
  getElementById(id) {
    if (!nodes.has(id)) nodes.set(id, {
      addEventListener(type, handler) { if (type === 'click') this.click = handler; },
      setAttribute() {},
    });
    return nodes.get(id);
  },
  querySelector() { return { scrollTop: 0 }; },
};
overview.updateBudget([
  { id: 'r1', title: 'Регулярный приход', category: 'regular', month: '2026-10', amount: 4000 },
  { id: 'r2', title: 'Регулярный расход', category: 'regular', month: '2026-10', amount: -3000 },
  { id: 'r3', title: 'Повторяющийся платёж', category: 'regular', month: '2026-10', amount: 10000,
    credit_id: credit.id, payment_date: '2026-10-28', repeat: 'monthly', completed_dates: ['2026-10-28'],
    occurrence_overrides: { '2026-11-28': { date: '2026-12-28', is_inactive: true } } },
  { id: 'p1', title: 'Плановый расход', category: 'plan', month: '2026-10', amount: -4000 },
  { id: 'p2', title: 'Плановый расход', category: 'plan', month: '2026-10', amount: -100 },
  { id: 'p3', title: 'Плановый приход', category: 'plan', month: '2026-10', amount: 8000 },
  { id: 'p4', title: 'Плановый приход', category: 'plan', month: '2026-10', amount: 200 },
  { id: 'p5', title: 'Нулевая строка', category: 'plan', month: '2026-10', amount: 0 },
  { id: 'p6', title: 'Прежний план', month: '2026-11', amount: 200 },
  { id: 'p7', title: 'Приход в пессимистичном', category: 'plan', scenario: 'pessimistic', month: '2026-10', amount: 500 },
  { id: 'p8', title: 'Расход в оптимистичном', category: 'plan', scenario: 'optimistic', month: '2026-10', amount: -600 },
], overview.writeVersion());
overview.show(records, { anchor: { before() {} }, collapsible: false, loaded: true });
const forecastTotals = (markup) => [...markup.matchAll(/<div class="money-net-totals">(.*?)<\/div>/g)].map(([, row]) =>
  [...row.matchAll(/<span class="money-net-total">([^<]+) <strong class="([^"]*)">([^<]+)<\/strong><\/span>/g)]
    .map(([, label, color, amount]) => [label, color, amount]));
const markup = nodes.get('moneyMonths').innerHTML;
const totals = forecastTotals(markup);
assert.equal(totals.length, 2);
assert.deepEqual(totals[0], [
  ['ИТОГО без плана', 'positive', '+10,99 ₽'],
  ['Пессимистичный прогноз', 'negative', '−25,01 ₽'],
  ['Оптимистичный прогноз', 'positive', '+86,99 ₽'],
]);
assert.deepEqual(totals[1].map(([, , amount]) => amount), ['0 ₽', '0 ₽', '+2 ₽']);
assert.match(markup, /data-money-budget-column="plan" data-money-budget-scenario="pessimistic"[^]*?Приход в пессимистичном[^]*?data-money-budget-column="plan" data-money-budget-scenario="optimistic"[^]*?Расход в оптимистичном/);
assert.match(markup, /data-money-item="earlier" title="28 октября 2026[^"]+"[^>]+data-calendar-date="2026-10-28"[^>]*><span class="money-item-caption">/);
assert.match(markup, /data-money-item="expense"[^>]+data-calendar-date="2026-10-28"[^>]*><span class="money-item-caption">/);
assert.equal((markup.match(/money-budget-completed/g) || []).length, 1);
assert.match(markup, /money-item-credit"> · Карта &amp; кредит<\/span>/);
assert.doesNotMatch(markup, /data-money-budget-month="2026-12"/);

// Navigation shifts the pair by one month and reveals the December occurrences.
nodes.get('moneyLater').click();
const shiftedMarkup = nodes.get('moneyMonths').innerHTML;
const totalsBeforeUnlink = forecastTotals(shiftedMarkup);
assert.equal(totalsBeforeUnlink.length, 2);
assert.deepEqual(totalsBeforeUnlink[0], totals[1]);
assert.deepEqual(totalsBeforeUnlink[1].map(([, , amount]) => amount), ['+100 ₽', '+100 ₽', '+100 ₽']);
assert.equal((shiftedMarkup.match(/money-budget-inactive/g) || []).length, 1);
assert.match(shiftedMarkup, /data-calendar-budget-date="2026-11-28" data-calendar-date="2026-12-28" data-invoice-plan="r3@2026-11-28"[^>]+data-money-item="budget-2026-12-r3-2026-11-28"/);
assert.match(shiftedMarkup, /data-calendar-budget-date="2026-12-28" data-calendar-date="2026-12-28" data-invoice-plan="r3@2026-12-28"[^>]+data-money-item="budget-2026-12-r3"/);
const linkedPayment = overview.budgetRecords().find(row => row.id === 'r3');
overview.applyCreditChange([{ ...linkedPayment, credit_id: '', revision: 2 }]);
const unlinkedMarkup = nodes.get('moneyMonths').innerHTML;
assert.doesNotMatch(unlinkedMarkup, /money-item-credit/);
assert.deepEqual(forecastTotals(unlinkedMarkup), totalsBeforeUnlink);
console.log('Money overview: month boundaries, exact sums, filters, weekly plans and both forecast scenarios verified.');
