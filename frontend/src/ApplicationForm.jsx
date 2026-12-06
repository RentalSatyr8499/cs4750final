import { useState } from 'react';
import { applyToPosting } from '../api.js';

const maxBytes = 2 * 1024 * 1024;

function encodeResume(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.onerror = () => reject(new Error('Could not read the resume. Choose the file again.'));
        reader.readAsDataURL(file);
    });
}

export default function ApplicationForm({ postingId, hasSession, submitted, onSubmitted }) {
    const [open, setOpen] = useState(false);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');

    async function submit(event) {
        event.preventDefault();
        if (pending || !hasSession) return;
        const file = event.currentTarget.elements.resume.files[0];
        if (!file || !/\.pdf$/i.test(file.name) || file.size === 0 || file.size > maxBytes) {
            setError('Choose a PDF resume no larger than 2 MB.');
            return;
        }

        setError('');
        setPending(true);
        try {
            await applyToPosting(postingId, { resume: await encodeResume(file) });
            onSubmitted(postingId);
        } catch (failure) {
            setError(failure instanceof TypeError ? 'Could not connect. Try again.' : failure.message);
        } finally {
            setPending(false);
        }
    }

    if (submitted) return <p role="status">Application submitted.</p>;
    if (!open) return <button type="button" className="button primary" onClick={() => setOpen(true)}>Apply Now</button>;
    if (!hasSession) return <p><a href="#login">Sign in again</a> to submit your application.</p>;

    return <form onSubmit={submit} className="application-form">
        <label>Resume (PDF, up to 2 MB)
            <input name="resume" type="file" accept=".pdf,application/pdf" aria-required="true" disabled={pending} />
        </label>
        {error && <p role="alert" className="auth-error">{error}</p>}
        <div>
            <button type="submit" className="button primary" disabled={pending}>
                {pending ? 'Submitting…' : 'Submit application'}
            </button>
            <button type="button" className="text-button" disabled={pending} onClick={() => { setOpen(false); setError(''); }}>
                Cancel
            </button>
        </div>
    </form>;
}
