import { getSession } from "./src/session.js";

const BASE_URL = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");

async function request(endpoint, options = {}) {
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
            throw new Error("The server did not return valid JSON. Check that the backend is running and the API URL is configured correctly.");
        }
        throw error;
    }
}

export async function getUser(userId) {
    return request(`/users/${userId}`);
}

export async function createUser(userData) {
    return request("/users", {
        method: "POST",
        body: JSON.stringify(userData)
    });
}

export async function login(email, password) {
    const data = await request("/login", {
        method: "POST",
        body: JSON.stringify({ email, password })
    });
    return data?.user ? { user: data.user, token: data.token } : { user: data };
}

export async function getStudentProfile(userId) {
    return request(`/students/${userId}`);
}

export async function updateStudentProfile(userId, profileData) {
    return request(`/students/${userId}`, {
        method: "PUT",
        body: JSON.stringify(profileData)
    });
}

export async function getLabs(filters = {}) {
    const params = new URLSearchParams(filters);
    return request(`/labs?${params}`);
}

export async function getLab(labId) {
    return request(`/labs/${labId}`);
}

export async function getPostings(filters = {}) {
    const params = new URLSearchParams(filters);
    return request(`/postings?${params}`);
}

export async function getPosting(postingId) {
    return request(`/postings/${postingId}`);
}

export async function applyToPosting(postingId, applicationData) {
    return request(`/postings/${postingId}/applications`, {
        method: "POST",
        body: JSON.stringify(applicationData)
    });
}

export async function getApplications(userId) {
    return request(`/users/${userId}/applications`);
}