import sqlite3
import unittest
from unittest.mock import patch

from fastapi import HTTPException

from backend.research import faculty_profile


class FacultyProfileTest(unittest.TestCase):
    def setUp(self):
        db = sqlite3.connect(":memory:")
        self.addCleanup(db.close)
        db.row_factory = sqlite3.Row
        db.executescript("""
            CREATE TABLE Users (user_id INTEGER, user_name TEXT, user_email TEXT);
            CREATE TABLE Lab (lab_id INTEGER, lab_name TEXT, research_topic TEXT);
            CREATE TABLE Leads (user_id INTEGER, lab_id INTEGER);
            CREATE TABLE Post (user_id INTEGER);
            INSERT INTO Users VALUES (1, 'Alex Rivera', 'private@example.org'),
                                     (2, 'Sam Lee', 'private@example.org'),
                                     (3, 'Student', 'private@example.org');
            INSERT INTO Lab VALUES (12, 'Vision Lab', 'Computer vision');
            INSERT INTO Leads VALUES (1, 12);
            INSERT INTO Post VALUES (2);
        """)
        fetch = patch("backend.research.fetch_all", side_effect=lambda sql, params: list(
            db.execute(sql.replace("%s", "?"), params)
        ))
        fetch.start()
        self.addCleanup(fetch.stop)

    def test_exposes_only_public_profile_fields(self):
        self.assertEqual(faculty_profile(1), {
            "name": "Alex Rivera",
            "email": "private@example.org",
            "labs": [{"id": 12, "name": "Vision Lab", "topic": "Computer vision"}],
        })

    def test_posting_owner_can_have_no_labs(self):
        self.assertEqual(faculty_profile(2), {"name": "Sam Lee", "email": "private@example.org", "labs": []})

    def test_missing_or_unaffiliated_user_returns_not_found(self):
        for user_id in (3, 4):
            with self.subTest(user_id=user_id), self.assertRaises(HTTPException) as error:
                faculty_profile(user_id)
            self.assertEqual(error.exception.status_code, 404)
