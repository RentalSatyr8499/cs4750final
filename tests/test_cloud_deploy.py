"""Exercise deployment command construction without contacting Google Cloud."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


class CloudDeploymentTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.folder = Path(self.temp.name)
        self.capture = self.folder / 'command.json'
        fake = self.folder / 'gcloud'
        fake.write_text('#!/usr/bin/env python3\nimport json, os, sys\nfrom pathlib import Path\nPath(os.environ["CAPTURE_GCLOUD"]).write_text(json.dumps(sys.argv[1:]))\n')
        fake.chmod(0o755)
        self.env = {
            **os.environ,
            'PATH': str(self.folder) + os.pathsep + os.environ['PATH'],
            'CAPTURE_GCLOUD': str(self.capture), 'PROJECT_ID': 'test-project',
            'CLOUD_SQL_INSTANCE': 'test-project:us-east4:test-db', 'DB_NAME': 'test-database',
            'DB_USER_SECRET': 'db-user', 'DB_PASSWORD_SECRET': 'db-password',
            'RUNTIME_SERVICE_ACCOUNT': 'api@test-project.iam.gserviceaccount.com'
        }

    def test_deploy_attaches_cloud_sql_and_uses_secret_references(self):
        result = subprocess.run(['bash', str(ROOT / 'deploy/cloud-run.sh')], env=self.env, capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        args = json.loads(self.capture.read_text())
        self.assertEqual(args[:2], ['run', 'deploy'])
        self.assertIn('--no-allow-unauthenticated', args)
        self.assertNotIn('--allow-unauthenticated', args)
        self.assertIn('--add-cloudsql-instances=test-project:us-east4:test-db', args)
        self.assertIn('--update-env-vars=CLOUD_SQL_CONNECTION_NAME=test-project:us-east4:test-db,DB_NAME=test-database', args)
        self.assertIn('--update-secrets=DB_USER=db-user:latest,DB_PASSWORD=db-password:latest', args)
        config = json.loads((ROOT / 'firebase.json').read_text())
        target = config['hosting']['rewrites'][0]['run']
        self.assertEqual(args[2], target['serviceId'])
        self.assertIn('--region=' + target['region'], args)

    def test_missing_configuration_never_calls_gcloud(self):
        self.env.pop('DB_PASSWORD_SECRET')
        result = subprocess.run(['bash', str(ROOT / 'deploy/cloud-run.sh')], env=self.env, capture_output=True, text=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('DB_PASSWORD_SECRET', result.stderr)
        self.assertFalse(self.capture.exists())

    def test_hosting_forwards_api_before_spa_fallback(self):
        config = json.loads((ROOT / 'firebase.json').read_text())['hosting']
        self.assertEqual(config['public'], 'frontend/dist')
        rules = config['rewrites']
        self.assertEqual(rules[0]['source'], '/api/**')
        self.assertIn('run', rules[0])
        self.assertEqual(rules[-1], {'source': '**', 'destination': '/index.html'})
        self.assertTrue((ROOT / 'frontend').is_dir())


if __name__ == '__main__':
    unittest.main()
