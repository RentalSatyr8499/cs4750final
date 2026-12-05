"""Offline checks: no connection to the team's database or cloud project."""
import unittest
from unittest.mock import patch, sentinel

from fastapi import HTTPException
from fastapi.testclient import TestClient
from backend import database
from backend.browse import app


class DatabaseIdentityTests(unittest.TestCase):
    def test_root_is_rejected_before_connecting(self):
        for user in ('root', 'ROOT', ' root '):
            with self.subTest(user=user), patch.multiple(database, DB_USER=user, DB_PASSWORD='test'), \
                    patch('backend.database.mysql.connector.connect') as connect:
                with self.assertRaises(HTTPException) as caught:
                    database.connect_db()
                self.assertEqual(caught.exception.status_code, 503)
                self.assertIn('service', caught.exception.detail.lower())
                connect.assert_not_called()

    def test_service_user_uses_configured_socket(self):
        with patch.multiple(database, DB_USER='research_browse', DB_PASSWORD='test',
                            DB_SOCKET='/cloudsql/project:region:instance'), \
                patch('backend.database.mysql.connector.connect', return_value=sentinel.connection) as connect:
            self.assertIs(database.connect_db(), sentinel.connection)
            self.assertEqual(connect.call_args.kwargs['user'], 'research_browse')
            self.assertEqual(connect.call_args.kwargs['unix_socket'], '/cloudsql/project:region:instance')
            self.assertNotIn('host', connect.call_args.kwargs)

    def test_missing_credentials_never_connect(self):
        with patch.multiple(database, DB_USER=None, DB_PASSWORD=None), \
                patch('backend.database.mysql.connector.connect') as connect:
            with self.assertRaises(HTTPException):
                database.connect_db()
            connect.assert_not_called()


class BrowseSurfaceTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_only_research_and_health_routes_are_exposed(self):
        paths = app.openapi()['paths']
        self.assertEqual(set(paths), {'/health', '/labs', '/labs/{lab_id}',
                                     '/postings', '/postings/{posting_id}'})
        self.assertTrue(all(set(methods) == {'get'} for methods in paths.values()))

    def test_postings_are_json_and_use_the_research_handler(self):
        with patch('backend.research.get_postings', return_value=[{'id': 1, 'title': 'Example'}]):
            response = self.client.get('/postings')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()[0]['title'], 'Example')

    def test_database_failure_does_not_become_html(self):
        with patch('backend.research.get_postings', side_effect=HTTPException(503, 'Database unavailable')):
            response = self.client.get('/postings')
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json(), {'detail': 'Database unavailable'})

    def test_write_and_account_routes_are_unavailable(self):
        for method, path in [('post', '/postings/1/applications'), ('post', '/users'),
                             ('put', '/students/1'), ('get', '/users/1')]:
            with self.subTest(method=method, path=path):
                self.assertIn(getattr(self.client, method)(path).status_code, (404, 405))


if __name__ == '__main__':
    unittest.main()
