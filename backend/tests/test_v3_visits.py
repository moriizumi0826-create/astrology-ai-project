import unittest
from types import SimpleNamespace
from unittest.mock import Mock

from backend.tests.test_v3_access import local_test_client
from backend.v3.app import create_app

VISITOR = 'f37a8ec9-c8a7-4bc9-95e8-c0d680c33eb9'


class VisitTests(unittest.TestCase):
    def setUp(self):
        self.app = create_app(auth_mode='local_test')
        self.app.state.v3_allowed_origins = {'https://thecelestialatelier.com'}
        self.app.state.v3_environment = 'production'
        self.store = Mock(configured=True)
        self.app.state.billing = SimpleNamespace(store=self.store)
        self.client = local_test_client(self.app)
        self.headers = {'Origin': 'https://thecelestialatelier.com'}

    def test_anonymous_visit_passes_only_uuid_to_server_dated_rpc(self):
        for _ in range(2):
            result = self.client.post('/api/v3/visits', json={'visitor_id': VISITOR}, headers=self.headers)
            self.assertEqual(result.status_code, 200)
        self.store.request.assert_called_with('POST', 'rpc/v3_record_visit', json={'p_visitor_id': VISITOR})
        self.assertEqual(self.client.get('/api/v3/visits').status_code, 405)

    def test_bad_origin_and_extra_personal_fields_are_rejected(self):
        self.assertEqual(self.client.post('/api/v3/visits', json={'visitor_id': VISITOR}).status_code, 403)
        for body in [{'visitor_id': 'bad'}, {'visitor_id': VISITOR, 'email': 'test@example.com'}]:
            self.assertEqual(self.client.post('/api/v3/visits', json=body, headers=self.headers).status_code, 422)
        self.store.request.assert_not_called()

    def test_nonproduction_does_not_write_and_request_flood_is_limited(self):
        self.app.state.v3_environment = 'preview'
        result = self.client.post('/api/v3/visits', json={'visitor_id': VISITOR}, headers=self.headers)
        self.assertFalse(result.json()['recorded']); self.store.request.assert_not_called()
        self.app.state.v3_environment = 'production'
        for _ in range(29):
            self.client.post('/api/v3/visits', json={'visitor_id': VISITOR}, headers=self.headers)
        self.assertEqual(self.client.post('/api/v3/visits', json={'visitor_id': VISITOR}, headers=self.headers).status_code, 429)

    def test_flow_allowlist_and_origin(self):
        body = dict(visitor_id=VISITOR, session_id="00000000-0000-4000-8000-000000000001",
                    source="note", article="note_05", reached=True)
        url = "/api/v3/flows"
        self.assertEqual(self.client.post(url, json=body).status_code, 403)
        for change in [dict(url="invalid"), dict(source="bad"), dict(article="note_06"),
                       dict(article="x_05"), dict(reached="1"), dict(session_id="bad")]:
            self.assertEqual(self.client.post(url, json={**body, **change}, headers=self.headers).status_code, 422)
        self.app.state.v3_environment = "preview"
        self.assertFalse(self.client.post(url, json=body, headers=self.headers).json()["recorded"])
        self.store.request.assert_not_called()
        self.app.state.v3_environment = "production"
        for source, article in [("note", "note_05"), ("sns", "x_05"), ("unknown", None)]:
            event = dict(body, source=source, article=article)
            self.assertTrue(self.client.post(url, json=event, headers=self.headers).json()["recorded"])
            self.store.request.assert_called_with("POST", "rpc/v3_record_flow",
                                                  json={"p_" + k: v for k, v in event.items()})
