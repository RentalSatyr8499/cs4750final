import { useEffect, useState } from 'react';
import {
    getApplicationResume, getFacultyPostings, getPostingApplications, updateApplicationStatus, updatePostingStatus
} from '../api.js';
import Loading from './Loading.jsx';

function formatDate(value) {
    if (!value) return '';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? String(value) : new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(date);
}

// Statuses faculty can set; 'withdrawn' is set only by the student.
const APPLICATION_STATUSES = ['submitted', 'under_review', 'interview', 'accepted', 'rejected'];
const statusLabel = status => {
    const text = (status || 'submitted').replace(/_/g, ' ');
    return text.charAt(0).toUpperCase() + text.slice(1);
};

export function StatusBadge({ status }) {
    const value = status || 'submitted';
    return <span className={'badge status-badge status-' + value.replace(/[\s_]+/g, '-')}>{statusLabel(value)}</span>;
}

export default function MyPostings() {
    const [postings, setPostings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [selected, setSelected] = useState(null);
    const [applications, setApplications] = useState({});
    const [applicationLoading, setApplicationLoading] = useState({});
    const [resumeData, setResumeData] = useState({});
    const [resumeLoading, setResumeLoading] = useState({});
    const [statusSaving, setStatusSaving] = useState({});
    const [statusError, setStatusError] = useState({});
    const [postingSaving, setPostingSaving] = useState({});
    const [postingError, setPostingError] = useState({});

    useEffect(() => {
        let active = true;
        getFacultyPostings().then(data => {
            if (active) setPostings(Array.isArray(data) ? data : []);
        }).catch(failure => {
            if (active) setError(failure.message || 'Unable to load postings.');
        }).finally(() => {
            if (active) setLoading(false);
        });
        return () => { active = false; };
    }, []);

    async function toggleApplicants(postingId) {
        if (selected === postingId) {
            setSelected(null);
            return;
        }
        setSelected(postingId);
        if (applications[postingId]) return;
        setApplicationLoading(previous => ({ ...previous, [postingId]: true }));
        try {
            const data = await getPostingApplications(postingId);
            setApplications(previous => ({ ...previous, [postingId]: data }));
        } catch (failure) {
            setApplications(previous => ({ ...previous, [postingId]: { error: failure.message || 'Unable to load applicants.' } }));
        } finally {
            setApplicationLoading(previous => ({ ...previous, [postingId]: false }));
        }
    }

    async function loadResume(postingId, studentId) {
        const key = postingId + ':' + studentId;
        setResumeLoading(previous => ({ ...previous, [key]: true }));
        try {
            const data = await getApplicationResume(postingId, studentId);
            setResumeData(previous => ({ ...previous, [key]: data.resume }));
        } catch (failure) {
            setResumeData(previous => ({ ...previous, [key]: { error: failure.message || 'Unable to load resume.' } }));
        } finally {
            setResumeLoading(previous => ({ ...previous, [key]: false }));
        }
    }

    async function changeStatus(postingId, studentId, status) {
        const key = postingId + ':' + studentId;
        setStatusSaving(previous => ({ ...previous, [key]: true }));
        setStatusError(previous => ({ ...previous, [key]: '' }));
        try {
            const updated = await updateApplicationStatus(postingId, studentId, status);
            setApplications(previous => ({
                ...previous,
                [postingId]: previous[postingId].map(application => application.user_id === studentId
                    ? { ...application, status: updated?.status ?? status } : application)
            }));
        } catch (failure) {
            setStatusError(previous => ({ ...previous, [key]: failure.message || 'Unable to update status.' }));
        } finally {
            setStatusSaving(previous => ({ ...previous, [key]: false }));
        }
    }

    async function togglePostingStatus(posting) {
        const next = posting.post_status === 'inactive' ? 'active' : 'inactive';
        if (next === 'inactive' && !window.confirm('Close "' + posting.title + '"? Students will no longer see it or be able to apply.')) return;
        setPostingSaving(previous => ({ ...previous, [posting.post_id]: true }));
        setPostingError(previous => ({ ...previous, [posting.post_id]: '' }));
        try {
            const updated = await updatePostingStatus(posting.post_id, next);
            setPostings(previous => previous.map(item => item.post_id === posting.post_id
                ? { ...item, post_status: updated?.post_status ?? next } : item));
        } catch (failure) {
            setPostingError(previous => ({ ...previous, [posting.post_id]: failure.message || 'Unable to update posting.' }));
        } finally {
            setPostingSaving(previous => ({ ...previous, [posting.post_id]: false }));
        }
    }

    return <section className="my-postings">
        <header className="page-header">
            <h1>My Postings</h1>
            <p>Review applicants, download their resumes, record your decisions, and close postings when they're filled.</p>
        </header>
        {loading ? <Loading label="Loading your postings" /> : error
            ? <p className="auth-error" role="alert">{error}</p>
            : postings.length === 0 ? <p>You haven't created any postings yet.</p>
            : postings.map(posting => <article className="surface my-posting" key={posting.post_id}>
                <header>
                    <div>
                        <h2><a href={'#posting/' + posting.post_id}>{posting.title}</a> {posting.post_status === 'inactive' && <span className="badge status-badge status-closed">Closed</span>}</h2>
                        <p className="applicant-meta">{posting.term} {posting.compensation && '· ' + posting.compensation}
                            {posting.deadline && ' · Deadline ' + formatDate(posting.deadline)}</p>
                    </div>
                    <div className="posting-actions">
                        <button type="button" className="button" onClick={() => toggleApplicants(posting.post_id)}>
                            {selected === posting.post_id ? 'Hide applicants' : 'View applicants (' + (posting.applicant_count ?? 0) + ')'}
                        </button>
                        <button type="button" className="button" disabled={postingSaving[posting.post_id]}
                            onClick={() => togglePostingStatus(posting)}>
                            {postingSaving[posting.post_id] ? 'Saving…' : posting.post_status === 'inactive' ? 'Reopen posting' : 'Close posting'}
                        </button>
                    </div>
                </header>
                {postingError[posting.post_id] && <p className="auth-error" role="alert">{postingError[posting.post_id]}</p>}
                {selected === posting.post_id && <div className="applicant-list">
                    {applicationLoading[posting.post_id] ? <Loading label="Loading applicants" />
                        : applications[posting.post_id]?.error
                            ? <p className="auth-error" role="alert">{applications[posting.post_id].error}</p>
                            : !applications[posting.post_id]?.length
                                ? <p>No applications have been submitted for this posting yet.</p>
                                : applications[posting.post_id].map(application => {
                                    const key = posting.post_id + ':' + application.user_id;
                                    const resume = resumeData[key];
                                    return <article className="applicant-card" key={key}>
                                        <div className="applicant-heading">
                                            <a className="applicant-name" href={'#student/' + posting.post_id + '/' + application.user_id}>
                                                <strong>{application.user_name || application.email}</strong>
                                            </a>
                                            <StatusBadge status={application.status} />
                                        </div>
                                        <p className="applicant-meta">{application.email}
                                            {application.major && ' · ' + application.major}
                                            {application.year && ' · Year ' + application.year}
                                            {application.application_timestamp && ' · Applied ' + formatDate(application.application_timestamp)}</p>
                                        {application.bio && <p>{application.bio}</p>}
                                        <div className="resume-actions">
                                            {!resume && <button type="button" className="button" disabled={resumeLoading[key]}
                                                onClick={() => loadResume(posting.post_id, application.user_id)}>
                                                {resumeLoading[key] ? 'Loading resume…' : 'View resume'}
                                            </button>}
                                            {typeof resume === 'string' && <a className="button"
                                                href={'data:application/pdf;base64,' + resume}
                                                download={'resume-' + application.user_id + '.pdf'}>Download resume</a>}
                                            {resume?.error && <p className="auth-error" role="alert">{resume.error}</p>}
                                            {application.status !== 'withdrawn' && <label className="status-select">Decision
                                                <select value={application.status || 'submitted'} disabled={statusSaving[key]}
                                                    onChange={event => changeStatus(posting.post_id, application.user_id, event.target.value)}>
                                                    {APPLICATION_STATUSES.map(status => <option key={status} value={status}>
                                                        {statusLabel(status)}
                                                    </option>)}
                                                </select>
                                            </label>}
                                        </div>
                                        {statusError[key] && <p className="auth-error" role="alert">{statusError[key]}</p>}
                                    </article>;
                                })}
                </div>}
            </article>)}
    </section>;
}
