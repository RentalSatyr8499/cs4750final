import { useEffect, useState } from 'react';
import { getLab, getLabs, getPostings, getFacultyPostings } from '../api.js';
import Login from './Login.jsx';
import { clearSession, getSession, saveSession } from './session.js';
import logo from './logo.png';
import loadingVideo from './loading.mov?url';

const initialFilters = { query: '', department: '', topic: '', term: '', compensation: '', sort: 'deadline' };
const filterLabels = { department: 'Department', topic: 'Research topic', term: 'Term', compensation: 'Compensation' };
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
    let message = count;
    if (request.loading) message = 'Loading ' + item + '.';
    else if (request.error) message = request.error instanceof TypeError
        ? 'Cannot connect to the ' + item + ' service. Please try again in a moment.'
        : 'Unable to load ' + item + '. ' + request.error.message;

    return <div className={request.loading ? 'result-line loading-result' : 'result-line'}>
        {request.loading && <div className="loading-state"><video src={loadingVideo} autoPlay muted loop playsInline aria-hidden="true" /></div>}
        <p role="status">{message}</p>
        {request.error && <button className="button" type="button" onClick={request.retry}>Try again</button>}
    </div>;
}

function PageHeading({ title, children }) {
    return <header className="page-header"><h1>{title}</h1>{children && <p>{children}</p>}</header>;
}

function PostingDetails({ posting }) {
    const deadline = formatDate(posting.deadline);
    const labId = posting.lab_id;
    const description = typeof posting.description === 'string' && posting.description.trim();
    const prerequisites = typeof posting.prerequisites === 'string' && posting.prerequisites.trim();
    return <article className="surface posting-detail" aria-label="Posting preview">
        <h2>{posting.title}</h2>
        <p className="detail-meta">
            {labId ? <a href={'#lab/' + labId}>{posting.lab_name || 'Lab details'}</a> : posting.lab_name}
            {posting.department && <span>{posting.department}</span>}
            {posting.owner_name && <span>{posting.owner_name}</span>}
        </p>
        <div className="badges">
            {posting.term && <span className="badge">{posting.term}</span>}
            {posting.compensation && <span className="badge compensation">{posting.compensation}</span>}
            {posting.weekly_hours != null && <span className="badge">{posting.weekly_hours} hrs/week</span>}
            {deadline && <span className="badge">Deadline {deadline}</span>}
        </div>
        {description && <section><h3>About the Project</h3><p>{posting.description}</p></section>}
        {prerequisites && <section><h3>Prerequisites</h3><p>{posting.prerequisites}</p></section>}
    </article>;
}

function Browse({ hidden }) {
    const request = useRequest(loadPostings);
    const [filters, setFilters] = useState(initialFilters);
    const [selection, setSelection] = useState(null);
    const postings = (request.data ?? []).filter(posting => posting.post_status !== 'inactive');
    const query = filters.query.trim().toLowerCase();
    const results = postings.filter(posting => {
        const searchable = [posting.title, posting.lab_name, posting.department, posting.topic, posting.description]
            .filter(Boolean).join(' ').toLowerCase();
        return searchable.includes(query) && Object.keys(filterLabels).every(key => !filters[key] || filters[key] === posting[key]);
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
                const choices = [...new Set(postings.map(posting => posting[key]).filter(Boolean))].sort();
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
                    </button>
                </li>)}
            </ul>
            {selected && <PostingDetails posting={selected} />}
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

function FacultyPostings({ userId }) {
    const [load] = useState(() => async () => {
        const postings = await getFacultyPostings(userId);
        if (!Array.isArray(postings) || postings.some(posting =>
            !posting || typeof posting.title !== 'string' || !Array.isArray(posting.applications)
        )) throw new Error('The server returned an unexpected faculty postings format.');
        return postings;
    });
    const request = useRequest(load);

    return <section>
        <PageHeading title="My Postings">Review applications and download resumes submitted to your research postings.</PageHeading>
        <Status request={request} item="your postings" count={request.data?.length
            ? request.data.length + (request.data.length === 1 ? ' posting' : ' postings')
            : 'You have not created any research postings yet.'} />
        <div className="faculty-postings">
            {(request.data ?? []).map(posting => <article className="surface faculty-posting" key={posting.post_id}>
                <div className="faculty-posting-heading">
                    <div><h2>{posting.title}</h2><p>{posting.term || 'Term not specified'}{posting.deadline ? ' · Deadline ' + formatDate(posting.deadline) : ''}</p></div>
                    <span className="badge">{posting.applications.length} {posting.applications.length === 1 ? 'application' : 'applications'}</span>
                </div>
                {posting.applications.length ? <ul className="application-list">
                    {posting.applications.map((application, index) => <li key={application.application_timestamp ?? application.user_id + '-' + index}>
                        <div><strong>{application.student_name || 'Student'}</strong><small>{application.student_email || 'Email unavailable'} · {application.status || 'submitted'}</small></div>
                        {application.resume
                            ? <a className="button" href={'data:application/pdf;base64,' + application.resume}
                                download={'resume-' + application.user_id + '.pdf'}>Download resume</a>
                            : <span className="resume-missing">No resume attached</span>}
                    </li>)}
                </ul> : <p className="empty-applications">No applications have been submitted yet.</p>}
            </article>)}
        </div>
    </section>;
}

const currentRoute = () => {
    if (location.hash === '#login') return 'login';
    if (location.hash === '#labs') return 'labs';
    if (location.hash === '#my-postings') return 'my-postings';
    const lab = location.hash.match(/^#lab\/([1-9]\d*)$/);
    return lab ? lab[1] : 'browse';
};

export default function App() {
    const [session, setSession] = useState(getSession);
    const [route, setRoute] = useState(currentRoute);
    const [fade, setFade] = useState(false);
    useEffect(() => {
        const handleHash = () => {
            setRoute(currentRoute());
            document.getElementById('main-content')?.focus({ preventScroll: true });
        };
        window.addEventListener('hashchange', handleHash);
        return () => window.removeEventListener('hashchange', handleHash);
    }, []);
    useEffect(() => {
        setFade(false);
        const timeout = window.setTimeout(() => setFade(true), 20);
        return () => window.clearTimeout(timeout);
    }, [route, Boolean(session?.user)]);
    const browse = route === 'browse';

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
    const showLogin = !user || route === 'login';
    const isFaculty = user?.role?.toLowerCase() === 'faculty';

    return <>
        <a className="skip-link" href="#main-content" onClick={event => {
            event.preventDefault();
            document.getElementById('main-content').focus();
        }}>Skip to main content</a>
        <header className="site-header">
            <div className="wrap navbar">
                <a className="brand" href="#browse">
                    <img className="brand-logo" src={logo} alt="" />
                    <span>UVA Research Board<small>CS 4750 Research Opportunity Finder Project</small></span>
                </a>
                {user && <nav aria-label="Primary">
                    <a href="#browse" aria-current={browse ? 'page' : undefined}>Browse Postings</a>
                    <a href="#labs" aria-current={route === 'labs' || (!browse && route !== 'my-postings' && !showLogin) ? 'page' : undefined}>Research Labs</a>
                    {isFaculty && <a href="#my-postings" aria-current={route === 'my-postings' ? 'page' : undefined}>My Postings</a>}
                </nav>}
                {user && <div className="account">
                    <span>{user.user_name || user.email}</span>
                    <button type="button" className="sign-out" onClick={signOut}>Sign out</button>
                </div>}
            </div>
        </header>
        <main id="main-content" className={'wrap main' + (fade ? ' page-fade-in' : '')} tabIndex={-1}>
            {showLogin ? <Login onSignIn={signIn} /> : <>
                <Browse hidden={!browse} />
                {route === 'labs' && <Labs />}
                {!browse && route !== 'labs' && route !== 'my-postings' && <LabDetail key={route} id={route} />}
                {route === 'my-postings' && isFaculty && <FacultyPostings userId={user.id ?? user.user_id} />}
            </>}
        </main>
    </>;
}
