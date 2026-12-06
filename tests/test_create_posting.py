import unittest
from unittest.mock import patch

from fastapi import HTTPException

from backend.research import create_posting


class CreatePostingTest(unittest.TestCase):
    def setUp(self):
        self.data = {
            "title": "Vision research", "description": "Study computer vision",
            "term": "Fall 2099", "compensation_type": "paid", "weekly_hours": 10,
            "deadline": "2099-10-01", "email": "faculty@example.org",
            "password": "test-password", "user_id": 999,
        }

    @patch("backend.research.execute", return_value=12)
    @patch("backend.research.authenticate_user", return_value={"user_id": 7, "role": "faculty"})
    def test_creates_post_for_verified_faculty(self, authenticate, execute):
        self.assertEqual(create_posting(self.data), {"id": 12})
        authenticate.assert_called_once_with("faculty@example.org", "test-password")
        self.assertEqual(execute.call_args.args[1][0], 7)

    @patch("backend.research.execute")
    @patch("backend.research.authenticate_user", return_value={"user_id": 7, "role": "student"})
    def test_rejects_student_before_insert(self, authenticate, execute):
        with self.assertRaises(HTTPException) as error:
            create_posting(self.data)
        self.assertEqual(error.exception.status_code, 403)
        execute.assert_not_called()

    @patch("backend.research.execute")
    @patch("backend.research.authenticate_user", return_value={"user_id": 7, "role": "faculty"})
    def test_rejects_past_deadline(self, authenticate, execute):
        with self.assertRaises(HTTPException) as error:
            create_posting(dict(self.data, deadline="2000-01-01"))
        self.assertEqual(error.exception.detail, "Deadline cannot be in the past")
        execute.assert_not_called()

    @patch("backend.users.connect_db")
    @patch("backend.users.hash_password", return_value="test-hash")
    def test_self_signup_cannot_choose_faculty_role(self, hash_password, connect):
        from backend.users import create_user

        cursor = connect.return_value.cursor.return_value
        cursor.lastrowid = 7
        user = create_user({"email": "student@example.org", "password": "test", "role": "faculty"})
        self.assertEqual(user["role"], "student")
        self.assertEqual(cursor.execute.call_args_list[0].args[1][1], "student")
