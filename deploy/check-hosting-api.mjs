const apiBase = process.env.VITE_API_BASE_URL;
const hostingOrigin = process.env.HOSTING_ORIGIN || 'https://cs4750-final-45123.web.app';

try {
    if (!apiBase) throw new Error('Set VITE_API_BASE_URL to the HTTPS API that serves login.');
    const url = new URL(apiBase);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
        throw new Error('VITE_API_BASE_URL must be an HTTPS API URL without credentials, query, or fragment.');
    }

    const endpoint = `${url.href.replace(/\/+$/, '')}/login`;
    const options = { redirect: 'error', signal: AbortSignal.timeout(10000) };
    const preflight = await fetch(endpoint, {
        ...options,
        method: 'OPTIONS',
        headers: {
            Origin: hostingOrigin,
            'Access-Control-Request-Method': 'POST',
            'Access-Control-Request-Headers': 'content-type',
        },
    });
    if (!preflight.ok || preflight.headers.get('access-control-allow-origin') !== hostingOrigin) {
        throw new Error(`The login API does not allow requests from ${hostingOrigin}.`);
    }

    // An empty request checks the route without signing in or creating an account.
    const response = await fetch(endpoint, {
        ...options,
        method: 'POST',
        headers: { Origin: hostingOrigin, 'Content-Type': 'application/json' },
        body: '{}',
    });
    const body = await response.json().catch(() => null);
    if (response.status !== 422 || body?.detail !== 'Email and password are required.' ||
        response.headers.get('access-control-allow-origin') !== hostingOrigin) {
        throw new Error(`The configured API did not return the expected /login response (HTTP ${response.status}).`);
    }
    console.log(`Login route verified for ${hostingOrigin}.`);
} catch (error) {
    console.error(`Firebase Hosting build blocked: ${error.message}`);
    process.exitCode = 1;
}
