import unittest
from unittest.mock import patch

from fastapi import HTTPException
from mysql.connector import Error

from backend.applications import apply_to_posting


class ApplicationErrorTests(unittest.TestCase):
    def assert_insert_error(self, error, status, detail):
        with patch("backend.database.connect_db") as connect, patch(
            "backend.applications.fetch_one", side_effect=[{"user_id": 1}, {"post_id": 2}]
        ) as fetch:
            connection = connect.return_value
            connection.cursor.return_value.execute.side_effect = error

            with self.assertRaises(HTTPException) as caught:
                apply_to_posting(2, {"user_id": 1})

            self.assertEqual((caught.exception.status_code, caught.exception.detail), (status, detail))
            connection.rollback.assert_called_once()
            connection.commit.assert_not_called()
            self.assertEqual(fetch.call_count, 2)

    def test_application_trigger_rejections_return_conflict(self):
        for detail in ("Posting is closed", "Already applied to this posting"):
            with self.subTest(detail=detail):
                self.assert_insert_error(Error(msg=detail, errno=1644, sqlstate="45000"), 409, detail)

    def test_unrecognized_database_message_stays_private(self):
        self.assert_insert_error(
            Error(msg="Internal database detail", errno=1644, sqlstate="45000"),
            500,
            "Database operation failed.",
        )

    def test_duplicate_key_error_keeps_existing_response(self):
        self.assert_insert_error(
            Error(msg="Internal index detail", errno=1062, sqlstate="23000"),
            409,
            "Resource already exists.",
        )
