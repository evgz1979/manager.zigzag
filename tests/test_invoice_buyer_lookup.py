import json
import stat
import unittest
from unittest.mock import patch

import invoice_buyer_lookup as lookup
import test_server as fixtures

manager = fixtures.manager
TOKEN = 'dadata-test-key-example-only'
HEADERS = {'X-Manager-Invoice-Preferences': '1', 'Content-Type': 'application/json'}


class BuyerLookupTests(unittest.TestCase):
    setUp = fixtures.ManagerTests.setUp
    tearDown = fixtures.ManagerTests.tearDown
    folder = fixtures.ManagerTests.folder
    file = fixtures.ManagerTests.file
    http = fixtures.ManagerTests.http

    def party(self, inn, kpp=None, branch='MAIN', active=True, kind='LEGAL'):
        return {'data': {'inn': inn, 'kpp': kpp, 'type': kind, 'branch_type': branch,
                         'name': {'full_with_opf': 'Тестовый покупатель'},
                         'address': {'unrestricted_value': 'г. Москва, ул. Тестовая, д. 1'} if kind == 'LEGAL' else None,
                         'state': {'status': 'ACTIVE' if active else 'LIQUIDATED'},
                         'management': {'name': 'Лишние данные'}}}

    def test_configuration_checks_key_uses_private_file_and_returns_status_only(self):
        endpoint = '/api/invoice-buyer-lookup-settings'
        self.assertEqual(json.loads(self.http(endpoint)[2]), {'configured': False})
        payload = json.dumps({'action': 'save', 'token': TOKEN})
        self.assertEqual(self.http(endpoint, 'POST', payload, {'Content-Type': 'application/json'})[0], 403)
        self.assertEqual(self.http(endpoint, 'POST', payload, {**HEADERS, 'Origin': 'https://elsewhere.invalid'})[0], 403)
        with patch.object(lookup, 'request_party', return_value=[]) as check:
            status, _, body = self.http(endpoint, 'POST', payload, HEADERS)
            self.assertEqual(status, 200)
            self.assertEqual(json.loads(body), {'configured': True})
            check.assert_called_once_with(TOKEN, {'query': '7707083893', 'count': 1, 'branch_type': 'MAIN'})
        path = lookup.token_path(manager.DATA_DIR)
        self.assertEqual(stat.S_IMODE(path.stat().st_mode), 0o600)
        self.assertNotIn(TOKEN.encode(), self.http(endpoint)[2])
        replacement = json.dumps({'action': 'save', 'token': TOKEN + '-replacement'})
        with patch.object(lookup, 'request_party', side_effect=lookup.BuyerLookupError('Ключ не принят', 422)):
            self.assertEqual(self.http(endpoint, 'POST', replacement, HEADERS)[0], 422)
        self.assertEqual(path.read_text().strip(), TOKEN)
        self.assertEqual(json.loads(self.http(endpoint, 'POST', '{"action":"remove"}', HEADERS)[2]), {'configured': False})
        self.assertFalse(path.exists())

    def test_lookup_requires_exact_inn_and_branch_without_writing_directory(self):
        inn = '7707083893'
        endpoint = '/api/invoice-buyer-lookup'
        self.assertEqual(self.http(endpoint, 'POST', '{"inn":"100"}', HEADERS)[0], 400)
        self.assertEqual(self.http(endpoint, 'POST', json.dumps({'inn': inn}), HEADERS)[0], 422)
        manager.DATA_DIR.mkdir(exist_ok=True)
        lookup.token_path(manager.DATA_DIR).write_text(TOKEN)
        main = self.party(inn, '773601001')
        branch = self.party(inn, '543601001', 'BRANCH')
        unrelated = self.party('7719402047', '773601001')
        with patch.object(lookup, 'request_party', return_value=[unrelated, branch, main]) as provider:
            status, _, body = self.http(endpoint, 'POST', json.dumps({'inn': inn}), HEADERS)
            self.assertEqual(status, 200)
            provider.assert_called_once_with(TOKEN, {'query': inn, 'type': 'LEGAL', 'count': 10, 'branch_type': 'MAIN'})
            self.assertEqual(json.loads(body), {
                'buyer': {'name': 'Тестовый покупатель', 'inn': inn, 'kpp': '773601001',
                          'address': 'г. Москва, ул. Тестовая, д. 1'},
                'active': True, 'branch': False, 'kind': 'LEGAL'})
            status, _, body = self.http(endpoint, 'POST', json.dumps({'inn': inn, 'kpp': '543601001'}), HEADERS)
            self.assertEqual(status, 200)
            self.assertTrue(json.loads(body)['branch'])
        self.assertEqual(json.loads(self.http('/api/invoice-buyers')[2])['buyers'], [])

    def test_individual_missing_fields_and_ambiguous_matches(self):
        manager.DATA_DIR.mkdir(exist_ok=True)
        lookup.token_path(manager.DATA_DIR).write_text(TOKEN)
        inn = '784806113663'
        record = self.party(inn, kind='INDIVIDUAL')
        with patch.object(lookup, 'request_party', return_value=[record]) as provider:
            result = lookup.lookup(manager.DATA_DIR, {'inn': inn})
            provider.assert_called_once_with(TOKEN, {'query': inn, 'type': 'INDIVIDUAL', 'count': 10})
            self.assertEqual((result['buyer']['kpp'], result['buyer']['address']), ('', ''))
        second = self.party(inn, kind='INDIVIDUAL')
        second['data']['name']['full_with_opf'] = 'Второй предприниматель'
        with patch.object(lookup, 'request_party', return_value=[record, second]):
            with self.assertRaisesRegex(lookup.BuyerLookupError, 'несколько записей'):
                lookup.lookup(manager.DATA_DIR, {'inn': inn})
