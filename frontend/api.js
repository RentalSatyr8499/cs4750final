import { getSession } from "./src/session.js";

// Set at build time; the default resolves alongside the deployed index.html.
const BASE_URL = (import.meta.env.VITE_API_BASE_URL || "./api").replace(/\/+$/, "");

/*
 * Sends an HTTP request to the backend.
 * @param {string} endpoint - API route (e.g. "/labs")
 * @param {object} options - Fetch options (method, body, headers, etc.)
 * @returns {Promise<object>} Parsed JSON response
 * @throws {Error} If the server returns a non-2xx status
 */
async function request(endpoint, options = {}) {
    // If the backend issued a token at login, send it with every request.
    const token = getSession()?.token;
    const response = await fetch(`${BASE_URL}${endpoint}`, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...options.headers
        }
    });

    if (!response.ok) {
        const body = await response.json().catch(() => null);
        const message = body?.message || body?.error || body?.detail;
        throw new Error(typeof message === "string" ? message : `API error: ${response.status}`);
    }

    try {
        return await response.json();
    } catch (error) {
        if (error instanceof SyntaxError) {
            throw new Error(`The API did not return JSON for ${endpoint.split("?")[0]}. Check the API URL and Hosting configuration.`);
        }
        throw error;
    }
}

// -----------------------------------------------------------------------------
// Users
// -----------------------------------------------------------------------------

/*
 * Retrieves a user's account information.
 * @param {number} userId - User ID
 * @returns {Promise<object>} User account
 */
export async function getUser(userId) {
    return request(`/users/${userId}`);
}

/*
 * Creates a new user account.
 * @param {object} userData - Account information (email, password, role, etc.)
 * @returns {Promise<object>} Created user
 */
export async function createUser(userData) {
    return request("/users", {
        method: "POST",
        body: JSON.stringify(userData)
    });
}

/*
 * Signs in with email and password.
 * Expected backend contract: POST /login { email, password }
 *   -> 200 with the user, either directly or as { user, token }
 *   -> 401 { detail } on bad credentials
 * @returns {Promise<{user: object, token?: string}>} Session to store
 */
export async function login(email, password) {
    const data = await request("/login", {
        method: "POST",
        body: JSON.stringify({ email, password })
    });
    return data?.user ? { user: data.user, token: data.token } : { user: data };
}

// -----------------------------------------------------------------------------
// Student Profiles
// -----------------------------------------------------------------------------

/*
 * Retrieves a student's profile.
 * @param {number} userId - Student's user ID
 * @returns {Promise<object>} Student profile (year, major, GPA, skills, availability)
 */
export async function getStudentProfile(userId) {
    return request(`/students/${userId}`);
}

/*
 * Updates a student's profile.
 * @param {number} userId - Student's user ID
 * @param {object} profileData - Fields to update
 * @returns {Promise<object>} Updated student profile
 */
export async function updateStudentProfile(userId, profileData) {
    return request(`/students/${userId}`, {
        method: "PUT",
        body: JSON.stringify(profileData)
    });
}

export async function getOwnFacultyProfile() {
    return request('/faculty-profile');
}

export async function updateOwnFacultyProfile(profile) {
    return request('/faculty-profile', {
        method: 'PUT',
        body: JSON.stringify({ profile })
    });
}

export async function getOwnStudentProfile() {
    return request("/student-profile");
}

export async function updateOwnStudentProfile(profile) {
    return request("/student-profile", {
        method: "PUT",
        body: JSON.stringify({ profile })
    });
}

// -----------------------------------------------------------------------------
// Research Labs
// -----------------------------------------------------------------------------

/*
 * Retrieves research labs, optionally filtered.
 * @param {object} filters - Optional filters (department, topic, PI, etc.)
 * @returns {Promise<Array<object>>} Matching research labs
 */
export async function getLabs(filters = {}) {
    const params = new URLSearchParams(filters);
    return request(`/labs?${params}`);
}

/*
 * Retrieves details for a specific research lab.
 * @param {number} labId - Lab ID
 * @returns {Promise<object>} Lab details, including PI and research topics
 */
export async function getLab(labId) {
    return request(`/labs/${labId}`);
}

export async function getFaculty(userId) {
    return request(`/faculty/${userId}`);
}

// -----------------------------------------------------------------------------
// Research Postings
// -----------------------------------------------------------------------------

/*
 * Retrieves research opportunities, optionally filtered.
 * @param {object} filters - Optional filters (department, topic, term, compensation, etc.)
 * @returns {Promise<Array<object>>} Matching research postings
 */
export async function getPublicPostings(filters = {}) {
    const params = new URLSearchParams(filters);
    const response = await fetch(`./browse-api/postings?${params}`);
    if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.detail || `Browse API error: ${response.status}`);
    }
    return response.json();
}

export async function getPostings(filters = {}) {
    const params = new URLSearchParams(filters);
    return request(`/postings?${params}`);
}

export async function createPosting(data) {
    return request("/postings", { method: "POST", body: JSON.stringify(data) });
}

/*
 * Retrieves details for a specific research posting.
 * @param {number} postingId - Posting ID
 * @returns {Promise<object>} Posting details, including associated lab
 */
export async function getPosting(postingId) {
    return request(`/postings/${postingId}`);
}

// -----------------------------------------------------------------------------
// Applications
// -----------------------------------------------------------------------------

/*
 * Submits an application for a research posting.
 * @param {number} postingId - Posting ID
 * @param {object} applicationData - Application information (user_id, note, etc.)
 * @returns {Promise<object>} Created application
 */
export async function applyToPosting(postingId, applicationData) {
    return request(`/postings/${postingId}/applications`, {
        method: "POST",
        body: JSON.stringify(applicationData)
    });
}

/*
 * Retrieves applications submitted by a student.
 * @param {number} userId - Student's user ID
 * @returns {Promise<Array<object>>} Student's applications and their statuses
 */
export async function getApplications(userId) {
    return request(`/users/${userId}/applications`);
}


export async function getFacultyPostings() {
    return request("/my-postings");
}

export async function getPostingApplications(postingId) {
    return request(`/my-postings/${postingId}/applications`);
}

export async function getApplicationResume(postingId, studentId) {
    return request(`/my-postings/${postingId}/applications/${studentId}/resume`);
}

export async function getApplicantProfile(postingId, studentId) {
    return request(`/my-postings/${postingId}/applications/${studentId}/profile`);
}

/*
 * Updates the decision on an application to one of the faculty member's postings.
 * @param {number} postingId - Posting ID
 * @param {number} studentId - Applicant's user ID
 * @param {string} status - submitted, under_review, interview, accepted, or rejected
 * @returns {Promise<object>} Updated application
 */
export async function updateApplicationStatus(postingId, studentId, status) {
    return request(`/my-postings/${postingId}/applications/${studentId}`, {
        method: "PATCH",
        body: JSON.stringify({ status })
    });
}

/*
 * Retrieves the signed-in student's applications and their statuses.
 * @returns {Promise<Array<object>>} Applications, newest first
 */
export async function getMyApplications() {
    return request("/my-applications");
}

/*
 * Closes or reopens one of the faculty member's postings.
 * @param {number} postingId - Posting ID
 * @param {string} postStatus - "inactive" (closed) or "active"
 * @returns {Promise<object>} The posting ID and its new status
 */
export async function updatePostingStatus(postingId, postStatus) {
    return request(`/my-postings/${postingId}`, {
        method: "PATCH",
        body: JSON.stringify({ post_status: postStatus })
    });
}

/*
 * Withdraws the signed-in student's application to a posting.
 * @param {number} postingId - Posting ID
 * @returns {Promise<object>} The posting ID and the new "withdrawn" status
 */
export async function withdrawApplication(postingId) {
    return request(`/my-applications/${postingId}/withdraw`, { method: "POST" });
}

export async function getSavedPostings() {
    return request("/saved-postings");
}

export async function savePosting(postingId) {
    return request(`/saved-postings/${postingId}`, { method: "POST" });
}

export async function unsavePosting(postingId) {
    return request(`/saved-postings/${postingId}`, { method: "DELETE" });
}
