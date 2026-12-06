import { useState } from 'react';
import loadingVideo from './loading.mov?url';
import { createUser, login } from '../api.js';

const MIN_PASSWORD = 8;

export default function Login({ onSignIn }) {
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

    return <section className="auth">
        <header className="page-header">
            <h1>{signup ? 'Create an account' : 'Sign in'}</h1>
            <p>{signup
                ? 'Students can sign up to browse and apply to research positions.'
                : 'Sign in to browse research opportunities across UVA.'}</p>
        </header>
        <form className="surface auth-form" onSubmit={submit}>
            {signup && <label>Name
                <input name="user_name" value={form.user_name} onChange={update} autoComplete="name" />
            </label>}
            <label>Email
                <input name="email" type="email" value={form.email} onChange={update} autoComplete="email" required />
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
            {signup && <label>Account type
                <select name="role" value={form.role} onChange={update} required>
                    <option value="student">Student</option>
                    <option value="faculty">Faculty</option>
                </select>
            </label>}
            {error && <p className="auth-error" role="alert">{error}</p>}
            {submitting && <div className="loading-state auth-loading"><video src={loadingVideo} autoPlay muted loop playsInline aria-hidden="true" /></div>}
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
    </section>;
}
