"""Isolated deployment tests. Never connect to the team database."""
import unittest
from unittest.mock import patch, sentinel

from fastapi.testclient import TestClient
from backend import database
from backend.main import app


class ApiRoutingTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_health_is_available_through_hosting_prefix(self):
        self.assertEqual(self.client.get('/api/health').json(), {'status': 'ok'})

    def test_hosting_and_local_paths_reach_the_same_postings_handler(self):
        with patch('backend.research.get_postings', return_value=[{'id': 1, 'title': 'Example'}]) as query:
            for path in ['/postings', '/api/postings']:
                response = self.client.get(path)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json()[0]['title'], 'Example')
            self.assertEqual(query.call_count, 2)

    def test_existing_domain_routes_have_api_aliases(self):
        routes = set(app.openapi()['paths'])
        for path in ['/users/{user_id}', '/students/{user_id}', '/labs', '/labs/{lab_id}',
                     '/postings/{posting_id}', '/postings/{posting_id}/applications',
                     '/users/{user_id}/applications']:
            self.assertIn(path, routes)
            self.assertIn('/api' + path, routes)


class DatabaseConnectionTests(unittest.TestCase):
    def connect_with_instance(self, instance):
        with patch.multiple(database, DB_USER='test-user', DB_PASSWORD='test-password', DB_NAME='test-db'), \
             patch.object(database, 'CLOUD_SQL_CONNECTION_NAME', instance, create=True), \
             patch('backend.database.mysql.connector.connect', return_value=sentinel.connection) as connect:
            self.assertIs(database.connect_db(), sentinel.connection)
            return connect.call_args.kwargs

    def test_cloud_run_uses_the_attached_cloud_sql_socket(self):
        options = self.connect_with_instance('project:region:instance')
        self.assertEqual(options['unix_socket'], '/cloudsql/project:region:instance')
        self.assertNotIn('host', options)
        self.assertNotIn('port', options)
        self.assertEqual(options['database'], 'test-db')
        self.assertEqual(options['connection_timeout'], 5)

    def test_local_development_keeps_using_the_tcp_proxy(self):
        options = self.connect_with_instance('')
        self.assertEqual(options['host'], database.DB_HOST)
        self.assertEqual(options['port'], database.DB_PORT)
        self.assertNotIn('unix_socket', options)

    def test_missing_credentials_never_attempt_a_database_connection(self):
        with patch.multiple(database, DB_USER=None, DB_PASSWORD=None), \
             patch('backend.database.mysql.connector.connect') as connect:
            with self.assertRaises(Exception) as caught:
                database.connect_db()
            self.assertEqual(caught.exception.status_code, 503)
            connect.assert_not_called()


if __name__ == '__main__':
    unittest.main()
