import json
import unittest
import uuid

import local_metadata
import money_budget
import test_server as fixtures


class MoneyBudgetTests(unittest.TestCase):
    setUp = fixtures.ManagerTests.setUp
    tearDown = fixtures.ManagerTests.tearDown
    folder = fixtures.ManagerTests.folder
    file = fixtures.ManagerTests.file
    http = fixtures.ManagerTests.http

    def post(self, identity, **changes):
        return self.http('/api/money-budget', 'POST', json.dumps({
            'id': identity, 'revision': 0, 'month': '2026-12',
            'title': ' Печать и монтаж ', 'amount': '1 200,30', 'deleted': False,
            **changes,
        }))

    def overview(self):
        status, _, body = self.http('/api/orders')
        self.assertEqual(status, 200, body)
        return json.loads(body)

    def occurrence(self, identity, scheduled, revision, day=None, **changes):
        return self.http('/api/money-budget-calendar-occurrence', 'POST', json.dumps({
            'id': identity, 'occurrence_date': scheduled, 'date': day or scheduled,
            'revision': revision, 'period': 'day', **changes,
        }))

    def test_monthly_rows_share_order_versions_and_history(self):
        identity, second, next_month = (str(uuid.uuid4()) for _ in range(3))
        status, _, body = self.post(identity)
        self.assertEqual(status, 200, body)
        original = json.loads(body)
        self.assertEqual((original['title'], original['amount'], original['revision']), ('Печать и монтаж', 120030, 1))
        self.assertEqual(json.loads(self.post(identity)[2]), original)
        self.assertEqual(self.post(second, title='Резерв', amount='0')[0], 200)
        self.assertEqual(self.post(next_month, month='2027-01', amount='−1 200,30')[0], 200)
        self.assertEqual(self.post(identity, title='Позднее создание')[0], 409)
        self.assertEqual(self.post(identity, revision=1, month='2027-01')[0], 409)

        status, _, body = self.post(identity, revision=1, title='Монтаж', amount='-90,10')
        self.assertEqual(status, 200, body)
        revised = json.loads(body)
        self.assertEqual((revised['id'], revised['amount'], revised['revision']), (identity, -9010, 2))
        self.assertEqual(self.post(identity, revision=1, amount='30')[0], 409)
        overview = self.overview()
        self.assertEqual([row['id'] for row in overview['money_budget']], [identity, second, next_month])
        self.assertEqual([row['amount'] for row in overview['money_budget']], [-9010, 0, -120030])
        self.assertEqual([row['category'] for row in overview['money_budget']], ['plan', 'plan', 'plan'])
        self.assertEqual([row['scenario'] for row in overview['money_budget']], ['optimistic', 'optimistic', 'pessimistic'])
        self.assertEqual(overview['calendar_invoice_plans'], [])

        status, _, body = self.post(identity, revision=2, deleted=True)
        self.assertEqual(status, 200, body)
        deleted = json.loads(body)
        self.assertEqual((deleted['title'], deleted['amount'], deleted['deleted']), ('Монтаж', -9010, 1))
        self.assertEqual(json.loads(self.post(identity, revision=2, deleted=True)[2]), deleted)
        self.assertEqual([row['id'] for row in self.overview()['money_budget']], [second, next_month])
        self.assertEqual(self.post(identity, revision=3)[0], 409)
        with fixtures.manager.order_store().connect() as db:
            history = [json.loads(row[0]) for row in db.execute(
                "SELECT data FROM metadata_history WHERE entity='money_budget' AND identity=? ORDER BY seq", (identity,))]
        self.assertEqual([(row['revision'], row['amount']) for row in history], [(1, 120030), (2, -9010)])

    def test_legacy_rows_and_history_remain_in_plan_and_regular_rows_stay_separate(self):
        identity, regular = str(uuid.uuid4()), str(uuid.uuid4())
        with fixtures.manager.order_store().connect() as db:
            local_metadata.schema(db)
            db.execute("""CREATE TABLE money_budget (
                id TEXT PRIMARY KEY, revision INTEGER NOT NULL, month TEXT NOT NULL,
                title TEXT NOT NULL, amount INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0,
                created REAL NOT NULL, updated REAL NOT NULL)""")
            local_metadata.audit(db, 'money_budget')
            db.execute("INSERT INTO money_budget VALUES (?,1,'2026-12','Печать',20000,0,1,1)", (identity,))
            db.execute('UPDATE money_budget SET amount=25000,revision=2 WHERE id=?', (identity,))
        self.assertEqual([(row['id'], row['category'], row['amount'], row['revision']) for row in self.overview()['money_budget']],
                         [(identity, 'plan', 25000, 2)])
        status, _, body = self.post(regular, category='regular', title='Аренда', amount='-300')
        self.assertEqual(status, 200, body)
        original = json.loads(body)
        self.assertEqual(original['category'], 'regular')
        self.assertEqual(json.loads(self.post(regular, category='regular', title='Аренда', amount='-300')[2]), original)
        self.assertEqual(self.post(regular, revision=1, category='plan')[0], 409)
        self.assertEqual(self.post(identity, revision=2, category='plan', title='Печать', amount='750')[0], 200)
        status, _, body = self.post(regular, revision=1, amount='-300,01')
        self.assertEqual(status, 200, body)
        self.assertEqual(json.loads(body)['category'], 'regular')
        self.assertEqual([(row['id'], row['category'], row['amount']) for row in self.overview()['money_budget']],
                         [(identity, 'plan', 75000), (regular, 'regular', -30001)])
        self.assertEqual(self.post(regular, revision=2, category='regular', deleted=True)[0], 200)
        self.assertEqual([row['id'] for row in self.overview()['money_budget']], [identity])
        with fixtures.manager.order_store().connect() as db:
            history = [json.loads(row[0]) for row in db.execute(
                "SELECT data FROM metadata_history WHERE entity='money_budget' AND identity=? ORDER BY seq", (identity,))]
        self.assertEqual([(row['revision'], row['amount'], row.get('category')) for row in history],
                         [(1, 20000, None), (2, 25000, 'plan')])

    def test_plan_scenarios_migrate_by_sign_without_changing_revisions_or_history(self):
        identities = tuple(str(uuid.uuid4()) for _ in range(4))
        with fixtures.manager.order_store().connect() as db:
            local_metadata.schema(db)
            db.execute("""CREATE TABLE money_budget (
                id TEXT PRIMARY KEY, revision INTEGER NOT NULL, month TEXT NOT NULL,
                title TEXT NOT NULL, amount INTEGER NOT NULL, deleted INTEGER NOT NULL,
                created REAL NOT NULL, updated REAL NOT NULL, category TEXT NOT NULL)""")
            local_metadata.audit(db, 'money_budget')
            for index, (identity, amount, category) in enumerate(zip(identities, (500, -900, 0, -400), ('plan', 'plan', 'plan', 'regular'))):
                db.execute("INSERT INTO money_budget VALUES (?,1,'2026-12','План',?,0,?,?,?)",
                           (identity, amount, index, index, category))
            db.execute("UPDATE money_budget SET amount=700,revision=2 WHERE id=?", (identities[0],))
            history_before = [row[0] for row in db.execute("SELECT data FROM metadata_history WHERE entity='money_budget' ORDER BY seq")]

        rows = self.overview()['money_budget']
        self.assertEqual([(row['id'], row['amount'], row['revision'], row['scenario']) for row in rows], [
            (identities[0], 700, 2, 'optimistic'), (identities[1], -900, 1, 'pessimistic'),
            (identities[2], 0, 1, 'optimistic'), (identities[3], -400, 1, ''),
        ])
        self.assertEqual(self.overview()['money_budget'], rows)
        with fixtures.manager.order_store().connect() as db:
            self.assertEqual([row[0] for row in db.execute("SELECT scenario FROM money_budget ORDER BY created")],
                             ['optimistic', 'pessimistic', 'optimistic', ''])
            self.assertEqual([row[0] for row in db.execute("SELECT data FROM metadata_history WHERE entity='money_budget' ORDER BY seq")],
                             history_before)

    def test_plan_scenario_is_independent_from_sign_and_editable(self):
        income, expense = (str(uuid.uuid4()) for _ in range(2))
        status, _, body = self.post(income, scenario='pessimistic', amount='25')
        self.assertEqual(status, 200, body)
        self.assertEqual((json.loads(body)['scenario'], json.loads(body)['amount']), ('pessimistic', 2500))
        status, _, body = self.post(expense, scenario='optimistic', amount='-20')
        self.assertEqual(status, 200, body)
        self.assertEqual((json.loads(body)['scenario'], json.loads(body)['amount']), ('optimistic', -2000))
        self.assertEqual(json.loads(self.post(income, revision=1, amount='-25')[2])['scenario'], 'pessimistic')

        moved = dict(revision=2, scenario='optimistic', amount='-25')
        status, _, body = self.post(income, **moved)
        self.assertEqual(status, 200, body)
        moved_record = json.loads(body)
        self.assertEqual((moved_record['month'], moved_record['amount'], moved_record['revision'], moved_record['scenario']),
                         ('2026-12', -2500, 3, 'optimistic'))
        self.assertEqual(json.loads(self.post(income, **moved)[2]), moved_record)
        self.assertEqual(self.post(income, revision=2, scenario='pessimistic', amount='-25')[0], 409)
        self.assertEqual(json.loads(self.http('/api/money-budget?id=' + income)[2]), moved_record)
        with fixtures.manager.order_store().connect() as db:
            history = [json.loads(row[0]) for row in db.execute(
                "SELECT data FROM metadata_history WHERE entity='money_budget' AND identity=? ORDER BY seq", (income,))]
        self.assertEqual([(row['revision'], row['scenario']) for row in history], [(1, 'pessimistic'), (2, 'pessimistic')])

    def test_invalid_input_does_not_add_a_budget_row(self):
        identity = str(uuid.uuid4())
        for changes in ({'month': '2026-13'}, {'month': '2026-1'}, {'month': '0000-12'},
                        {'title': ' '}, {'title': 'раз\nдва'}, {'title': 'x' * 251},
                        {'amount': '--1'}, {'amount': '-1 000 000 000'}, {'amount': '-1,001'},
                        {'amount': '1,001'}, {'amount': 'NaN'}, {'amount': 100},
                        {'deleted': 0}, {'revision': True}, {'category': 'other'}, {'category': None},
                        {'scenario': 'other'}, {'scenario': None}, {'scenario': []}, {'scenario': ''},
                        {'category': 'regular', 'scenario': 'optimistic'}):
            with self.subTest(changes=changes):
                self.assertEqual(self.post(identity, **changes)[0], 400)
        self.assertEqual(self.overview()['money_budget'], [])

    def test_dated_regular_payment_has_one_identity_and_a_monthly_schedule(self):
        identity = str(uuid.uuid4())
        fields = {'category': 'regular', 'month': '2027-01', 'payment_date': '2027-01-31', 'repeat': 'monthly'}
        status, _, body = self.post(identity, **fields)
        self.assertEqual(status, 200, body)
        saved = json.loads(body)
        self.assertEqual(self.overview()['money_budget'], [saved])
        self.assertEqual(json.loads(self.http('/api/money-budget?id=' + identity)[2]), saved)
        self.assertEqual([money_budget.occurrence_date(saved, month) for month in
                          ('2026-12', '2027-01', '2027-02', '2027-03', '2028-02')],
                         [None, '2027-01-31', '2027-02-28', '2027-03-31', '2028-02-29'])
        self.assertIsNone(money_budget.occurrence_date({**saved, 'repeat': ''}, '2027-02'))
        self.assertIsNone(money_budget.occurrence_date({**saved, 'category': 'plan'}, '2027-01'))
        self.assertEqual(self.overview()['calendar_invoice_plans'], [])
        moved = {**fields, 'revision': 1, 'month': '2027-02', 'payment_date': '2027-02-05'}
        status, _, body = self.post(identity, **moved)
        self.assertEqual(status, 200, body)
        revised = json.loads(body)
        self.assertEqual((revised['id'], revised['month'], revised['revision']), (identity, '2027-02', 2))
        self.assertEqual(json.loads(self.post(identity, **moved)[2]), revised)
        self.assertEqual(self.post(identity, revision=2, month='2027-02', deleted=True)[0], 200)
        self.assertEqual(self.http('/api/money-budget?id=' + identity)[0], 404)
        self.assertEqual(self.overview()['money_budget'], [])

    def test_payment_schedule_validation(self):
        identity = str(uuid.uuid4())
        for changes in ({'repeat': 'monthly'}, {'payment_date': '2026-12-01'},
                        {'category': 'regular', 'repeat': 'monthly'},
                        {'category': 'regular', 'payment_date': '2026-11-30'},
                        {'category': 'regular', 'payment_date': '2026-12-32'},
                        {'category': 'regular', 'repeat': 'weekly'}):
            with self.subTest(changes=changes):
                self.assertEqual(self.post(identity, **changes)[0], 400)
        self.assertEqual(self.overview()['money_budget'], [])

    def test_completion_is_reversible_for_one_scheduled_date_and_preserves_history(self):
        identity = str(uuid.uuid4())
        fields = {'category': 'regular', 'month': '2027-01', 'payment_date': '2027-01-31', 'repeat': 'monthly'}
        self.assertEqual(json.loads(self.post(identity, **fields)[2])['completed_dates'], [])

        def mark(day, revision, value=True, **changes):
            return self.http('/api/money-budget-calendar-completed', 'POST', json.dumps({
                'id': identity, 'date': day, 'revision': revision, 'is_completed': value, **changes,
            }))

        self.assertEqual(mark('2027-02-27', 1)[0], 409)
        self.assertEqual(mark('2027-02-30', 1)[0], 400)
        self.assertEqual(mark('2027-02-28', 1, 1)[0], 400)
        self.assertEqual(mark('2027-02-28', 1, period='week')[0], 400)
        status, _, body = mark('2027-02-28', 1)
        self.assertEqual(status, 200, body)
        marked = json.loads(body)
        self.assertEqual((marked['id'], marked['revision'], marked['completed_dates']), (identity, 2, ['2027-02-28']))
        self.assertEqual(json.loads(mark('2027-02-28', 1)[2]), marked)
        self.assertEqual(mark('2027-03-31', 1)[0], 409)
        self.assertEqual(mark('2027-03-31', 2)[0], 200)
        self.assertEqual(self.post(identity, **{**fields, 'revision': 3, 'amount': '-300'})[0], 200)
        status, _, body = mark('2027-02-28', 4, False)
        self.assertEqual(status, 200, body)
        expected = json.loads(body)
        self.assertEqual(expected['completed_dates'], ['2027-03-31'])
        self.assertEqual(expected['payment_date'], '2027-01-31')
        self.assertEqual(self.overview()['money_budget'], [expected])
        self.assertEqual(json.loads(self.http('/api/money-budget?id=' + identity)[2]), expected)
        with fixtures.manager.order_store().connect() as db:
            history = [json.loads(row[0]) for row in db.execute(
                "SELECT data FROM metadata_history WHERE entity='money_budget' AND identity=? ORDER BY seq", (identity,))]
        self.assertEqual([json.loads(row['completed_dates']) for row in history],
                         [[], ['2027-02-28'], ['2027-02-28', '2027-03-31'], ['2027-02-28', '2027-03-31']])

    def test_plan_and_undated_regular_rows_have_no_completable_dates(self):
        for category in ('plan', 'regular'):
            identity = str(uuid.uuid4())
            self.assertEqual(self.post(identity, category=category)[0], 200)
            self.assertEqual(self.http('/api/money-budget-calendar-completed', 'POST', json.dumps({
                'id': identity, 'date': '2026-12-01', 'revision': 1, 'is_completed': True,
            }))[0], 409)

    def test_calendar_occurrence_move_flags_deletion_and_undo_keep_the_series(self):
        identity = str(uuid.uuid4())
        self.assertEqual(self.post(identity, category='regular', month='2027-01',
                                   payment_date='2027-01-31', repeat='monthly')[0], 200)
        scheduled = '2027-02-28'
        flags = ('is_completed', 'is_important', 'is_trip', 'is_inactive', 'is_notified', 'is_carryover')
        revision = 1
        for flag in flags:
            status, _, body = self.occurrence(identity, scheduled, revision, **{flag: True})
            self.assertEqual(status, 200, body)
            revision += 1
            self.assertEqual(json.loads(body)['revision'], revision)

        for day in ('2027-02-28', '2027-02-21', '2027-02-14', '2027-02-07'):
            status, _, body = self.occurrence(identity, scheduled, revision, day, days=-7)
            self.assertEqual(status, 200, body)
            revision += 1
        visible = '2027-01-31'
        moved = json.loads(body)
        expected = {'date': visible, **{flag: True for flag in flags if flag != 'is_completed'}}
        self.assertEqual(moved['occurrence_overrides'], {scheduled: expected})
        self.assertEqual(moved['completed_dates'], [scheduled])
        self.assertEqual(moved['payment_date'], visible)
        self.assertEqual(self.occurrence(identity, scheduled, revision, is_completed=False)[0], 409)
        self.assertEqual(self.occurrence(identity, visible, revision - 1, is_notified=True)[0], 409)

        status, _, body = self.occurrence(identity, scheduled, revision, visible, deleted=True)
        self.assertEqual(status, 200, body)
        removed = json.loads(body)
        self.assertEqual(removed['occurrence_overrides'], {scheduled: {**expected, 'deleted': True}})
        self.assertEqual(json.loads(self.occurrence(identity, scheduled, revision, visible, deleted=True)[2]), removed)
        revision += 1
        self.assertEqual(self.occurrence(identity, scheduled, revision, visible, is_notified=False)[0], 409)
        status, _, body = self.occurrence(identity, scheduled, revision, visible, deleted=False)
        self.assertEqual(status, 200, body)
        restored = json.loads(body)
        self.assertEqual(restored['occurrence_overrides'], moved['occurrence_overrides'])
        self.assertEqual(self.overview()['money_budget'], [restored])
        revision += 1
        status, _, body = self.occurrence(identity, scheduled, revision, visible, is_completed=False)
        self.assertEqual(status, 200, body)
        self.assertEqual(json.loads(body)['completed_dates'], [])
        with fixtures.manager.order_store().connect() as db:
            history = [json.loads(row[0]) for row in db.execute(
                "SELECT data FROM metadata_history WHERE entity='money_budget' AND identity=? ORDER BY seq", (identity,))]
        self.assertEqual(len(history), revision)
        self.assertEqual(json.loads(history[-2]['occurrence_overrides']), removed['occurrence_overrides'])

    def test_calendar_occurrence_validates_each_action_and_calendar_bounds(self):
        identity = str(uuid.uuid4())
        start = '9999-12-31'
        self.assertEqual(self.post(identity, category='regular', month='9999-12', payment_date=start)[0], 200)
        for changes in ({}, {'deleted': 1}, {'is_trip': None}, {'days': True}, {'days': 0},
                        {'days': -2}, {'days': 8}, {'days': 1}, {'deleted': True, 'is_important': True},
                        {'period': 'week', 'is_carryover': True}):
            with self.subTest(changes=changes):
                self.assertEqual(self.occurrence(identity, start, 1, **changes)[0], 400)
        self.assertEqual(self.occurrence(identity, '9999-12-30', 1, is_notified=True)[0], 409)
        status, _, body = self.occurrence(identity, start, 1, days=-1)
        self.assertEqual(status, 200, body)
        status, _, body = self.occurrence(identity, start, 2, '9999-12-30', days=1)
        self.assertEqual(status, 200, body)
        self.assertEqual(json.loads(body)['occurrence_overrides'], {})

    def test_calendar_occurrence_migration_preserves_existing_completed_dates_and_history(self):
        identity = str(uuid.uuid4())
        scheduled = '2027-03-31'
        with fixtures.manager.order_store().connect() as db:
            local_metadata.schema(db)
            db.execute("""CREATE TABLE money_budget (
                id TEXT PRIMARY KEY, revision INTEGER NOT NULL, month TEXT NOT NULL,
                title TEXT NOT NULL, amount INTEGER NOT NULL, deleted INTEGER NOT NULL,
                created REAL NOT NULL, updated REAL NOT NULL, category TEXT NOT NULL,
                payment_date TEXT NOT NULL, repeat TEXT NOT NULL, completed_dates TEXT NOT NULL)""")
            local_metadata.audit(db, 'money_budget')
            db.execute("INSERT INTO money_budget VALUES (?,1,'2027-01','Аренда',-30000,0,1,1,'regular','2027-01-31','monthly','[]')", (identity,))
            db.execute('UPDATE money_budget SET completed_dates=?,revision=2 WHERE id=?', (json.dumps([scheduled]), identity))

        migrated = self.overview()['money_budget'][0]
        self.assertEqual((migrated['revision'], migrated['completed_dates'], migrated['occurrence_overrides']), (2, [scheduled], {}))
        status, _, body = self.occurrence(identity, scheduled, 2, days=1)
        self.assertEqual(status, 200, body)
        changed = json.loads(body)
        self.assertEqual((changed['completed_dates'], changed['occurrence_overrides']), ([scheduled], {scheduled: {'date': '2027-04-01'}}))
        with fixtures.manager.order_store().connect() as db:
            history = [json.loads(row[0]) for row in db.execute(
                "SELECT data FROM metadata_history WHERE entity='money_budget' AND identity=? ORDER BY seq", (identity,))]
        self.assertEqual([row['revision'] for row in history], [1, 2])
        self.assertNotIn('occurrence_overrides', history[0])
        self.assertEqual(json.loads(history[1]['occurrence_overrides']), {})
