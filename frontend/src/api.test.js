import { afterEach, expect, test, vi } from 'vitest';
import { getPostings, login } from '../api.js';
import { saveSession } from './session.js';
afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
});

test('login posts credentials and accepts a bare user or { user, token }', async () => {
    const fetch = vi.fn()
        .mockResolvedValueOnce({ ok: true, json: async () => ({ id: 1, email: 'a@b.edu' }) })
        .mockResolvedValueOnce({ ok: true, json: async () => ({ user: { id: 1 }, token: 't' }) });
    vi.stubGlobal('fetch', fetch);
    await expect(login('a@b.edu', 'pw')).resolves.toEqual({ user: { id: 1, email: 'a@b.edu' } });
    await expect(login('a@b.edu', 'pw')).resolves.toEqual({ user: { id: 1 }, token: 't' });
    expect(fetch.mock.calls[0][0]).toBe('./api/login');
    expect(fetch.mock.calls[0][1]).toMatchObject({ method: 'POST', body: JSON.stringify({ email: 'a@b.edu', password: 'pw' }) });
});

test('sends the session token as a bearer header', async () => {
    saveSession({ user: { id: 1 }, token: 'secret-token' });
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => [] });
    vi.stubGlobal('fetch', fetch);
    await getPostings();
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer secret-token');
});

test('uses a same-origin deployment-relative API URL by default', async () => {
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => [] });
    vi.stubGlobal('fetch', fetch);
    await expect(getPostings()).resolves.toEqual([]);
    expect(fetch.mock.calls[0][0]).toBe('./api/postings?');
});

test('preserves JSON backend error messages', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 409, json: async () => ({ message: 'Already applied' }) }));
    await expect(getPostings()).rejects.toThrow('Already applied');
});

test('handles a non-JSON server error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 502, json: async () => { throw new SyntaxError(); } }));
    await expect(getPostings()).rejects.toThrow('API error: 502');
});

test('explains an HTML response from a missing or misconfigured API', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
        ok: true,
        json: async () => { throw new SyntaxError('Unexpected token <'); }
    }));
    await expect(getPostings()).rejects.toThrow(
        'The postings service did not return JSON. Check that the backend is running and the API URL is configured correctly.'
    );
});
