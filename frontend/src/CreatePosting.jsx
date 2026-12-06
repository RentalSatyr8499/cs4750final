import { useState } from 'react';
import { createPosting } from '../api.js';

export default function CreatePosting({ email, onCreated }) {
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');

    async function submit(event) {
        event.preventDefault();
        if (pending) return;

        const form = event.currentTarget;
        const data = Object.fromEntries(new FormData(form));
        form.elements.password.value = '';
        setError('');
        setPending(true);
        try {
            await createPosting({ ...data, email, weekly_hours: Number(data.weekly_hours) });
            onCreated();
        } catch (error) {
            setError(error.message);
        } finally {
            setPending(false);
        }
    }

    return <section className="create-posting">
        <header className="page-header"><h1>Create Posting</h1></header>
        <form aria-label="Create posting" className="surface auth-form" onSubmit={submit}>
            <label>Title<input name="title" required /></label>
            <label>Description<textarea name="description" rows="4" required /></label>
            <label>Term<input name="term" placeholder="Spring 2027" required /></label>
            <label>Compensation<select name="compensation_type" required defaultValue="">
                <option value="" disabled>Select compensation</option>
                <option value="paid">Paid</option>
                <option value="credit">Credit</option>
            </select></label>
            <label>Weekly hours<input name="weekly_hours" type="number" min="1" max="168" required /></label>
            <label>Deadline<input name="deadline" type="date" required /></label>
            <label>Prerequisites<textarea name="prerequisites" rows="2" /></label>
            <label>Confirm password<input name="password" type="password" autoComplete="current-password" required /></label>
            {error && <p className="auth-error" role="alert">{error}</p>}
            <button type="submit" className="button primary" disabled={pending}>
                {pending ? 'Publishing…' : 'Publish Posting'}
            </button>
        </form>
    </section>;
}
