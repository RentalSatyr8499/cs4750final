import unittest
from unittest.mock import patch

from fastapi import HTTPException
from mysql.connector import IntegrityError

from backend.research import save_posting


class FacultySavedPostingsTest(unittest.TestCase):
    def setUp(self):
        self.identity = {"user_id": 42, "role": "faculty"}
        posting = patch("backend.research.fetch_one", return_value={"post_id": 8})
        connection = patch("backend.database.connect_db")
        posting.start()
        self.connection = connection.start().return_value
        self.cursor = self.connection.cursor.return_value
        self.addCleanup(posting.stop)
        self.addCleanup(connection.stop)

    def test_saves_for_the_signed_in_faculty_account(self):
        self.assertEqual(save_posting(8, self.identity), {"post_id": 8, "saved": True})
        sql, params = self.cursor.execute.call_args.args
        self.assertIn("INSERT INTO `Saved_Posting`", sql)
        self.assertEqual(params, (42, 8))
        self.connection.commit.assert_called_once()

    def test_repeated_save_is_successful(self):
        self.cursor.execute.side_effect = IntegrityError(errno=1062)
        self.assertEqual(save_posting(8, self.identity), {"post_id": 8, "saved": True})
        self.connection.rollback.assert_called_once()

    def test_foreign_key_failure_is_not_reported_as_saved(self):
        self.cursor.execute.side_effect = IntegrityError(errno=1452)
        with self.assertRaises(HTTPException) as failure:
            save_posting(8, self.identity)
        self.assertEqual(failure.exception.status_code, 500)
        self.connection.rollback.assert_called_once()
