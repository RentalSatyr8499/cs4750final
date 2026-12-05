"""Verify the unified frontend/API server without touching Cloud SQL."""
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from fastapi import HTTPException
from fastapi.testclient import TestClient
from backend import main


class UnifiedServerTests(unittest.TestCase):
    def setUp(self):
        self.directory = TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.root = Path(self.directory.name)
        self.dist = self.root / 'dist'
        (self.dist / 'assets').mkdir(parents=True)
        (self.dist / 'index.html').write_text('<!doctype html><h1>Research</h1>')
        (self.dist / 'assets/app.js').write_text('export {};')
        (self.root / 'private.txt').write_text('Never expose this file')
        self.setting = patch.object(main, 'FRONTEND_DIST', self.dist, create=True)
        self.setting.start()
        self.addCleanup(self.setting.stop)
        self.client = TestClient(main.app)

    def test_root_serves_the_frontend_build(self):
        response = self.client.get('/')
        self.assertEqual(response.status_code, 200)
        self.assertIn('text/html', response.headers['content-type'])
        self.assertIn('<h1>Research</h1>', response.text)

    def test_generated_javascript_is_served_from_the_same_origin(self):
        response = self.client.get('/assets/app.js')
        self.assertEqual(response.status_code, 200)
        self.assertIn('javascript', response.headers['content-type'])
        self.assertEqual(response.text, 'export {};')

    def test_unknown_api_paths_remain_json_errors(self):
        response = self.client.get('/api/nonexistent')
        self.assertEqual(response.status_code, 404)
        self.assertIn('application/json', response.headers['content-type'])

    def test_postings_reach_the_api_instead_of_the_html_server(self):
        with patch('backend.research.get_postings', return_value=[{'title': 'Example'}]):
            response = self.client.get('/api/postings')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), [{'title': 'Example'}])

    def test_backend_errors_do_not_fall_back_to_html(self):
        with patch('backend.research.get_postings', side_effect=HTTPException(503, 'Database unavailable')):
            response = self.client.get('/api/postings')
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json()['detail'], 'Database unavailable')

    def test_api_named_static_files_cannot_shadow_api_paths(self):
        (self.dist / 'api').mkdir()
        (self.dist / 'api/nonexistent').write_text('Do not serve this')
        response = self.client.get('/api/nonexistent')
        self.assertEqual(response.status_code, 404)
        self.assertNotIn('Do not serve this', response.text)

    def test_path_traversal_cannot_read_outside_the_build(self):
        response = self.client.get('/..%2Fprivate.txt')
        self.assertEqual(response.status_code, 404)
        self.assertNotIn('Never expose', response.text)

    def test_missing_build_reports_a_setup_error(self):
        (self.dist / 'index.html').unlink()
        response = self.client.get('/')
        self.assertEqual(response.status_code, 503)
        self.assertIn('Frontend build not found', response.json()['detail'])


if __name__ == '__main__':
    unittest.main()
