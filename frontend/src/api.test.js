import { afterEach, expect, test, vi } from 'vitest';
import { getPosting, getPostings } from '../api.js';
afterEach(() => vi.unstubAllGlobals());

test('loads posting details through the same API configuration as browsing', async () => {
    const posting = { id: 12, title: 'Research assistant' };
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => posting });
    vi.stubGlobal('fetch', fetch);
    await expect(getPosting('12')).resolves.toEqual(posting);
    expect(fetch.mock.calls[0][0]).toBe('./api/postings/12');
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
