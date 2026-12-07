import { afterEach, expect, test, vi } from 'vitest';
import { getPostings, getSavedPostings, login, savePosting, unsavePosting } from '../api.js';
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
        'The API did not return JSON for /postings. Check the API URL and Hosting configuration.'
    );
});

test('saved posting API helpers use authenticated endpoints and methods', async () => {
    saveSession({ user: { id: 1 }, token: 'saved-token' });
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ saved: true }) });
    vi.stubGlobal('fetch', fetch);

    await getSavedPostings();
    await savePosting(12);
    await unsavePosting(12);

    expect(fetch.mock.calls[0][0]).toBe('./api/saved-postings');
    expect(fetch.mock.calls[1][0]).toBe('./api/saved-postings/12');
    expect(fetch.mock.calls[1][1].method).toBe('POST');
    expect(fetch.mock.calls[2][0]).toBe('./api/saved-postings/12');
    expect(fetch.mock.calls[2][1].method).toBe('DELETE');
    expect(fetch.mock.calls.every(call => call[1].headers.Authorization === 'Bearer saved-token')).toBe(true);
});
