const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const context = vm.createContext({ Intl, Date });
const source = fs.readFileSync(path.join(__dirname, "../static/home-calendar.js"), "utf8");
const testSource = source.replace(/ \};(\s*\}\)\(\);\s*)$/, ", visibleOrderWeeks, moscowDate, readVisibleWeekCount, regularRangeAnchors };$1");
assert.notEqual(testSource, source);
vm.runInContext(testSource + "\nthis.calendar = HomeCalendar;", context);
assert.equal(context.calendar.readVisibleWeekCount(), 2);
for (const [value, expected] of [["5", 5], ["12", 12], [null, 2], ["error", 2], ["2.5", 2], ["1", 2], ["13", 2]]) {
  context.localStorage = { getItem: () => value };
  assert.equal(context.calendar.readVisibleWeekCount(), expected);
}
context.localStorage = { getItem: () => { throw new Error("Blocked storage"); } };
assert.equal(context.calendar.readVisibleWeekCount(), 2);

const now = new Date("2026-11-01T12:00:00Z");
const order = {
  path: "client/order", registered: true, deadline_weeks: ["2026-11-02"],
  calendar_events: { "2027-01-05": "Hidden small event" }, calendar_compact: true,
};
let range = context.calendar.calendarRange(now, [order]);
assert.equal(range.end.toISOString().slice(0, 10), "2026-11-08");
assert.equal(range.start.toISOString().slice(0, 10), "2026-10-26");
range = context.calendar.calendarRange(now, [{ ...order, calendar_compact: false }]);
assert.equal(range.end.toISOString().slice(0, 10), "2027-01-10");
range = context.calendar.calendarRange(now, [{ ...order, calendar_compact: null }]);
assert.equal(range.end.toISOString().slice(0, 10), "2027-01-10");
range = context.calendar.calendarRange(now, [{ ...order, deadline_weeks: ["2027-01-04"] }]);
assert.equal(range.end.toISOString().slice(0, 10), "2027-01-10");

// A larger viewport can display empty future weeks without changing the snapshot.
assert.deepEqual(Array.from(context.calendar.calendarRange(now, [], [], [], false, [], 3).weeks),
  ["2026-10-26", "2026-11-02", "2026-11-09"]);
assert.deepEqual(Array.from(context.calendar.calendarRange(now, [], [], [], false, [], 3, "2026-11-16").weeks),
  ["2026-10-26", "2026-11-02", "2026-11-09", "2026-11-16"]);
assert.equal(context.calendar.snapshotRange(now).count, 2);

// A selected week retains its rows throughout Sunday in Moscow. From Monday,
// only rows with an active unfinished weekly or daily event remain in that week.
const week = "2026-10-26", next = "2026-11-02";
const base = { path: "client/order", deadline_weeks: [week, next], calendar_events: {}, calendar_week_events: {}, calendar_completed: { day: [], week: [] } };
const weeksAt = (record, at) => Array.from(context.calendar.visibleOrderWeeks(record, context.calendar.moscowDate(new Date(at))));
const sunday = "2026-11-01T20:59:59Z", monday = "2026-11-01T21:00:00Z";
assert.deepEqual(weeksAt(base, sunday), [week, next]);
assert.deepEqual(weeksAt(base, monday), [next]);
const finished = { ...base, calendar_events: { "2026-10-27": "Done", "2026-11-02": "Future done" }, calendar_week_events: { [week]: "Weekly done", [next]: "Future weekly done" }, calendar_completed: { day: ["2026-10-27", "2026-11-02"], week: [week, next] } };
assert.deepEqual(weeksAt(finished, sunday), [week, next]);
assert.deepEqual(weeksAt(finished, monday), [next]);
assert.deepEqual(weeksAt({ ...finished, calendar_events: { ...finished.calendar_events, "2026-11-01": "Still to do" } }, monday), [week, next]);
assert.deepEqual(weeksAt({ ...finished, calendar_completed: { day: finished.calendar_completed.day, week: [next] } }, monday), [week, next]);
assert.deepEqual(weeksAt({ ...base, calendar_events: { "2026-10-27": "  " } }, monday), [next]);
// Small-order links have no event row.
assert.deepEqual(weeksAt({ ...finished, calendar_compact: true }, monday), [week, next]);
// Completed and irrelevant events together must not retain a past row.
const closed = { ...base,
  calendar_events: { "2026-10-27": "Delivered", "2026-10-28": "Old reminder" },
  calendar_week_events: { [week]: "Old payment reminder" },
  calendar_completed: { day: ["2026-10-27"], week: [] },
  calendar_inactive: { day: ["2026-10-28"], week: [week] },
};
for (const supplier of [undefined, "glass", "antares"]) {
  const row = { ...closed, work_supplier: supplier };
  assert.deepEqual(weeksAt(row, sunday), [week, next]);
  assert.deepEqual(weeksAt(row, monday), [next]);
  assert.deepEqual(weeksAt({ ...row, calendar_events: { ...row.calendar_events, "2026-10-31": "Still needed" } }, monday), [week, next]);
  assert.deepEqual(weeksAt({ ...row, calendar_inactive: { day: ["2026-10-28"], week: [] } }, monday), [week, next]);
  assert.deepEqual(weeksAt({ ...row, calendar_inactive: null }, monday), [week, next]);
}
// Unknown text or completion formats must not silently hide potentially open work.
assert.deepEqual(weeksAt({ ...finished, calendar_completed: null }, monday), [week, next]);
assert.deepEqual(weeksAt({ ...finished, calendar_events: null }, monday), [week, next]);
assert.deepEqual(weeksAt({ ...finished, calendar_week_events: null }, monday), [week, next]);
// Removing completion restores a past row; different weeks stay independent.
assert.deepEqual(weeksAt({ ...finished, calendar_completed: { day: [], week: [week, next] } }, monday), [week, next]);
const boundary = { ...base, deadline_weeks: ["2026-12-28", "2027-01-04"] };
assert.deepEqual(weeksAt(boundary, "2027-01-03T20:59:59Z"), ["2026-12-28", "2027-01-04"]);
assert.deepEqual(weeksAt(boundary, "2027-01-03T21:00:00Z"), ["2027-01-04"]);
assert.deepEqual(weeksAt({ ...base, registered: false }, monday), []);

// A past week needs open visible work. Selected deadlines, compact links and
// closed free events/payments do not keep it in either the grid or the PNG.
const nowMonday = new Date(monday);
const freeClosed = [
  { date: "2026-10-27", period: "day", text: "Done", is_completed: 1 },
  { date: week, period: "week", text: "Old", is_inactive: 1 },
];
const plansClosed = [
  { date: "2026-10-28", period: "day", is_completed: true },
  { date: week, period: "week", is_inactive: true, is_carryover: true },
];
const saved = JSON.stringify([closed, freeClosed, plansClosed]);
range = context.calendar.calendarRange(nowMonday, [closed, { ...base, calendar_compact: true }], freeClosed, plansClosed);
assert.deepEqual(Array.from(range.weeks), [next, "2026-11-09"]);
assert.equal(context.calendar.snapshotRange(nowMonday, [closed, { ...base, calendar_compact: true }], freeClosed, plansClosed).count, 2);
for (const event of [...freeClosed, ...plansClosed]) {
  const open = { ...event, is_completed: false, is_inactive: 0 };
  range = context.calendar.calendarRange(nowMonday, [closed], [open]);
  assert.equal(range.weeks[0], week);
  assert.equal(context.calendar.snapshotRange(nowMonday, [closed], [open]).count, 3);
  assert.equal(context.calendar.snapshotRange(nowMonday, [closed], [{ ...open, deleted: 1 }]).count, 2);
}
range = context.calendar.calendarRange(nowMonday, [closed], freeClosed, plansClosed, true);
assert.equal(range.weeks[0], week);
assert.equal(range.start.toISOString().slice(0, 10), week);
assert.deepEqual(Array.from(context.calendar.visibleOrderWeeks(closed, context.calendar.moscowDate(nowMonday), true)), [week, next]);
const unselected = { ...finished, deadline_weeks: [] };
assert.deepEqual(Array.from(context.calendar.visibleOrderWeeks(unselected, context.calendar.moscowDate(nowMonday), true)), [week]);
assert.equal(JSON.stringify([closed, freeClosed, plansClosed]), saved);

// An earlier open week must not bring back closed weeks between it and today.
const older = { ...base, deadline_weeks: ["2026-10-12"], calendar_week_events: { "2026-10-12": "Pending" } };
range = context.calendar.calendarRange(nowMonday, [closed, older], freeClosed, plansClosed);
assert.deepEqual(Array.from(range.weeks), ["2026-10-12", next, "2026-11-09"]);
range = context.calendar.calendarRange(nowMonday, [closed, older], freeClosed, plansClosed, true);
assert.deepEqual(Array.from(range.weeks), ["2026-10-12", "2026-10-19", week, next, "2026-11-09"]);
assert.equal(context.calendar.snapshotRange(nowMonday, [closed, older], freeClosed, plansClosed).count, 2);
assert.equal(context.calendar.calendarRange(nowMonday, [{ ...base, calendar_events: { "2026-10-27": "  " } }]).weeks[0], next);
assert.equal(context.calendar.calendarRange(nowMonday, [{ ...base, calendar_events: null }]).weeks[0], week);
assert.equal(context.calendar.calendarRange(nowMonday, [base], [{ date: week, period: "week", is_completed: "unknown" }]).weeks[0], week);
assert.equal(context.calendar.calendarRange(new Date(sunday), [closed], freeClosed, plansClosed).weeks[0], week);

// Supplier dates stay out of both the live calendar range and the PNG period.
const supplier = { ...base, work_supplier: "glass", calendar_week_events: { [week]: "Pending" },
  deadline_weeks: [week, "2027-01-04"] };
assert.deepEqual(Array.from(context.calendar.calendarRange(nowMonday, [supplier], [], [], true).weeks), [next, "2026-11-09"]);
assert.equal(context.calendar.snapshotRange(nowMonday, [supplier]).count, 2);

// A moved payment belongs to its actual month, with its marks and original key.
const regular = {
  id: "budget", revision: 5, category: "regular", payment_date: "2027-01-31", repeat: "monthly",
  title: "Monthly", amount: -2500, completed_dates: ["2027-01-31"],
  occurrence_overrides: {
    "2027-01-31": { date: "2027-02-28", is_important: true, is_trip: true, is_notified: true, is_carryover: true },
    "2027-03-31": { date: "2027-04-01", deleted: true },
    "2027-04-01": { date: "2027-04-02" },
  },
};
assert.deepEqual(Array.from(context.calendar.regularPlans([regular], ["2027-01"])), []);
const february = Array.from(context.calendar.regularPlans([regular], ["2027-02"]));
assert.deepEqual(february.map(entry => [entry.date, entry.id, entry.budget_date, entry.is_completed]), [
  ["2027-02-28", "budget@2027-02-28", "2027-02-28", false],
  ["2027-02-28", "budget@2027-01-31", "2027-01-31", true],
]);
assert.equal(february[1].revision, 5);
assert.equal(february[1].amount, 2500);
for (const flag of ["is_important", "is_trip", "is_notified", "is_carryover"]) {
  assert.equal(february[0][flag], false);
  assert.equal(february[1][flag], true);
}
assert.equal(context.calendar.regularPlans([regular], ["2027-01", "2027-02"]).length, 2);
assert.equal(context.calendar.regularPlans([regular], ["2027-03"]).length, 0);
assert.deepEqual(Array.from(context.calendar.regularPlans([regular], ["2027-04"]), entry => entry.date), ["2027-04-30"]);

// The moved occurrence extends the grid even when its original week is outside it.
const moved = { ...regular, payment_date: "2026-10-31", repeat: "", completed_dates: [],
  occurrence_overrides: { "2026-10-31": { date: "2026-11-17" } } };
const movedAnchors = context.calendar.regularRangeAnchors([moved], next, false);
assert.equal(context.calendar.calendarRange(nowMonday, [], [], movedAnchors).end.toISOString().slice(0, 10), "2026-11-22");
assert.equal(context.calendar.calendarRange(nowMonday, [], [], movedAnchors).weeks[0], next);
const monthlyWithDeletedStart = { ...moved, repeat: "monthly",
  occurrence_overrides: { "2026-10-31": { deleted: true } } };
assert.equal(context.calendar.calendarRange(nowMonday, [], [],
  context.calendar.regularRangeAnchors([monthlyWithDeletedStart], next, true), true).weeks[0], week);
