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
            CREATE TABLE Hosts (department_id INTEGER, lab_id INTEGER);
            CREATE TABLE Faculty (user_id INTEGER);
            CREATE TABLE Department (department_id INTEGER, department_name TEXT);
            CREATE TABLE Works_for (user_id INTEGER, department_id INTEGER);
            CREATE TABLE Publication (publication_id INTEGER, publication_title TEXT, year_published INTEGER, doi TEXT);
            CREATE TABLE Authors (user_id INTEGER, publication_id INTEGER);
            INSERT INTO Users VALUES (1, 'Alex Rivera', 'private@example.org'),
                                     (2, 'Sam Lee', 'private@example.org'),
                                     (3, 'Student', 'private@example.org'),
                                     (5, 'Karen Ramirez', 'karen@example.org');
            INSERT INTO Lab VALUES (12, 'Vision Lab', 'Computer vision');
            INSERT INTO Leads VALUES (1, 12);
            INSERT INTO Faculty VALUES (1), (2), (5);
            INSERT INTO Department VALUES (4, 'Statistics'), (5, 'Biology');
            INSERT INTO Works_for VALUES (1, 4), (1, 5);
            INSERT INTO Department VALUES (6, 'Computer Science');
            INSERT INTO Lab VALUES (13, 'HCI Lab', 'Human-Computer Interaction'),
                                   (14, 'Systems Lab', 'Systems');
            INSERT INTO Leads VALUES (5, 13), (5, 14);
            INSERT INTO Hosts VALUES (6, 12), (6, 13), (6, 14);
            INSERT INTO Publication VALUES (9, 'Older', 2020, NULL),
                                           (12, 'First paper', 2025, NULL),
                                           (17, 'Vision research', 2025, '10.1234/vision'),
                                           (21, 'Other author', 2026, NULL);
            INSERT INTO Authors VALUES (1, 9), (1, 12), (1, 17), (3, 21);
        """)
        def fetch_all(sql, params):
            return [dict(row) for row in db.execute(sql.replace("%s", "?"), params)]

        self.enterContext(patch("backend.research.fetch_all", side_effect=fetch_all))
        self.enterContext(patch("backend.database.fetch_all", side_effect=fetch_all))

    def test_exposes_only_public_profile_fields(self):
        self.assertEqual(faculty_profile(1), {
            "departments": ["Biology", "Statistics"],
            "lab_departments": [],
            "latest_publication": {"title": "Vision research", "year": 2025, "doi": "10.1234/vision"},
            "name": "Alex Rivera",
            "email": "private@example.org",
            "labs": [{"id": 12, "name": "Vision Lab", "topic": "Computer vision"}],
        })

    def test_posting_owner_can_have_no_labs(self):
        self.assertEqual(faculty_profile(2), {
            "name": "Sam Lee", "email": "private@example.org", "labs": [],
            "departments": [], "lab_departments": [], "latest_publication": None,
        })

    def test_lab_department_fallback_is_attributed_and_deduplicated(self):
        profile = faculty_profile(5)
        self.assertEqual(profile["departments"], [])
        self.assertEqual(profile["lab_departments"], ["Computer Science"])

    def test_missing_or_unaffiliated_user_returns_not_found(self):
        for user_id in (3, 4):
            with self.subTest(user_id=user_id), self.assertRaises(HTTPException) as error:
                faculty_profile(user_id)
            self.assertEqual(error.exception.status_code, 404)
