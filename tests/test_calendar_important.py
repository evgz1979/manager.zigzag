import json
import unittest
import uuid

from calendar_events import CalendarEvents
import test_calendar_relevance as fixtures


class CalendarImportantTests(unittest.TestCase):
    setUp = fixtures.CalendarRelevanceTests.setUp
    tearDown = fixtures.CalendarRelevanceTests.tearDown
    folder = fixtures.CalendarRelevanceTests.folder
    file = fixtures.CalendarRelevanceTests.file
    http = fixtures.CalendarRelevanceTests.http
    payload = fixtures.CalendarRelevanceTests.payload
    path = fixtures.CalendarRelevanceTests.path

    def test_order_important_moves_and_undo_restores_it(self):
        daily = self.store.save_calendar_event(self.payload(self.order, text='Монтаж'))
        weekly = self.store.save_calendar_event(self.payload(daily, period='week', text='Работы'))
        marked = self.post_flag('/api/order-calendar-important', self.payload(weekly), True)
        marked = self.post_flag('/api/order-calendar-important', self.payload(marked, period='week'), True)
        self.assertEqual(marked['updated'], daily['updated'])
        self.assertEqual(self.http('/api/order-calendar-important', 'POST',
                                   json.dumps(self.payload(weekly, is_important=False)))[0], 409)

        moved = self.store.move_calendar_event(self.payload(marked, days=1))
        self.assertEqual(moved['calendar_important'], {'day': ['2026-10-27'], 'week': ['2026-10-26']})
        deleted = self.store.remove_calendar_event(self.payload(moved, date='2026-10-27'))
        self.assertEqual(deleted['calendar_important']['day'], [])
        restored = self.store.restore_calendar_event(self.payload(
            deleted, date='2026-10-27', text='Монтаж', is_inactive=False, is_important=True))
        self.assertEqual(restored['calendar_important'], moved['calendar_important'])
        off = self.post_flag('/api/order-calendar-important', self.payload(restored, date='2026-10-27'), False)
        self.assertEqual(off['calendar_important'], {'day': [], 'week': ['2026-10-26']})
        with self.store.connect() as db:
            self.assertEqual(db.execute("SELECT value FROM metadata_settings WHERE key='calendar_event_important'").fetchone()[0], '1')

    def test_free_important_survives_edit_move_and_soft_delete(self):
        events = CalendarEvents(self.store)
        saved = events.save({'id': str(uuid.uuid4()), 'revision': 0, 'period': 'day',
                             'date': '2026-10-26', 'text': 'Замер', 'comment': 'Позвонить заранее'})
        self.assertEqual(saved['is_important'], 0)
        marked = self.post_flag('/api/calendar-important', saved, True)
        edited = events.save({**marked, 'text': 'Замер на объекте'})
        moved = events.move({**edited, 'days': 0, 'target_period': 'week'})
        restored = events.set_deleted(events.set_deleted(moved, True), False)
        self.assertEqual((restored['is_important'], restored['comment']), (1, saved['comment']))
        off = self.post_flag('/api/calendar-important', restored, False)
        self.assertEqual(off['is_important'], 0)
        self.assertEqual(self.http('/api/calendar-important', 'POST',
                                   json.dumps({**off, 'is_important': 1}))[0], 400)

    def test_plan_important_keeps_amount_and_returns_in_calendar(self):
        store = fixtures.manager.invoice_store()
        plan = store.plan({'id': str(uuid.uuid4()), 'path': '', 'date': '2026-10-26',
                           'operation': 'incoming', 'amount': '1200', 'text': 'Аванс'})
        marked = self.post_flag('/api/invoice-plan-calendar-important', plan, True)
        self.assertEqual(marked['data'], {**plan['data'], '_calendar_important': True})
        moved = store.move_calendar_plan({**marked, 'date': '2026-10-26', 'period': 'day', 'days': 1})
        listing, = store.calendar_plans([])
        self.assertEqual((listing['is_important'], listing['date'], listing['amount']), (True, '2026-10-27', 120000))
        off = self.post_flag('/api/invoice-plan-calendar-important', moved, False)
        self.assertFalse(off['data']['_calendar_important'])

    def post_flag(self, route, record, important):
        status, _, body = self.http(route, 'POST', json.dumps({**record, 'is_important': important}))
        self.assertEqual(status, 200, body)
        return json.loads(body)
