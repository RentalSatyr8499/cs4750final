// The signed-in user, kept in localStorage so a page refresh doesn't sign you out.
// Shape: { user: { id, email, user_name, role, ... }, token?: string }
const KEY = 'research-board-session';

export function getSession() {
    try {
        const session = JSON.parse(localStorage.getItem(KEY));
        return session?.user ? session : null;
    } catch {
        return null;
    }
}

export function saveSession(session) {
    localStorage.setItem(KEY, JSON.stringify(session));
}

export function clearSession() {
    localStorage.removeItem(KEY);
}
