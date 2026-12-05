import os

import mysql.connector
from mysql.connector import Error
from fastapi import HTTPException
from dotenv import load_dotenv

load_dotenv()

DB_HOST = os.getenv("DB_HOST", "127.0.0.1")
DB_PORT = int(os.getenv("DB_PORT", "9470"))
DB_NAME = os.getenv("DB_NAME", "research_board")
DB_USER = os.getenv("DB_USER")
DB_PASSWORD = os.getenv("DB_PASSWORD")
DB_UNIX_SOCKET = os.getenv("DB_UNIX_SOCKET", "")


def connect_db():
    if not DB_USER or not DB_PASSWORD:
        raise HTTPException(
            status_code=503,
            detail="Database credentials are not configured."
        )

    try:
        options = {
            "database": DB_NAME,
            "user": DB_USER,
            "password": DB_PASSWORD,
            "connection_timeout": 5
        }
        if DB_UNIX_SOCKET:
            options["unix_socket"] = DB_UNIX_SOCKET
        else:
            options.update(host=DB_HOST, port=DB_PORT)
        return mysql.connector.connect(**options)
    except Error:
        raise HTTPException(
            status_code=503,
            detail="Could not connect to the database."
        )


def fetch_all(query, params=()):
    connection = connect_db()

    try:
        cursor = connection.cursor(dictionary=True)
        cursor.execute(query, params)
        return cursor.fetchall()
    except Error:
        raise HTTPException(status_code=500, detail="Database query failed.")
    finally:
        cursor.close()
        connection.close()


def fetch_one(query, params=()):
    results = fetch_all(query, params)
    return results[0] if results else None


def execute(query, params=()):
    connection = connect_db()

    try:
        cursor = connection.cursor()
        cursor.execute(query, params)
        connection.commit()

        return cursor.lastrowid

    except Error as error:
        connection.rollback()

        if error.errno == 1062:
            raise HTTPException(status_code=409, detail="Resource already exists.")

        raise HTTPException(status_code=500, detail="Database operation failed.")

    finally:
        cursor.close()
        connection.close()
