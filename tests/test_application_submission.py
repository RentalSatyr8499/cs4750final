import os
import unittest
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.applications import submission_router
from backend.session import session_signer
from backend.users import login_router

RESUME = "JVBERi0xLjc="


class ApplicationSubmissionTests(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.dict(os.environ, {"SESSION_SIGNING_KEY": "local-test-key-only"}))
        app = FastAPI()
        app.include_router(login_router, prefix="/api")
        app.include_router(submission_router, prefix="/api")
        self.client = TestClient(app)
        self.insert = self.enterContext(patch("backend.applications.execute"))
        self.fetch = self.enterContext(patch("backend.applications.fetch_one"))

    def submit(self, resume=RESUME, token=None, **data):
        headers = {"Authorization": f"Bearer {token}"} if token else {}
        return self.client.post("/api/postings/9/applications", json={"resume": resume, **data}, headers=headers)

    def test_login_token_controls_the_student_and_status_used_for_insert(self):
        with patch("backend.users.fetch_one", return_value={
            "user_id": 42, "user_email": "student@example.test", "role": "student", "password": "test-hash"
        }), patch("backend.users.verify_password", return_value=True):
            login = self.client.post("/api/login", json={"email": "student@example.test", "password": "test"})
        self.assertEqual(login.status_code, 200)
        self.assertNotIn("password", login.json()["user"])
        self.fetch.side_effect = [{"user_id": 42}, {"post_id": 9}, {"user_id": 42, "status": "submitted"}]
        response = self.submit(token=login.json()["token"], user_id=12, status="accepted")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(self.insert.call_args.args[1], (42, 9, b"%PDF-1.7", "submitted"))

    def test_missing_and_invalid_sessions_never_insert(self):
        for token in (None, "invalid-token"):
            with self.subTest(token=token):
                self.assertEqual(self.submit(token=token).status_code, 401)
        self.insert.assert_not_called()

    def test_non_student_and_non_pdf_requests_never_insert(self):
        faculty = session_signer().dumps({"user_id": 42, "role": "faculty"})
        student = session_signer().dumps({"user_id": 42, "role": "student"})
        self.assertEqual(self.submit(token=faculty).status_code, 403)
        self.assertEqual(self.submit(resume="dGV4dA==", token=student).status_code, 422)
        self.insert.assert_not_called()
