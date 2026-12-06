import unittest
from unittest.mock import patch

from fastapi import HTTPException
from mysql.connector import Error

from backend.users import read_own_student_profile, update_own_student_profile, update_student_profile


class StudentProfileTest(unittest.TestCase):
    @patch("backend.users.get_student_profile")
    @patch("backend.users.authenticate_user", return_value={"id": 7, "role": "student"})
    def test_reads_only_the_authenticated_student(self, authenticate, read):
        read_own_student_profile({"email": "student@example.org", "password": "test", "user_id": 99})
        read.assert_called_once_with(7)

    @patch("backend.users.get_student_profile")
    @patch("backend.users.authenticate_user", return_value={"id": 7, "role": "faculty"})
    def test_rejects_faculty(self, authenticate, read):
        with self.assertRaises(HTTPException) as error:
            read_own_student_profile({})
        self.assertEqual(error.exception.status_code, 403)
        read.assert_not_called()

    @patch("backend.users.update_student_profile")
    @patch("backend.users.authenticate_user", return_value={"id": 7, "role": "student"})
    def test_updates_only_owned_editable_fields(self, authenticate, update):
        update_own_student_profile({"profile": {"major": "Math", "resume_url": "other", "user_id": 99}})
        update.assert_called_once_with(7, {"major": "Math"})

    @patch("backend.users.connect_db")
    @patch("backend.users.fetch_one", return_value={"user_id": 7, "role": "student"})
    def test_skill_write_failure_rolls_back_profile_edit(self, fetch, connect):
        connection = connect.return_value
        connection.cursor.return_value.executemany.side_effect = Error("Skill insert failed")
        with self.assertRaises(HTTPException):
            update_student_profile(7, {"major": "Math", "skills": ["Python"]})
        connection.rollback.assert_called_once()
        connection.commit.assert_not_called()
        connection.close.assert_called_once()
