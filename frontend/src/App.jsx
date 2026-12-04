import { useEffect, useState } from 'react';
import { getPostings } from '../api.js';

function PostingCard({ posting }) {
    return <li>
        <h3>{posting.title}</h3>
        {typeof posting.description === 'string' && posting.description.trim()
            ? <p>{posting.description}</p> : null}
    </li>;
}

export default function App() {
    const [attempt, setAttempt] = useState(0);
    const [state, setState] = useState({ loading: true, postings: [], error: null });

    useEffect(() => {
        let active = true;
        setState({ loading: true, postings: [], error: null });
        async function load() {
            try {
                const postings = await getPostings();
                if (!Array.isArray(postings) || postings.some(posting =>
                    !posting || typeof posting.title !== 'string' || !posting.title.trim()
                )) {
                    throw new Error('The server returned an unexpected postings format.');
                }
                if (active) setState({ loading: false, postings, error: null });
            } catch (error) {
                if (active) setState({ loading: false, postings: [], error:
                    error instanceof TypeError
                        ? 'Cannot connect to the postings service. Please try again in a moment.'
                        : `Unable to load postings. ${error.message}`
                });
            }
        }
        load();
        return () => { active = false; };
    }, [attempt]);

    const message = state.loading ? 'Loading postings…' : state.error || (
        state.postings.length
            ? `${state.postings.length} ${state.postings.length === 1 ? 'opportunity' : 'opportunities'}`
            : 'No postings found. Check back soon.'
    );

    return <>
        <a className="skip-link" href="#main-content">Skip to main content</a>
        <div className="utility-bar"><span>University of Virginia</span><span>CS 4750 · Database Systems</span></div>
        <div className="masthead">
            <div className="brand"><span>CS 4750 Research Opportunity Finder Project</span></div>
            <span className="masthead-label">Discover your next opportunity</span>
        </div>
        <main id="main-content" tabIndex={-1}>
            <header className="hero">
                <p className="eyebrow">University of Virginia · CS 4750</p>
                <h1>Research <em>opportunities</em></h1>
                <p className="intro">Explore research openings and find your next opportunity to contribute.</p>
            </header>
            <section className="feed" aria-label="Available opportunities">
                <h2>Explore openings</h2>
                <p id="postings-status" role="status" aria-live="polite">{message}</p>
                {state.error && <button type="button" onClick={() => setAttempt(value => value + 1)}>Try again</button>}
                <ul aria-label="Research postings" aria-busy={state.loading}>
                    {state.postings.map((posting, index) => <PostingCard key={posting.posting_id ?? posting.id ?? index} posting={posting} />)}
                </ul>
            </section>
            <footer><span className="footer-title">Research Opportunity Finder</span><span>CS 4750 · Student course project</span></footer>
        </main>
    </>;
}
