import json
import unittest
from uuid import uuid4

import test_server as fixtures


class MoneyCreditTests(unittest.TestCase):
    setUp = fixtures.ManagerTests.setUp
    tearDown = fixtures.ManagerTests.tearDown
    folder = fixtures.ManagerTests.folder
    file = fixtures.ManagerTests.file
    http = fixtures.ManagerTests.http

    def post(self, route, payload, headers=None):
        status, _, body = self.http(route, "POST", json.dumps(payload),
                                    {"Content-Type": "application/json", **(headers or {})})
        return status, json.loads(body)

    def credit(self, identity, **changes):
        return self.post("/api/money-credit", {
            "id": identity, "revision": 0, "title": " Основной кредит ",
            "kind": "loan", "balance": "2 000,40", "deleted": False, **changes,
        })

    def payment(self, identity, **changes):
        return self.post("/api/money-budget", {
            "id": identity, "revision": 0, "month": "2026-12", "title": "Ежемесячный платёж",
            "category": "regular", "amount": "-200", "deleted": False, **changes,
        })

    def overview(self):
        status, _, body = self.http("/api/orders")
        self.assertEqual(status, 200, body)
        return json.loads(body)

    def test_balances_are_manual_versioned_and_idempotent(self):
        first, second = str(uuid4()), str(uuid4())
        self.assertEqual(self.overview()["money_credits"], [])
        status, original = self.credit(first)
        self.assertEqual(status, 200)
        self.assertEqual((original["title"], original["kind"], original["balance"], original["revision"]),
                         ("Основной кредит", "loan", 200040, 1))
        self.assertEqual(self.credit(first), (200, original))
        self.assertEqual(self.credit(second, title="Кредитка", kind="card", balance="0")[0], 200)
        status, revised = self.credit(first, revision=1, balance="1500,75")
        self.assertEqual(status, 200)
        self.assertEqual((revised["balance"], revised["revision"]), (150075, 2))
        self.assertEqual(self.credit(first, revision=1, balance="1500,75"), (200, revised))
        self.assertEqual(self.credit(first, revision=1, balance="1100")[0], 409)
        self.assertEqual([(row["id"], row["balance"]) for row in self.overview()["money_credits"]],
                         [(first, 150075), (second, 0)])
        with fixtures.manager.order_store().connect() as db:
            entries = [json.loads(row["data"]) for row in db.execute(
                "SELECT data FROM metadata_history WHERE entity='money_credits' AND identity=? ORDER BY seq", (first,))]
        self.assertEqual([(row["balance"], row["revision"]) for row in entries], [(200040, 1)])

    def test_credit_deletion_detaches_payment_preserving_occurrences_and_balance(self):
        credit_id, payment_id, other_id = (str(uuid4()) for _ in range(3))
        self.assertEqual(self.credit(credit_id)[0], 200)
        self.assertEqual(self.payment(other_id)[1]["credit_id"], "")
        schedule = {"payment_date": "2026-12-27", "repeat": "monthly"}
        status, payment = self.payment(payment_id, credit_id=credit_id, **schedule)
        self.assertEqual(status, 200)
        self.assertEqual(payment["credit_id"], credit_id)
        status, payment = self.payment(payment_id, revision=1, amount="-201")
        self.assertEqual(status, 200)
        self.assertEqual(payment["credit_id"], credit_id)
        occurrence = {
            "id": payment_id, "occurrence_date": "2026-12-27", "date": "2026-12-27", "period": "day",
        }
        self.assertEqual(self.post("/api/money-budget-calendar-occurrence", {
            **occurrence, "revision": 2, "is_completed": True,
        })[0], 200)
        status, payment = self.post("/api/money-budget-calendar-occurrence", {
            **occurrence, "revision": 3, "days": 1,
        })
        self.assertEqual(status, 200)
        self.assertEqual(self.overview()["money_credits"][0]["balance"], 200040)
        status, deleted = self.credit(credit_id, revision=1, deleted=True)
        self.assertEqual(status, 200)
        self.assertEqual((deleted["deleted"], deleted["revision"], deleted["balance"]), (1, 2, 200040))
        self.assertEqual(len(deleted["budget_rows"]), 1)
        detached = deleted["budget_rows"][0]
        self.assertEqual(detached["revision"], payment["revision"] + 1)
        self.assertEqual(detached["credit_id"], "")
        self.assertEqual({key: value for key, value in detached.items() if key not in {"revision", "credit_id", "updated"}},
                         {key: value for key, value in payment.items() if key not in {"revision", "credit_id", "updated"}})
        rows = self.overview()
        self.assertEqual(rows["money_credits"], [])
        self.assertEqual(rows["money_budget"], [rows["money_budget"][0], detached])
        self.assertEqual(rows["money_budget"][0]["id"], other_id)
        self.assertEqual(self.credit(credit_id, revision=1, deleted=True), (200, deleted))
        status, revised = self.payment(payment_id, revision=5, title="Платёж после удаления кредита")
        self.assertEqual(status, 200)
        self.assertEqual(self.credit(credit_id, revision=1, deleted=True)[1]["budget_rows"], [revised])
        self.assertEqual(self.payment(str(uuid4()), credit_id=credit_id)[0], 409)
        with fixtures.manager.order_store().connect() as db:
            old = json.loads(db.execute(
                "SELECT data FROM metadata_history WHERE entity='money_budget' AND identity=? ORDER BY seq DESC LIMIT 1 OFFSET 1",
                (payment_id,),
            ).fetchone()["data"])
        self.assertEqual((old["credit_id"], old["revision"]), (credit_id, 4))

    def test_credit_and_link_validation(self):
        credit_id = str(uuid4())
        for changes in ({"kind": "debit"}, {"title": "\nНазвание"}, {"title": "x" * 151},
                        {"balance": "-0,01"}, {"balance": "1,001"}, {"balance": 100},
                        {"revision": True}, {"deleted": 0}):
            with self.subTest(changes=changes):
                self.assertEqual(self.credit(credit_id, **changes)[0], 400)
        self.assertEqual(self.post("/api/money-credit", {}, {"Origin": "https://example.invalid"})[0], 403)
        self.assertEqual(self.credit(credit_id)[0], 200)
        for changes in ({"category": "plan"}, {"amount": "1"}, {"amount": "0"}, {"credit_id": None}):
            with self.subTest(changes=changes):
                self.assertEqual(self.payment(str(uuid4()), **{"credit_id": credit_id, **changes})[0], 400)
        self.assertEqual(self.payment(str(uuid4()), credit_id=str(uuid4()))[0], 409)
        self.assertEqual(self.overview()["money_budget"], [])
        identity = str(uuid4())
        self.assertEqual(self.payment(identity, credit_id=credit_id)[0], 200)
        self.assertEqual(self.payment(identity, revision=1, credit_id="", amount="1")[0], 200)
        self.assertEqual(self.overview()["money_budget"][0]["credit_id"], "")
