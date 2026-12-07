import { useEffect, useState } from 'react';
import { getSavedPostings, unsavePosting } from '../api.js';
import Loading from './Loading.jsx';

function formatDate(value) {
    if (!value) return '';
    const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value + 'T12:00:00') : new Date(value);
    return Number.isNaN(date.getTime())
        ? String(value)
        : new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(date);
}

export default function SavedPostings() {
    const [postings, setPostings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [removing, setRemoving] = useState({});
    const [removeErrors, setRemoveErrors] = useState({});

    useEffect(() => {
        let active = true;
        getSavedPostings().then(data => {
            if (active) setPostings(Array.isArray(data) ? data : []);
        }).catch(failure => {
            if (active) setError(failure.message || 'Unable to load saved postings.');
        }).finally(() => {
            if (active) setLoading(false);
        });
        return () => { active = false; };
    }, []);

    async function remove(postingId) {
        setRemoving(previous => ({ ...previous, [postingId]: true }));
        setRemoveErrors(previous => ({ ...previous, [postingId]: '' }));
        try {
            await unsavePosting(postingId);
            setPostings(previous => previous.filter(posting => posting.post_id !== postingId));
        } catch (failure) {
            setRemoveErrors(previous => ({
                ...previous,
                [postingId]: failure.message || 'Unable to remove this saved posting.'
            }));
        } finally {
            setRemoving(previous => ({ ...previous, [postingId]: false }));
        }
    }

    return <section className="my-postings">
        <header className="page-header">
            <h1>Saved Postings</h1>
            <p>Keep track of research opportunities you may want to apply to later.</p>
        </header>
        {loading ? <Loading label="Loading saved postings" /> : error
            ? <p className="auth-error" role="alert">{error}</p>
            : postings.length === 0
                ? <p>You haven't saved any postings yet. <a href="#browse">Browse postings</a> to find opportunities.</p>
                : postings.map(posting => <article className="surface saved-posting" key={posting.post_id}>
                    <header>
                        <div>
                            <h2><a href={'#posting/' + posting.post_id}>{posting.title}</a></h2>
                            <p className="applicant-meta">
                                {posting.lab_id
                                    ? <a href={'#lab/' + posting.lab_id}>{posting.lab_name || 'Lab details'}</a>
                                    : posting.lab_name}
                                {posting.owner_name && ' · ' + posting.owner_name}
                            </p>
                            <p className="applicant-meta">
                                {[posting.term, posting.compensation, posting.weekly_hours != null && posting.weekly_hours + ' hrs/week',
                                    posting.deadline && 'Deadline ' + formatDate(posting.deadline)]
                                    .filter(Boolean).join(' · ')}
                            </p>
                        </div>
                        <button type="button" className="button" disabled={removing[posting.post_id]}
                            onClick={() => remove(posting.post_id)}>
                            {removing[posting.post_id] ? 'Removing…' : 'Remove'}
                        </button>
                    </header>
                    {posting.post_status === 'inactive' && <p>This posting is closed.</p>}
                    {posting.description && <p>{posting.description}</p>}
                    {removeErrors[posting.post_id] && <p className="auth-error" role="alert">{removeErrors[posting.post_id]}</p>}
                </article>)}
    </section>;
}
