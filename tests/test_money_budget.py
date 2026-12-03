import json
import unittest
import uuid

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

    def test_invalid_input_does_not_add_a_budget_row(self):
        identity = str(uuid.uuid4())
        for changes in ({'month': '2026-13'}, {'month': '2026-1'}, {'month': '0000-12'},
                        {'title': ' '}, {'title': 'раз\nдва'}, {'title': 'x' * 251},
                        {'amount': '--1'}, {'amount': '-1 000 000 000'}, {'amount': '-1,001'},
                        {'amount': '1,001'}, {'amount': 'NaN'}, {'amount': 100},
                        {'deleted': 0}, {'revision': True}):
            with self.subTest(changes=changes):
                self.assertEqual(self.post(identity, **changes)[0], 400)
        self.assertEqual(self.overview()['money_budget'], [])
