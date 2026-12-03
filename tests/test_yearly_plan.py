import json
import unittest
import uuid

import test_server as fixtures


class YearlyPlanTests(unittest.TestCase):
    setUp = fixtures.ManagerTests.setUp
    tearDown = fixtures.ManagerTests.tearDown
    folder = fixtures.ManagerTests.folder
    file = fixtures.ManagerTests.file
    http = fixtures.ManagerTests.http

    route = "/api/yearly-plan"

    def post(self, **changes):
        status, _, body = self.http(self.route, "POST", json.dumps({
            "id": str(uuid.uuid4()), "revision": 0, "year": 2027, "month": 0,
            "title": "Годовая цель", "goal_id": None, "completed": False, "deleted": False,
            **changes,
        }), {"Content-Type": "application/json"})
        return status, json.loads(body)

    def test_goal_deletion_unlinks_tasks_with_history_and_requires_new_revision(self):
        status, [goal] = self.post()
        self.assertEqual(status, 200)
        task = {"id": str(uuid.uuid4()), "month": 1, "title": "Заказать образцы", "goal_id": goal["id"]}
        status, [_, original] = self.post(**task)
        self.assertEqual(status, 200)
        self.assertEqual(self.post(**task), (200, [goal, original]))
        self.assertEqual(self.post(**{**task, "year": 2028, "id": str(uuid.uuid4())})[0], 409)
        removal = {"id": goal["id"], "revision": 1, "deleted": True}
        status, [unlinked] = self.post(**removal)
        self.assertEqual(status, 200)
        self.assertIsNone(unlinked["goal_id"])
        self.assertEqual(unlinked["revision"], 2)
        self.assertEqual(self.post(**removal), (200, [unlinked]))
        self.assertEqual(self.post(**{**task, "revision": 1, "completed": True})[0], 409)
        status, [completed] = self.post(**{**task, "revision": 2, "completed": True, "goal_id": None})
        self.assertEqual(status, 200)
        self.assertEqual(completed["completed"], 1)
        self.assertEqual(json.loads(self.http(self.route + "?year=2027")[2]), [completed])
        self.assertEqual(json.loads(self.http(self.route + "?year=2028")[2]), [])
        with fixtures.manager.order_store().connect() as db:
            history = [json.loads(row[0]) for row in db.execute(
                "SELECT data FROM metadata_history WHERE entity='yearly_plan' AND identity=? ORDER BY seq", (task["id"],))]
        self.assertEqual([row["revision"] for row in history], [1, 2])
        self.assertEqual([row["goal_id"] for row in history], [goal["id"], None])
