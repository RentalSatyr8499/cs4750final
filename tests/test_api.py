
import json
import time
import urllib.request
import urllib.error
import urllib.parse

BASE_URL = "http://127.0.0.1:8000"

passed = 0
failed = 0
skipped = 0


def request(method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None

    req = urllib.request.Request(
        f"{BASE_URL}{path}",
        data=data,
        method=method,
        headers={"Content-Type": "application/json"}
    )

    try:
        with urllib.request.urlopen(req, timeout=5) as response:
            content = response.read()
            return response.status, json.loads(content) if content else None

    except urllib.error.HTTPError as error:
        content = error.read()
        try:
            content = json.loads(content) if content else None
        except json.JSONDecodeError:
            content = None
        return error.code, content


def test(name, condition):
    global passed, failed

    if condition:
        print(f"PASS: {name}")
        passed += 1
    else:
        print(f"FAIL: {name}")
        failed += 1


def skip(name):
    global skipped
    print(f"SKIP: {name}")
    skipped += 1


def get_id(data):
    if isinstance(data, dict):
        return data.get("id", data.get("user_id"))
    return None


def main():
    global passed, failed

    print("\nRunning API tests...\n")

    # -------------------------------------------------------------------------
    # Health
    # -------------------------------------------------------------------------

    status, data = request("GET", "/")
    test("GET / returns 200", status == 200)
    test("GET / returns correct message",
         isinstance(data, dict) and
         data.get("message") == "Backend is running!")

    status, data = request("GET", "/health")
    test("GET /health returns 200", status == 200)
    test("GET /health returns ok",
         isinstance(data, dict) and data.get("status") == "ok")

    # -------------------------------------------------------------------------
    # Users
    # -------------------------------------------------------------------------

    email = f"api_test_{time.time_ns()}@example.com"

    status, user = request("POST", "/users", {
        "email": email,
        "password": "TestPassword123!",
        "role": "student"
    })

    test("POST /users creates a user", status == 201)
    test("Created user has an ID",
         isinstance(user, dict) and get_id(user) is not None)

    user_id = get_id(user)

    if user_id is not None:
        status, data = request("GET", f"/users/{user_id}")

        test("GET /users/{id} returns 200", status == 200)
        test("GET /users/{id} returns correct user",
             isinstance(data, dict) and
             str(get_id(data)) == str(user_id))

        test("GET /users/{id} returns correct email",
             isinstance(data, dict) and data.get("email") == email)
    else:
        skip("GET /users/{id}")
        skip("GET /users/{id} returns correct email")

    status, data = request("GET", "/users/2147483647")
    test("Nonexistent user returns 404", status == 404)

    # -------------------------------------------------------------------------
    # Login
    # -------------------------------------------------------------------------

    if user_id is not None:
        status, data = request("POST", "/login", {
            "email": email,
            "password": "TestPassword123!"
        })
        test("POST /login succeeds with the correct password", status == 200)
        test("POST /login returns the signed-in user",
             isinstance(data, dict) and str(get_id(data.get("user", data))) == str(user_id))
        test("POST /login does not return the password hash",
             isinstance(data, dict) and "password" not in data.get("user", data))

        status, data = request("POST", "/login", {
            "email": email,
            "password": "WrongPassword123!"
        })
        test("POST /login rejects a wrong password", status == 401)
    else:
        skip("POST /login succeeds with the correct password")
        skip("POST /login returns the signed-in user")
        skip("POST /login does not return the password hash")
        skip("POST /login rejects a wrong password")

    status, data = request("POST", "/login", {
        "email": f"nobody_{time.time_ns()}@example.com",
        "password": "TestPassword123!"
    })
    test("POST /login rejects an unknown email", status == 401)

    status, data = request("POST", "/login", {"email": email})
    test("POST /login requires a password", status == 422)

    # -------------------------------------------------------------------------
    # Student Profiles
    # -------------------------------------------------------------------------

    if user_id is not None:
        status, profile = request("GET", f"/students/{user_id}")
        test("GET /students/{id} returns 200", status == 200)

        profile_data = {
            "year": 3,
            "major": "Computer Science",
            "gpa": 3.7,
            "skills": ["Python", "C++"],
            "availability": 10
        }

        status, updated = request(
            "PUT", f"/students/{user_id}", profile_data
        )

        print("DEBUG PUT status:", status)
        print("DEBUG PUT response:", updated)

        test("PUT /students/{id} updates profile", status == 200)

        status, data = request("GET", f"/students/{user_id}")

        test("Updated profile persists",
             status == 200 and
             isinstance(data, dict) and
             data.get("major") == profile_data["major"])

        test("Updated profile contains new GPA",
             isinstance(data, dict) and
             data.get("gpa") == profile_data["gpa"])
    else:
        skip("GET /students/{id}")
        skip("PUT /students/{id}")
        skip("Updated profile persists")
        skip("Updated profile contains new GPA")

    status, data = request("GET", "/students/2147483647")
    test("Nonexistent student returns 404", status == 404)

    # -------------------------------------------------------------------------
    # Research Labs
    # -------------------------------------------------------------------------

    status, labs = request("GET", "/labs")

    test("GET /labs returns 200", status == 200)
    test("GET /labs returns a JSON array", isinstance(labs, list))

    if isinstance(labs, list) and labs:
        lab = labs[0]
        lab_id = get_id(lab)

        if lab_id is not None:
            status, data = request("GET", f"/labs/{lab_id}")

            test("GET /labs/{id} returns 200", status == 200)
            test("GET /labs/{id} returns correct lab",
                 isinstance(data, dict) and
                 str(get_id(data)) == str(lab_id))
        else:
            skip("GET /labs/{id}")
            skip("GET /labs/{id} returns correct lab")

        filter_field = next(
            (field for field in ["department", "topic", "pi"]
             if lab.get(field) is not None),
            None
        )

        if filter_field:
            value = lab[filter_field]
            params = urllib.parse.urlencode({filter_field: value})
            status, filtered = request("GET", f"/labs?{params}")

            test("GET /labs supports filtering",
                 status == 200 and
                 isinstance(filtered, list) and
                 all(item.get(filter_field) == value for item in filtered))
        else:
            skip("GET /labs supports filtering")
    else:
        skip("GET /labs/{id}")
        skip("GET /labs/{id} returns correct lab")
        skip("GET /labs supports filtering")

    status, data = request("GET", "/labs/2147483647")
    test("Nonexistent lab returns 404", status == 404)

    # -------------------------------------------------------------------------
    # Research Postings
    # -------------------------------------------------------------------------

    status, postings = request("GET", "/postings")

    test("GET /postings returns 200", status == 200)
    test("GET /postings returns a JSON array",
         isinstance(postings, list))

    if isinstance(postings, list) and postings:
        posting = postings[0]
        posting_id = get_id(posting)

        if posting_id is not None:
            status, data = request("GET", f"/postings/{posting_id}")

            test("GET /postings/{id} returns 200", status == 200)
            test("GET /postings/{id} returns correct posting",
                 isinstance(data, dict) and
                 str(get_id(data)) == str(posting_id))
        else:
            skip("GET /postings/{id}")
            skip("GET /postings/{id} returns correct posting")

        filter_field = next(
            (field for field in ["department", "topic", "term",
                                 "compensation"]
             if posting.get(field) is not None),
            None
        )

        if filter_field:
            value = posting[filter_field]
            params = urllib.parse.urlencode({filter_field: value})
            status, filtered = request("GET", f"/postings?{params}")

            test("GET /postings supports filtering",
                 status == 200 and
                 isinstance(filtered, list) and
                 all(item.get(filter_field) == value for item in filtered))
        else:
            skip("GET /postings supports filtering")
    else:
        skip("GET /postings/{id}")
        skip("GET /postings/{id} returns correct posting")
        skip("GET /postings supports filtering")

    status, data = request("GET", "/postings/2147483647")
    test("Nonexistent posting returns 404", status == 404)

    # -------------------------------------------------------------------------
    # Applications
    # -------------------------------------------------------------------------

    if user_id is not None and isinstance(postings, list) and postings:
        posting_id = get_id(postings[0])

        if posting_id is not None:
            status, application = request(
                "POST",
                f"/postings/{posting_id}/applications",
                {
                    "user_id": user_id,
                    "note": "Black-box API integration test."
                }
            )

            test("POST application creates application",
                 status == 201)

            test("Created application has an ID",
                 isinstance(application, dict) and
                 get_id(application) is not None)

            status, applications = request(
                "GET", f"/users/{user_id}/applications"
            )

            print("DEBUG user_id:", user_id)
            print("DEBUG posting_id:", posting_id)
            print("DEBUG applications:", applications)

            test("GET user applications returns 200", status == 200)
            test("GET user applications returns an array",
                 isinstance(applications, list))

            test("Submitted application appears in results",
                 isinstance(applications, list) and
                 any(
                     str(item.get("posting_id")) == str(posting_id)
                     for item in applications
                 ))
        else:
            skip("POST application creates application")
            skip("Created application has an ID")
            skip("GET user applications returns 200")
            skip("GET user applications returns an array")
            skip("Submitted application appears in results")
    else:
        skip("POST application creates application")
        skip("Created application has an ID")
        skip("GET user applications returns 200")
        skip("GET user applications returns an array")
        skip("Submitted application appears in results")

    if user_id is None:
        status, data = request("GET", "/users/2147483647/applications")
        test("Nonexistent user's applications returns 404",
             status == 404)

    # -------------------------------------------------------------------------
    # Invalid routes
    # -------------------------------------------------------------------------

    status, data = request("GET", "/invalid")
    test("Unknown endpoint returns 404", status == 404)

    # -------------------------------------------------------------------------
    # Summary
    # -------------------------------------------------------------------------

    print("\n----------------------------------------")
    print(f"Results: {passed} passed, {failed} failed, {skipped} skipped")
    print("----------------------------------------")

    if failed:
        print("Some tests failed.")
        raise SystemExit(1)

    print("All executed tests passed!")


if __name__ == "__main__":
    main()
