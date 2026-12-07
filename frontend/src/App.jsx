import { useEffect, useState } from 'react';
import { getFaculty, getLab, getLabs, getMyApplications, getPosting, getPostings, getPublicPostings, getSavedPostings, savePosting, unsavePosting } from '../api.js';
import ApplicationForm from './ApplicationForm.jsx';
import CreatePosting from './CreatePosting.jsx';
import Login from './Login.jsx';
import StudentProfile, { ApplicantProfile } from './StudentProfile.jsx';
import FacultyProfileEditor from './FacultyProfile.jsx';
import { clearSession, getSession, saveSession } from './session.js';
import logo from './logo.png';
import Loading from './Loading.jsx';
import MyPostings, { StatusBadge } from './MyPostings.jsx';
import MyApplications from './MyApplications.jsx';
import SavedPostings from './SavedPostings.jsx';

const initialFilters = { query: '', department: '', topic: '', term: '', compensation: '', faculty: '', sort: 'deadline' };
const filterLabels = { department: 'Department', topic: 'Research topic', term: 'Term', compensation: 'Compensation', faculty: 'Faculty member' };
const formatDate = value => {
    const date = /^\d{4}-\d{2}-\d{2}/.test(value ?? '') ? new Date(value.slice(0, 10) + 'T12:00:00') : null;
    return date && !Number.isNaN(date.getTime())
        ? new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(date) : '';
};

function useRequest(load) {
    const [attempt, setAttempt] = useState(0);
    const [state, setState] = useState({ loading: true, data: null, error: null });

    useEffect(() => {
        let active = true;
        setState({ loading: true, data: null, error: null });
        async function run() {
            try {
                const data = await load();
                if (active) setState({ loading: false, data, error: null });
            } catch (error) {
                if (active) setState({ loading: false, data: null, error });
            }
        }
        run();
        return () => { active = false; };
    }, [load, attempt]);

    return { ...state, retry: () => setAttempt(value => value + 1) };
}

async function loadPostings() {
    const postings = await getPostings();
    if (!Array.isArray(postings) || postings.some(posting =>
        !posting || typeof posting.title !== 'string' || !posting.title.trim()
    )) {
        throw new Error('The server returned an unexpected postings format.');
    }
    return postings;
}

async function loadLabs() {
    const labs = await getLabs();
    if (!Array.isArray(labs) || labs.some(lab => typeof lab?.name !== 'string' || !lab.name.trim())) {
        throw new Error('The server returned an unexpected labs format.');
    }
    return labs;
}

function Status({ request, item, count }) {
    if (request.loading) return <Loading label={'Loading ' + item} />;
    let message = count;
    if (request.error) message = request.error instanceof TypeError
        ? 'Cannot connect to the ' + item + ' service. Please try again in a moment.'
        : 'Unable to load ' + item + '. ' + request.error.message;

    return <div className="result-line">
        <p role="status">{message}</p>
        {request.error && <button className="button" type="button" onClick={request.retry}>Try again</button>}
    </div>;
}

function PageHeading({ title, children }) {
    return <header className="page-header"><h1>{title}</h1>{children && <p>{children}</p>}</header>;
}

function PostingDetails({ posting, session, applicationStatus, onSubmitted, isSaved, onToggleSaved, saving, saveError }) {
    const deadline = formatDate(posting.deadline);
    const labId = posting.lab_id;
    const description = typeof posting.description === 'string' && posting.description.trim();
    const prerequisites = typeof posting.prerequisites === 'string' && posting.prerequisites.trim();
    const postingId = posting.post_id ?? posting.posting_id ?? posting.id;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const closed = posting.post_status === 'inactive' ||
        (deadline && new Date(posting.deadline.slice(0, 10) + 'T00:00:00') < today);
    return <article className="surface posting-detail" aria-label="Posting preview">
        <h2>{posting.title}</h2>
        <p className="detail-meta">
            {labId ? <a href={'#lab/' + labId}>{posting.lab_name || 'Lab details'}</a> : posting.lab_name}
            {posting.department && <span>{posting.department}</span>}
            {posting.owner_name && (/^[1-9]\d*$/.test(posting.user_id)
                ? <a href={'#faculty/' + posting.user_id}>{posting.owner_name}</a>
                : <span>{posting.owner_name}</span>)}
        </p>
        <div className="badges">
            {posting.term && <span className="badge">{posting.term}</span>}
            {posting.compensation && <span className="badge compensation">{posting.compensation}</span>}
            {posting.weekly_hours != null && <span className="badge">{posting.weekly_hours} hrs/week</span>}
            {deadline && <span className="badge">Deadline {deadline}</span>}
        </div>
        {description && <section><h3>About the Project</h3><p>{posting.description}</p></section>}
        {prerequisites && <section><h3>Prerequisites</h3><p>{posting.prerequisites}</p></section>}
        {session?.token && postingId != null && <div className="save-posting-action">
            <button type="button" className="button" onClick={() => onToggleSaved(postingId)} disabled={saving}>
                {saving ? 'Saving…' : isSaved ? 'Remove from Saved' : 'Save Posting'}
            </button>
            {saveError && <p className="auth-error" role="alert">{saveError}</p>}
        </div>}
        {session?.user.role?.toLowerCase() === 'student' && postingId != null && <section aria-label="Application">
            {applicationStatus
                ? <p className="applied-status" role="status">
                    {applicationStatus === 'withdrawn' ? 'You withdrew your application.' : 'Application submitted.'}{' '}
                    <StatusBadge status={applicationStatus} />{' '}
                    <a href="#my-applications">View my applications</a>
                </p>
                : closed ? <p>Applications are closed for this posting.</p>
                : <ApplicationForm key={postingId} postingId={postingId} hasSession={Boolean(session.token)}
                    onSubmitted={onSubmitted} />}
        </section>}
    </article>;
}

function Browse({ hidden, session }) {
    const request = useRequest(session ? loadPostings : getPublicPostings);
    const [filters, setFilters] = useState(initialFilters);
    const [selection, setSelection] = useState(null);
    // Status of each posting this student has applied to, keyed by posting ID.
    const [applied, setApplied] = useState({});
    const [saved, setSaved] = useState({});
    const [saving, setSaving] = useState({});
    const [saveErrors, setSaveErrors] = useState({});
    const student = session?.user?.role?.toLowerCase() === 'student' && Boolean(session?.token);
    const signedIn = Boolean(session?.token);
    useEffect(() => {
        if (!student) return;
        let active = true;
        // If this fails, Browse still works; students just see Apply Now as before.
        Promise.resolve().then(() => getMyApplications()).then(data => {
            if (active && Array.isArray(data)) {
                setApplied(previous => ({
                    ...Object.fromEntries(data.map(application => [String(application.post_id), application.status || 'submitted'])),
                    ...previous
                }));
            }
        }).catch(() => {});
        return () => { active = false; };
    }, [student]);
    useEffect(() => {
        if (!signedIn) return;
        let active = true;
        getSavedPostings().then(data => {
            if (active && Array.isArray(data)) {
                setSaved(previous => ({ ...Object.fromEntries(data.map(posting => [String(posting.post_id), true])), ...previous }));
            }
        }).catch(() => {});
        return () => { active = false; };
    }, [signedIn]);
    async function toggleSaved(postingId) {
        const key = String(postingId);
        setSaving(previous => ({ ...previous, [key]: true }));
        setSaveErrors(previous => ({ ...previous, [key]: '' }));
        try {
            if (saved[key]) {
                await unsavePosting(postingId);
                setSaved(previous => ({ ...previous, [key]: false }));
            } else {
                await savePosting(postingId);
                setSaved(previous => ({ ...previous, [key]: true }));
            }
        } catch (failure) {
            setSaveErrors(previous => ({ ...previous, [key]: failure.message || 'Unable to update saved postings.' }));
        } finally {
            setSaving(previous => ({ ...previous, [key]: false }));
        }
    }
    const postings = (request.data ?? []).filter(posting => posting.post_status !== 'inactive');
    const query = filters.query.trim().toLowerCase();
    const results = postings.filter(posting => {
        const searchable = [posting.title, posting.lab_name, posting.department, posting.topic, posting.description, posting.owner_name]
            .filter(Boolean).join(' ').toLowerCase();
        return searchable.includes(query) && Object.keys(filterLabels).every(key =>
            !filters[key] || filters[key] === (key === 'faculty' ? posting.owner_name : posting[key])
        );
    });
    results.sort((a, b) => filters.sort === 'newest'
        ? String(b.post_timestamp ?? '').localeCompare(String(a.post_timestamp ?? ''))
        : String(a.deadline ?? '9999').localeCompare(String(b.deadline ?? '9999')));
    const selected = results.includes(selection) ? selection : results[0];
    const update = ({ target: { name, value } }) => setFilters(previous => ({ ...previous, [name]: value }));
    const count = results.length ? results.length + (results.length === 1 ? ' opportunity' : ' opportunities')
        : postings.length ? 'No postings match these filters.' : 'No postings found. Check back soon.';

    return <section hidden={hidden} aria-label="Available opportunities">
        <PageHeading title="Browse Research Postings">Explore research opportunities across UVA.</PageHeading>
        <form className="filters surface" onSubmit={event => event.preventDefault()} onReset={() => setFilters(initialFilters)}>
            <label className="search-field">Search<input name="query" value={filters.query} onChange={update} type="search" placeholder="Search postings or labs" /></label>
            {Object.entries(filterLabels).map(([key, label]) => {
                const choices = [...new Set(postings.map(posting => key === 'faculty' ? posting.owner_name : posting[key]).filter(Boolean))].sort();
                return <label key={key}>{label}<select name={key} value={filters[key]} onChange={update}>
                    <option value="">All</option>
                    {choices.map(value => <option key={value} value={value}>{value.charAt(0).toUpperCase() + value.slice(1)}</option>)}
                </select></label>;
            })}
            <label>Sort by<select name="sort" value={filters.sort} onChange={update}>
                <option value="deadline">Deadline</option><option value="newest">Newest</option>
            </select></label>
            <button type="reset" className="text-button clear-filters">Clear filters</button>
        </form>
        <Status request={request} item="postings" count={count} />
        <div className="browse-grid">
            <ul className="posting-list" aria-label="Research postings" aria-busy={request.loading}>
                {results.map((posting, index) => <li key={posting.post_id ?? posting.posting_id ?? posting.id ?? index}>
                    <button type="button" className="posting-card surface" aria-pressed={posting === selected} onClick={() => setSelection(posting)}>
                        <strong>{posting.title}</strong>
                        {posting.lab_name && <small>{posting.lab_name}</small>}
                        {formatDate(posting.deadline) && <small>Apply by {formatDate(posting.deadline)}</small>}
                        {applied[String(posting.post_id ?? posting.posting_id ?? posting.id)] && <small className="applied-tag">Applied</small>}
                    </button>
                </li>)}
            </ul>
            {selected && <PostingDetails posting={selected} session={session}
                applicationStatus={applied[String(selected.post_id ?? selected.posting_id ?? selected.id)]}
                onSubmitted={id => setApplied(previous => ({ ...previous, [String(id)]: 'submitted' }))}
                isSaved={Boolean(saved[String(selected.post_id ?? selected.posting_id ?? selected.id)])}
                onToggleSaved={toggleSaved}
                saving={Boolean(saving[String(selected.post_id ?? selected.posting_id ?? selected.id)])}
                saveError={saveErrors[String(selected.post_id ?? selected.posting_id ?? selected.id)]} />}
        </div>
    </section>;
}

function Labs() {
    const request = useRequest(loadLabs);
    const [query, setQuery] = useState('');
    const results = (request.data ?? []).filter(lab =>
        [lab.name, lab.department, lab.topic, lab.pi].filter(Boolean).join(' ').toLowerCase().includes(query.trim().toLowerCase())
    );
    return <section>
        <PageHeading title="Research Labs">Find labs by name, research topic, department, or faculty lead.</PageHeading>
        <label className="lab-search">Search labs<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search by name or topic" /></label>
        <Status request={request} item="labs" count={results.length ? results.length + (results.length === 1 ? ' lab' : ' labs') : 'No labs found.'} />
        <ul className="lab-grid">
            {results.map(lab => <li key={lab.lab_id ?? lab.id}><a className="surface lab-card" href={'#lab/' + (lab.lab_id ?? lab.id)}>
                <strong>{lab.name}</strong>
                {lab.department && <small>{lab.department}</small>}
                {lab.topic && <small>{lab.topic}</small>}
            </a></li>)}
        </ul>
    </section>;
}

function LabDetail({ id }) {
    const [load] = useState(() => async () => {
        const lab = await getLab(id);
        if (typeof lab?.name !== 'string' || !lab.name.trim()) throw new Error('The server returned an unexpected lab format.');
        return lab;
    });
    const request = useRequest(load);
    const lab = request.data;
    let website;
    try {
        const url = new URL(lab?.website);
        if (['https:', 'http:'].includes(url.protocol)) website = url.href;
    } catch { /* A missing or malformed link has no visible action. */ }

    if (!lab) return <Status request={request} item="lab details" />;
    const facts = [['Department', lab.department], ['Research topic', lab.topic], ['Faculty lead', lab.pi], ['Location', lab.location]];
    return <section>
        <div className="back-links"><a href="#browse">← Browse Postings</a><a href="#labs">All Research Labs</a></div>
        <PageHeading title={lab.name}>{lab.department}</PageHeading>
        <article className="surface posting-detail lab-detail">
            <h2>Lab Information</h2>
            <dl>{facts.filter(([, value]) => value).map(([label, value]) =>
                <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
            )}</dl>
            {lab.description && <p>{lab.description}</p>}
            {website && <a className="button" href={website}>Visit Lab Website</a>}
        </article>
    </section>;
}

<<<<<<< HEAD
function publicationLink(doi) {
    const identifier = doi?.trim().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, '');
    if (!/^10\.\d{4,9}\/\S+$/i.test(identifier ?? '')) return null;
    return 'https://doi.org/' + identifier.replace(/#/g, '%23').replace(/\?/g, '%3F');
=======
function PostingPage({ id }) {
    const [load] = useState(() => async () => {
        const posting = await getPosting(id);
        if (typeof posting?.title !== 'string' || !posting.title.trim()) {
            throw new Error('The server returned an unexpected posting format.');
        }
        return posting;
    });
    const request = useRequest(load);
    const posting = request.data;
    if (!posting) return <section>
        <div className="back-links"><a href="#browse">← Browse Postings</a></div>
        <Status request={request} item="posting details" />
    </section>;

    return <section>
        <div className="back-links"><a href="#browse">← Browse Postings</a></div>
        <PageHeading title={posting.title} />
        <article className="surface posting-detail">
            <p className="detail-meta">
                {posting.lab_id ? <a href={'#lab/' + posting.lab_id}>{posting.lab_name || 'Lab details'}</a> : posting.lab_name}
                {posting.department && <span>{posting.department}</span>}
                {posting.owner_name && <span>{posting.owner_name}</span>}
            </p>
            <div className="badges">
                {posting.term && <span className="badge">{posting.term}</span>}
                {posting.compensation && <span className="badge compensation">{posting.compensation}</span>}
                {posting.weekly_hours != null && <span className="badge">{posting.weekly_hours} hrs/week</span>}
                {formatDate(posting.deadline) && <span className="badge">Deadline {formatDate(posting.deadline)}</span>}
                {posting.post_status === 'inactive' && <span className="badge status-badge status-closed">Closed</span>}
            </div>
            {posting.description && <section><h2>About the Project</h2><p>{posting.description}</p></section>}
            {posting.prerequisites && <section><h2>Prerequisites</h2><p>{posting.prerequisites}</p></section>}
        </article>
    </section>;
>>>>>>> feature/saved-postings
}

function FacultyProfile({ id }) {
    const [load] = useState(() => async () => {
        const profile = await getFaculty(id);
        if (typeof profile?.name !== 'string' || !Array.isArray(profile.labs)
            || profile.labs.some(lab => typeof lab?.name !== 'string' || !/^[1-9]\d*$/.test(lab.id))) {
            throw new Error('The server returned an unexpected faculty profile format.');
        }
        return profile;
    });
    const request = useRequest(load);
    const profile = request.data;
    const paper = profile?.latest_publication;
    const doiLink = publicationLink(paper?.doi);
    const labDepartments = profile?.lab_departments?.join(', ');

    return <section>
        <div className="back-links"><a href="#browse">← Browse Postings</a></div>
        {profile ? <>
            <PageHeading title={profile.name}>Faculty Profile</PageHeading>
            <article className="surface faculty-research">
                <section>
                    <h2>{labDepartments ? 'Lab department' : 'Department'}</h2>
                    <p>{profile.departments?.join(', ') || labDepartments || 'No department listed.'}</p>
                </section>
                <section>
                    <h2>Latest Publication</h2>
                    {paper ? <p>
                        {doiLink ? <a href={doiLink}>{paper.title}</a> : paper.title}
                        {paper.year != null && ` (${paper.year})`}
                    </p> : <p>No publications listed.</p>}
                </section>
                <section>
                    <h2>Affiliated Labs</h2>
                    {profile.labs.length ? <ul>
                        {profile.labs.map(lab => <li key={lab.id}>
                            <a href={'#lab/' + lab.id}>{lab.name}</a>
                            {lab.topic && <p>{lab.topic}</p>}
                        </li>)}
                    </ul> : <p>No affiliated labs listed.</p>}
                </section>
            </article>
        </> : <Status request={request} item="faculty profile" />}
    </section>;
}

const currentRoute = () => {
    if (location.hash === '#login') return 'login';
    if (location.hash === '#guest-browse') return 'guest-browse';
    if (location.hash === '#create-posting') return 'create-posting';
    if (location.hash === '#my-postings') return 'my-postings';
    if (location.hash === '#my-applications') return 'my-applications';
    if (location.hash === '#saved-postings') return 'saved-postings';
    if (location.hash === '#student-profile') return 'student-profile';
    if (location.hash === '#faculty-profile') return 'faculty-profile';
    const applicant = location.hash.match(/^#student\/([1-9]\d*)\/([1-9]\d*)$/);
    if (applicant) return 'student/' + applicant[1] + '/' + applicant[2];
    if (location.hash === '#labs') return 'labs';
    const detail = location.hash.match(/^#((?:lab|faculty|posting)\/[1-9]\d*)$/);
    return detail ? detail[1] : 'browse';
};

export default function App() {
    const [session, setSession] = useState(getSession);
    const [route, setRoute] = useState(currentRoute);
    useEffect(() => {
        const handleHash = () => {
            setRoute(currentRoute());
            document.getElementById('main-content')?.focus({ preventScroll: true });
        };
        window.addEventListener('hashchange', handleHash);
        return () => window.removeEventListener('hashchange', handleHash);
    }, []);
    const [feedVersion, setFeedVersion] = useState(0);
    const creating = route === 'create-posting';
    const myPostings = route === 'my-postings';
    const myApplications = route === 'my-applications';
    const savedPostings = route === 'saved-postings';
    const browse = route === 'browse';
    const [detail, id, studentId] = route.split('/');
    const profile = route === 'student-profile';
    const facultyProfile = route === 'faculty-profile';

    const signIn = next => {
        saveSession(next);
        setSession(next);
        if (location.hash === '#login') location.hash = '#browse';
    };
    const signOut = () => {
        clearSession();
        setSession(null);
        location.hash = '#login';
    };
    const user = session?.user;
    const guestBrowse = route === 'guest-browse';
    const showLogin = (!user && !guestBrowse) || route === 'login';
    const faculty = user?.role === 'faculty';

    const onPostingCreated = () => {
        setFeedVersion(version => version + 1);
        location.hash = '#browse';
    };

    return <>
        <a className="skip-link" href="#main-content" onClick={event => {
            event.preventDefault();
            document.getElementById('main-content').focus();
        }}>Skip to main content</a>
        <header className="site-header">
            <div className="wrap navbar">
                <a className="brand" href="#browse">
                    <img className="brand-logo" src={logo} alt="" />
                    <span>UVA Research Board<small>Find and post research opportunities at UVA.</small></span>
                </a>
                {user && <nav aria-label="Primary">
                    <a href="#browse" aria-current={browse ? 'page' : undefined}>Browse Postings</a>
                    <a href="#labs" aria-current={(route === 'labs' || detail === 'lab') ? 'page' : undefined}>Research Labs</a>
                    {faculty && <a href="#create-posting" aria-current={creating ? 'page' : undefined}>Create Posting</a>}
                    {faculty && <a href="#my-postings" aria-current={myPostings ? 'page' : undefined}>My Postings</a>}
                    {!faculty && <a href="#my-applications" aria-current={myApplications ? 'page' : undefined}>My Applications</a>}
                    <a href="#saved-postings" aria-current={savedPostings ? 'page' : undefined}>Saved Postings</a>
                </nav>}
                {user && <div className="account">
                    <a href={faculty ? '#faculty-profile' : '#student-profile'}>
                        {user.user_name || user.email} ({faculty ? 'Faculty' : 'Student'})
                    </a>
                    <button type="button" className="sign-out" onClick={signOut}>Sign out</button>
                </div>}
            </div>
        </header>
        <main id="main-content" className="wrap main" tabIndex={-1}>
            <div key={route} className="page-transition">
            {showLogin ? <Login onSignIn={signIn} onBrowse={() => { location.hash = '#guest-browse'; }} /> : <>
                {(browse || guestBrowse) && <Browse key={feedVersion} session={guestBrowse ? null : session} />}
                {guestBrowse && <p className="guest-signin-link">Want to apply or manage opportunities? <a href="#login">Sign in</a> or create an account.</p>}
                {route === 'labs' && <Labs />}
                {detail === 'lab' && <LabDetail key={route} id={id} />}
                {detail === 'faculty' && <FacultyProfile key={route} id={id} />}
                {detail === 'posting' && <PostingPage key={route} id={id} />}
                {detail === 'student' && faculty && <ApplicantProfile key={route} postingId={id} studentId={studentId} />}
                {detail === 'student' && !faculty && <p role="alert">Faculty accounts only.</p>}
                {creating && (faculty
                    ? <CreatePosting email={user.email || user.user_email} onCreated={onPostingCreated} />
                    : <p role="alert">Only faculty can create postings.</p>)}
                {facultyProfile && (faculty
                    ? <FacultyProfileEditor onSaved={next => {
                        const updated = { ...session, user: { ...user, user_name: next.name, email: next.email, user_email: next.email } };
                        saveSession(updated);
                        setSession(updated);
                    }} />
                    : <p role="alert">Faculty accounts only.</p>)}
                {profile && (user.role === 'student'
                    ? <StudentProfile />
                    : <p role="alert">Student accounts only.</p>)}
                {myPostings && (faculty
                    ? <MyPostings />
                    : <p role="alert">Faculty accounts only.</p>)}
                {myApplications && (user.role === 'student'
                    ? <MyApplications />
                    : <p role="alert">Student accounts only.</p>)}
                {savedPostings && <SavedPostings />}
            </>}
            </div>
        </main>
    </>;
}
