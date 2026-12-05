import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


class BrowseDeploymentTests(unittest.TestCase):
    def run_deploy(self, user='research_browse', configured=True):
        with tempfile.TemporaryDirectory() as directory:
            work = Path(directory)
            fake = work / 'gcloud'
            fake.write_text('''#!/usr/bin/env python3
import json,os,sys
with open(os.environ['CALL_LOG'],'a') as f: f.write(json.dumps(sys.argv[1:])+'\\n')
if sys.argv[1:4] == ['secrets','versions','access']: print(os.environ['TEST_DB_USER'])
if sys.argv[1:4] == ['run','services','describe']: print('https://example.test')
''')
            fake.chmod(0o755)
            curl = work / 'curl'
            curl.write_text('#!/bin/sh\nprintf "[]"\n')
            curl.chmod(0o755)
            log = work / 'calls'
            env = {**os.environ, 'PATH': str(work) + os.pathsep + os.environ['PATH'],
                   'CALL_LOG': str(log), 'TEST_DB_USER': user}
            for key in ('RUNTIME_SERVICE_ACCOUNT', 'DB_USER_SECRET', 'DB_PASSWORD_SECRET'):
                env.pop(key, None)
            if configured:
                env.update(RUNTIME_SERVICE_ACCOUNT='browse@project.iam.gserviceaccount.com',
                           DB_USER_SECRET='browse-db-user', DB_PASSWORD_SECRET='browse-db-password')
            result = subprocess.run(['bash', 'deploy/browse-cloud-run.sh'], cwd=ROOT,
                                    env=env, text=True, capture_output=True)
            calls = [json.loads(line) for line in log.read_text().splitlines()] if log.exists() else []
            return result, calls

    def test_missing_configuration_stops_before_cloud_calls(self):
        result, calls = self.run_deploy(configured=False)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(calls, [])
        self.assertIn('RUNTIME_SERVICE_ACCOUNT', result.stderr)

    def test_root_secret_stops_before_deployment(self):
        result, calls = self.run_deploy(user='root')
        self.assertNotEqual(result.returncode, 0)
        self.assertFalse(any(call[:2] == ['run', 'deploy'] for call in calls))
        self.assertIn('service', result.stderr.lower())

    def test_deployment_uses_secret_references_and_explicit_runtime(self):
        result, calls = self.run_deploy()
        self.assertEqual(result.returncode, 0, result.stderr)
        deploy = next(call for call in calls if call[:2] == ['run', 'deploy'])
        self.assertIn('--service-account=browse@project.iam.gserviceaccount.com', deploy)
        self.assertIn('--remove-env-vars=DB_USER,DB_PASSWORD', deploy)
        self.assertIn('--update-secrets=DB_USER=browse-db-user:latest,DB_PASSWORD=browse-db-password:latest', deploy)
        self.assertFalse(any('env-vars-file' in arg for arg in deploy))
        self.assertIn('--allow-unauthenticated', deploy)
        self.assertIn('research-board-browse', deploy)


if __name__ == '__main__':
    unittest.main()
