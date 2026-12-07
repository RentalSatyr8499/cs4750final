import { useEffect, useState } from 'react';
import { getMyApplications, withdrawApplication } from '../api.js';
import Loading from './Loading.jsx';
import { StatusBadge } from './MyPostings.jsx';

function formatDate(value) {
    if (!value) return '';
    const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value + 'T12:00:00') : new Date(value);
    return Number.isNaN(date.getTime()) ? String(value) : new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(date);
}

export default function MyApplications() {
    const [applications, setApplications] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [withdrawing, setWithdrawing] = useState({});
    const [withdrawError, setWithdrawError] = useState({});

    useEffect(() => {
        let active = true;
        getMyApplications().then(data => {
            if (active) setApplications(Array.isArray(data) ? data : []);
        }).catch(failure => {
            if (active) setError(failure.message || 'Unable to load your applications.');
        }).finally(() => {
            if (active) setLoading(false);
        });
        return () => { active = false; };
    }, []);

    async function withdraw(application) {
        if (!window.confirm(`Withdraw your application to "${application.title}"? You won't be able to apply to this posting again.`)) return;
        const id = application.post_id;
        setWithdrawing(previous => ({ ...previous, [id]: true }));
        setWithdrawError(previous => ({ ...previous, [id]: '' }));
        try {
            const updated = await withdrawApplication(id);
            setApplications(previous => previous.map(item => item.post_id === id
                ? { ...item, status: updated?.status ?? 'withdrawn' } : item));
        } catch (failure) {
            setWithdrawError(previous => ({ ...previous, [id]: failure.message || 'Unable to withdraw application.' }));
        } finally {
            setWithdrawing(previous => ({ ...previous, [id]: false }));
        }
    }

    return <section className="my-postings">
        <header className="page-header">
            <h1>My Applications</h1>
            <p>Track the status of every research posting you've applied to, or withdraw an application you no longer want considered.</p>
        </header>
        {loading ? <Loading label="Loading your applications" /> : error
            ? <p className="auth-error" role="alert">{error}</p>
            : applications.length === 0
                ? <p>You haven't applied to any postings yet. <a href="#browse">Browse postings</a> to get started.</p>
                : applications.map(application => <article className="surface my-posting" key={application.post_id}>
                    <header>
                        <div>
                            <h2><a href={'#posting/' + application.post_id}>{application.title}</a></h2>
                            <p className="applicant-meta">
                                {application.lab_id
                                    ? <a href={'#lab/' + application.lab_id}>{application.lab_name || 'Lab details'}</a>
                                    : application.lab_name}
                                {application.owner_name && ' ' + application.owner_name}
                            </p>
                            <p className="applicant-meta">
                                {[application.term, application.compensation,
                                    application.application_timestamp && 'Applied ' + formatDate(application.application_timestamp),
                                    application.deadline && 'Deadline ' + formatDate(application.deadline)]
                                    .filter(Boolean).join(' · ')}
                            </p>
                        </div>
                        <div className="posting-actions">
                            <StatusBadge status={application.status} />
                            {['submitted', 'under_review', 'interview'].includes(application.status || 'submitted') &&
                                <button type="button" className="button" disabled={withdrawing[application.post_id]}
                                    onClick={() => withdraw(application)}>
                                    {withdrawing[application.post_id] ? 'Withdrawing…' : 'Withdraw'}
                                </button>}
                        </div>
                    </header>
                    {application.post_status === 'inactive' && <p className="applicant-meta">This posting is now closed.</p>}
                    {withdrawError[application.post_id] && <p className="auth-error" role="alert">{withdrawError[application.post_id]}</p>}
                </article>)}
    </section>;
}
