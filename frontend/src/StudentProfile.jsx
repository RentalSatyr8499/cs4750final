import { useEffect, useState } from 'react';
import { getApplicantProfile, getOwnStudentProfile, updateOwnStudentProfile } from '../api.js';
import Loading from './Loading.jsx';

const fields = [
    ['degree_level', 'Degree level', 'select'],
    ['year', 'Year', 'number', { min: 1, step: 1 }],
    ['major', 'Major', 'text', { maxLength: 100 }],
    ['gpa', 'GPA', 'number', { min: 0, max: 4, step: '0.01' }],
    ['weekly_availability', 'Weekly availability (hours)', 'number', { min: 1, max: 168, step: 1 }],
];

export default function StudentProfile() {
    const [profile, setProfile] = useState(null);
    const [skills, setSkills] = useState([]);
    const [skill, setSkill] = useState('');
    const [pending, setPending] = useState(true);
    const [error, setError] = useState('');
    const [saved, setSaved] = useState(false);

    useEffect(() => {
        let active = true;
        async function load() {
            try {
                const next = await getOwnStudentProfile();
                if (active) {
                    setProfile(next);
                    setSkills(next.skills ?? []);
                }
            } catch (error) {
                if (active) setError(error.message);
            } finally {
                if (active) setPending(false);
            }
        }
        load();
        return () => { active = false; };
    }, []);

    function addSkill() {
        const name = skill.trim();
        if (name && !skills.some(value => value.toLowerCase() === name.toLowerCase())) {
            setSkills(previous => [...previous, name]);
            setSaved(false);
        }
        setSkill('');
    }

    async function submit(event) {
        event.preventDefault();
        if (pending || !profile) return;
        const values = Object.fromEntries(new FormData(event.currentTarget));
        setError('');
        setSaved(false);
        setPending(true);
        try {
            const next = await updateOwnStudentProfile({
                ...values,
                ...Object.fromEntries(fields.filter(([, , type]) => type === 'number')
                    .map(([key]) => [key, values[key] === '' ? null : Number(values[key])])),
                degree_level: values.degree_level || null,
                skills,
            });
            setProfile(next);
            setSkills(next.skills ?? []);
            setSaved(true);
        } catch (error) {
            setError(error.message);
        } finally {
            setPending(false);
        }
    }

    return <section className="student-profile">
        <header className="page-header"><h1>Student Profile</h1></header>
        {pending && !profile && <Loading label="Loading profile" />}
        {error && <p className="auth-error" role="alert">{error}</p>}
        {profile && <form className="surface auth-form" aria-label="Student profile"
            onSubmit={submit} onChange={() => setSaved(false)}>
            {fields.map(([key, label, type, options]) => <label key={key}>{label}
                {type === 'select' ? <select name={key} defaultValue={profile[key] ?? ''}>
                    <option value="">Select degree level</option>
                    <option value="undergraduate">Undergraduate</option>
                    <option value="graduate">Graduate</option>
                </select> : <input name={key} type={type} defaultValue={profile[key] ?? ''} {...options} />}
                {key === 'year' && <small className="field-help">Enter a positive whole number.</small>}
                {key === 'gpa' && <small className="field-help">Enter a value from 0.00 to 4.00.</small>}
                {key === 'weekly_availability' && <small className="field-help">Enter 1–168 hours per week.</small>}
                {key === 'major' && <small className="field-help">Maximum 100 characters.</small>}
            </label>)}
            <label>Bio<textarea name="bio" rows="4" defaultValue={profile.bio ?? ''} /></label>
            <fieldset className="profile-skills">
                <legend>Skills</legend>
                {skills.length > 0 && <ul>{skills.map(name => <li key={name}>
                    {name} <button type="button" className="text-button" aria-label={'Remove ' + name}
                        onClick={() => {
                            setSkills(previous => previous.filter(value => value !== name));
                            setSaved(false);
                        }}>Remove</button>
                </li>)}</ul>}
                <label>Add a skill<input maxLength="50" value={skill} onChange={event => setSkill(event.target.value)}
                    onKeyDown={event => {
                        if (event.key === 'Enter') {
                            event.preventDefault();
                            addSkill();
                        }
                    }} /></label>
                <button type="button" className="button" onClick={addSkill}>Add Skill</button>
            </fieldset>
            {saved && <p role="status">Profile saved.</p>}
            <button type="submit" className="button primary" disabled={pending}>
                {pending ? 'Please wait...' : 'Save Profile'}
            </button>
        </form>}
    </section>;
}


export function ApplicantProfile({ postingId, studentId }) {
    const [profile, setProfile] = useState(null);
    const [error, setError] = useState('');
    const [pending, setPending] = useState(true);

    useEffect(() => {
        let active = true;
        getApplicantProfile(postingId, studentId).then(data => {
            if (active) setProfile(data);
        }).catch(failure => {
            if (active) setError(failure.message || 'Unable to load applicant profile.');
        }).finally(() => {
            if (active) setPending(false);
        });
        return () => { active = false; };
    }, [postingId, studentId]);

    return <section className="student-profile">
        <div className="back-links"><a href="#my-postings">← Back to My Postings</a></div>
        <header className="page-header">
            <h1>{profile?.user_name || 'Student Profile'}</h1>
            <p>Applicant profile</p>
        </header>
        {pending && <Loading label="Loading student profile" />}
        {error && <p className="auth-error" role="alert">{error}</p>}
        {profile && <article className="surface auth-form applicant-profile">
            <dl>
                {[
                    ['Email', profile.email],
                    ['Degree level', profile.degree_level],
                    ['Year', profile.year],
                    ['Major', profile.major],
                    ['GPA', profile.gpa],
                    ['Weekly availability', profile.availability == null ? null : profile.availability + ' hours'],
                ].filter(([, value]) => value !== null && value !== undefined && value !== '').map(([label, value]) =>
                    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
                )}
            </dl>
            {profile.bio && <section><h2>About</h2><p>{profile.bio}</p></section>}
            <section><h2>Skills</h2>
                {profile.skills?.length
                    ? <ul>{profile.skills.map(skill => <li key={skill}>{skill}</li>)}</ul>
                    : <p>No skills listed.</p>}
            </section>
        </article>}
    </section>;
}
