import base64
import os
import unittest
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.applications import faculty_router
from backend.session import session_signer


class FacultyApplicationsTests(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.dict(os.environ, {"SESSION_SIGNING_KEY": "local-test-key-only"}))
        app = FastAPI()
        app.include_router(faculty_router, prefix="/api")
        self.client = TestClient(app)
        self.fetch_all = self.enterContext(patch("backend.applications.fetch_all"))
        self.fetch_one = self.enterContext(patch("backend.applications.fetch_one"))

    def token(self, role="faculty", user_id=7):
        return session_signer().dumps({"user_id": user_id, "role": role})

    def get(self, path, role="faculty", user_id=7):
        return self.client.get(
            "/api" + path,
            headers={"Authorization": "Bearer " + self.token(role, user_id)}
        )

    def test_only_faculty_can_list_their_postings(self):
        self.fetch_all.return_value = [{"post_id": 9, "title": "Vision research"}]
        response = self.get("/my-postings")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()[0]["post_id"], 9)
        self.assertEqual(self.fetch_all.call_args.args[1], (7,))

        self.assertEqual(self.get("/my-postings", role="student").status_code, 403)

    def test_applicants_are_visible_only_for_owned_postings(self):
        self.fetch_one.return_value = None
        response = self.get("/my-postings/9/applications")
        self.assertEqual(response.status_code, 404)
        self.fetch_all.assert_not_called()

        self.fetch_one.return_value = {"post_id": 9}
        self.fetch_all.return_value = [{"user_id": 42, "user_name": "Taylor Student"}]
        response = self.get("/my-postings/9/applications")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()[0]["user_id"], 42)

    def test_resume_is_returned_as_base64_only_to_posting_owner(self):
        self.fetch_one.side_effect = [{"post_id": 9}, {"resume": b"%PDF-1.7"}]
        response = self.get("/my-postings/9/applications/42/resume")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["resume"], base64.b64encode(b"%PDF-1.7").decode("ascii"))

    def test_missing_and_non_faculty_sessions_are_rejected(self):
        self.assertEqual(self.client.get("/api/my-postings").status_code, 401)
        response = self.get("/my-postings", role="student")
        self.assertEqual(response.status_code, 403)


    def test_applicant_profile_requires_owned_posting_and_application(self):
        self.fetch_one.side_effect = [None]
        response = self.get("/my-postings/9/applications/42/profile")
        self.assertEqual(response.status_code, 404)
        self.fetch_all.assert_not_called()

        self.fetch_one.side_effect = [
            {"post_id": 9},
            {"user_id": 42, "user_name": "Taylor Student", "email": "student@example.org",
             "major": "Computer Science", "weekly_availability": 10},
        ]
        self.fetch_all.return_value = [{"skill_name": "Python"}]
        response = self.get("/my-postings/9/applications/42/profile")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["email"], "student@example.org")
        self.assertEqual(response.json()["skills"], ["Python"])
        self.assertEqual(response.json()["availability"], 10)
        self.assertNotIn("resume_url", response.json())
