import { useState } from 'react';
import { createUser, login } from '../api.js';

const MIN_PASSWORD = 8;
// Mirrors the backend sign-up check; the backend is what enforces it.
const UVA_EMAIL = /^[a-z0-9._%+-]+@virginia\.edu$/i;

export default function Login({ onSignIn, onBrowse }) {
    const [mode, setMode] = useState('signin');
    const [form, setForm] = useState({ user_name: '', email: '', password: '', confirm: '', role: 'student' });
    const [error, setError] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const signup = mode === 'signup';

    const update = ({ target: { name, value } }) => setForm(previous => ({ ...previous, [name]: value }));

    const switchMode = () => {
        setMode(signup ? 'signin' : 'signup');
        setError('');
        setForm(previous => ({ ...previous, password: '', confirm: '' }));
    };

    async function submit(event) {
        event.preventDefault();
        const email = form.email.trim();
        setError('');

        if (signup && !UVA_EMAIL.test(email)) {
            setError('Use your @virginia.edu email address.');
            return;
        }
        if (signup && form.password.length < MIN_PASSWORD) {
            setError(`Password must be at least ${MIN_PASSWORD} characters.`);
            return;
        }
        if (signup && form.password !== form.confirm) {
            setError('Passwords do not match.');
            return;
        }

        setSubmitting(true);
        try {
            if (signup) {
                await createUser({
                    email,
                    password: form.password,
                    user_name: form.user_name.trim() || undefined,
                    role: form.role
                });
            }
            onSignIn(await login(email, form.password));
        } catch (caught) {
            setError(caught instanceof TypeError
                ? 'Cannot reach the server. Please try again in a moment.'
                : caught.message);
            setSubmitting(false);
        }
    }

    return <section className="auth-layout">
        <div className="auth-intro">
            <p className="eyebrow">UVA RESEARCH BOARD</p>
            <h1>Find your place in research.</h1>
            <p>Discover faculty-led research opportunities across UVA, explore what labs are working on, and connect with teams looking for student researchers.</p>
            <ul>
                <li>Explore openings by department and research topic.</li>
                <li>Compare hours, compensation, and prerequisites.</li>
                <li>Build a profile and apply directly to opportunities.</li>
                <li>Track applications and hear back in one place.</li>
            </ul>
            <button type="button" className="button browse-guest-button" onClick={onBrowse}>Browse listings without signing in</button>
        </div>
        <div className="auth-panel">
            <header className="page-header">
                <h2>{signup ? 'Create an account' : 'Welcome back'}</h2>
                <p>{signup
                    ? 'Create a student or faculty account to get started.'
                    : 'Sign in to apply for opportunities or manage your research listings.'}</p>
            </header>
            <form className="surface auth-form" onSubmit={submit}>
            {signup && <label>Name
                <input name="user_name" value={form.user_name} onChange={update} autoComplete="name" />
            </label>}
            {signup && <label>Account type
                <select name="role" value={form.role} onChange={update}>
                    <option value="student">Student</option>
                    <option value="faculty">Teacher / Faculty</option>
                </select>
            </label>}
            <label>Email
                <input name="email" type="email" value={form.email} onChange={update} autoComplete="email" required
                    placeholder={signup ? 'computingid@virginia.edu' : undefined} />
            </label>
            <label>Password
                <input name="password" type="password" value={form.password} onChange={update}
                    autoComplete={signup ? 'new-password' : 'current-password'} required
                    minLength={signup ? MIN_PASSWORD : undefined} />
            </label>
            {signup && <label>Confirm password
                <input name="confirm" type="password" value={form.confirm} onChange={update}
                    autoComplete="new-password" required />
            </label>}
            {error && <p className="auth-error" role="alert">{error}</p>}
            <button className="button primary" type="submit" disabled={submitting}>
                {submitting ? (signup ? 'Creating account…' : 'Signing in…') : (signup ? 'Create account' : 'Sign in')}
            </button>
            </form>
            <p className="auth-switch">
                {signup ? 'Already have an account?' : 'New here?'}{' '}
                <button type="button" className="text-button" onClick={switchMode}>
                    {signup ? 'Sign in' : 'Create an account'}
                </button>
            </p>
        </div>
    </section>;
}
