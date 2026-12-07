import { useEffect, useState } from 'react';
import { getOwnFacultyProfile, updateOwnFacultyProfile } from '../api.js';
import Loading from './Loading.jsx';

export default function FacultyProfileEditor({ onSaved }) {
    const [profile, setProfile] = useState(null);
    const [pending, setPending] = useState(true);
    const [error, setError] = useState('');
    const [saved, setSaved] = useState(false);

    useEffect(() => {
        let active = true;
        getOwnFacultyProfile().then(next => {
            if (active) setProfile(next);
        }).catch(failure => {
            if (active) setError(failure.message || 'Unable to load faculty profile.');
        }).finally(() => {
            if (active) setPending(false);
        });
        return () => { active = false; };
    }, []);

    async function submit(event) {
        event.preventDefault();
        const values = Object.fromEntries(new FormData(event.currentTarget));
        setPending(true);
        setError('');
        setSaved(false);
        try {
            const next = await updateOwnFacultyProfile(values);
            setProfile(next);
            setSaved(true);
            onSaved?.(next);
        } catch (failure) {
            setError(failure.message || 'Unable to save faculty profile.');
        } finally {
            setPending(false);
        }
    }

    return <section className="faculty-profile">
        <div className="back-links"><a href="#browse">← Browse Postings</a></div>
        <header className="page-header"><h1>Faculty Profile</h1>
            <p>Update the name and contact email shown on your faculty profile and research postings.</p>
        </header>
        {pending && !profile && <Loading label="Loading profile" />}
        {error && <p className="auth-error" role="alert">{error}</p>}
        {profile && <form className="surface auth-form" aria-label="Faculty profile"
            onSubmit={submit} onChange={() => setSaved(false)}>
            <label>Display name<input name="name" required maxLength="100" defaultValue={profile.name ?? ''} /></label>
            <label>Contact email<input name="email" type="email" required maxLength="100" defaultValue={profile.email ?? ''} /></label>
            {saved && <p role="status">Profile saved.</p>}
            <button type="submit" className="button primary" disabled={pending}>
                {pending ? 'Please wait...' : 'Save Profile'}
            </button>
        </form>}
    </section>;
}
