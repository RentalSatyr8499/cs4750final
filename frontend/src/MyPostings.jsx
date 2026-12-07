import { useEffect, useState } from 'react';
import { getApplicationResume, getFacultyPostings, getPostingApplications } from '../api.js';
import Loading from './Loading.jsx';

function formatDate(value) {
    if (!value) return '';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? String(value) : new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(date);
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

    return <section className="my-postings">
        <header className="page-header">
            <h1>My Postings</h1>
            <p>Review applicants and download the resumes submitted to your research postings.</p>
        </header>
        {loading ? <Loading label="Loading your postings" /> : error
            ? <p className="auth-error" role="alert">{error}</p>
            : postings.length === 0 ? <p>You haven't created any postings yet.</p>
            : postings.map(posting => <article className="surface my-posting" key={posting.post_id}>
                <header>
                    <div>
                        <h2>{posting.title}</h2>
                        <p className="applicant-meta">{posting.term} {posting.compensation && '· ' + posting.compensation}
                            {posting.deadline && ' · Deadline ' + formatDate(posting.deadline)}</p>
                    </div>
                    <button type="button" className="button" onClick={() => toggleApplicants(posting.post_id)}>
                        {selected === posting.post_id ? 'Hide applicants' : 'View applicants (' + (posting.applicant_count ?? 0) + ')'}
                    </button>
                </header>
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
                                        <a className="applicant-name" href={'#student/' + posting.post_id + '/' + application.user_id}>
                                            <strong>{application.user_name || application.email}</strong>
                                        </a>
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
                                        </div>
                                    </article>;
                                })}
                </div>}
            </article>)}
    </section>;
}
