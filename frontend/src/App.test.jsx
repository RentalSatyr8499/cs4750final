import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import App from './App.jsx';
import { createPosting, getApplicantProfile, getApplicationResume, getFaculty, getFacultyPostings, getLab, getMyApplications, getOwnStudentProfile, getPostingApplications, getPostings, getSavedPostings, login, savePosting, unsavePosting, updateOwnStudentProfile } from '../api.js';
import { saveSession } from './session.js';

vi.mock('../api.js', () => ({
    createPosting: vi.fn(), getApplicantProfile: vi.fn(), getOwnFacultyProfile: vi.fn(), updateOwnFacultyProfile: vi.fn(), getApplicationResume: vi.fn(), getFaculty: vi.fn(), getFacultyPostings: vi.fn(),
    getLab: vi.fn(), getPosting: vi.fn(), getOwnStudentProfile: vi.fn(), getPostingApplications: vi.fn(),
    getPostings: vi.fn(), getMyApplications: vi.fn(), getSavedPostings: vi.fn(), savePosting: vi.fn(), unsavePosting: vi.fn(), login: vi.fn(), updateOwnStudentProfile: vi.fn(), createUser: vi.fn(),
}));

beforeEach(() => saveSession({ user: { id: 1, email: 'student@virginia.edu', user_name: 'Test Student', role: 'student' } }));
afterEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    history.replaceState(null, '', location.pathname);
});

test('opens the login link with a saved session and returns to browsing after sign-in', async () => {
    history.replaceState(null, '', '#login');
    const email = 'other@virginia.edu';
    const password = 'TestPassword123!';
    login.mockResolvedValueOnce({ user: { id: 2, email } });
    getPostings.mockResolvedValue([]);
    render(<App />);

    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(getPostings).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText('Email'), email);
    await userEvent.type(screen.getByLabelText('Password'), password);
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText(/No postings found/)).toBeInTheDocument();
    expect(login).toHaveBeenCalledWith(email, password);
    expect(location.hash).toBe('#browse');
});

test('shows loading while the request is pending', () => {
    getPostings.mockReturnValue(new Promise(() => {}));
    render(<App />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading postings');
    expect(screen.getByRole('list')).toHaveAttribute('aria-busy', 'true');
});

test('renders postings safely and counts results', async () => {
    getPostings.mockResolvedValue([{ title: '<img src=x onerror=alert(1)>', description: 'Explore machine learning.' }]);
    const { container } = render(<App />);
    expect(await screen.findByRole('heading', { name: '<img src=x onerror=alert(1)>' })).toBeInTheDocument();
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('Explore machine learning.')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('1 opportunity');
});

test('shows an empty state', async () => {
    getPostings.mockResolvedValue([]);
    render(<App />);
    expect(await screen.findByText(/No postings found/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
});

test.each([{ postings: [] }, [null], [{ description: 'Missing title' }]])('rejects malformed data: %j', async data => {
    getPostings.mockResolvedValue(data);
    render(<App />);
    expect(await screen.findByText(/unexpected postings format/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
});

test('explains connection failures and recovers on retry', async () => {
    getPostings.mockRejectedValueOnce(new TypeError('Failed to fetch'))
        .mockResolvedValueOnce([{ title: 'Research assistant' }]);
    render(<App />);
    expect(await screen.findByText(/Cannot connect to the postings service/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Research assistant' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
});

test('preserves backend errors', async () => {
    getPostings.mockRejectedValue(new Error('Posting is closed'));
    render(<App />);
    expect(await screen.findByText(/Posting is closed/)).toBeInTheDocument();
});

test('identifies the app by its course project name', () => {
    getPostings.mockReturnValue(new Promise(() => {}));
    render(<App />);
    expect(screen.getByText('CS 4750 Research Opportunity Finder Project')).toBeInTheDocument();
    expect(screen.queryByText('Research Connect')).not.toBeInTheDocument();
});

test('provides a keyboard shortcut past the masthead to the main content', () => {
    getPostings.mockReturnValue(new Promise(() => {}));
    render(<App />);
    expect(screen.getByRole('link', { name: 'Skip to main content' })).toHaveAttribute('href', '#main-content');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content');
});

test('filters live postings and keeps the selected preview in sync', async () => {
    getPostings.mockResolvedValue([
        { id: 1, title: 'Research assistant', department: 'Computer Science' },
        { id: 2, title: 'Data assistant', department: 'Data Science', description: 'Audit clinical datasets.' }
    ]);
    render(<App />);
    await screen.findByRole('heading', { name: 'Research assistant' });
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Department' }), 'Data Science');
    expect(screen.getByRole('status')).toHaveTextContent('1 opportunity');
    expect(screen.getByRole('heading', { name: 'Data assistant' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Research assistant' })).not.toBeInTheDocument();
});


test('filters postings by faculty member', async () => {
    getPostings.mockResolvedValue([
        { id: 1, title: 'Vision research', owner_name: 'Alex Rivera' },
        { id: 2, title: 'Data research', owner_name: 'Sam Lee' },
        { id: 3, title: 'Robotics research', owner_name: 'Alex Rivera' }
    ]);
    render(<App />);
    await screen.findByRole('heading', { name: 'Vision research' });
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Faculty member' }), 'Sam Lee');
    expect(screen.getByRole('status')).toHaveTextContent('1 opportunity');
    expect(screen.getByRole('heading', { name: 'Data research' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Vision research' })).not.toBeInTheDocument();
});

test('loads linked lab details from the API and keeps the posting filter', async () => {
    getPostings.mockResolvedValue([
        { id: 1, title: 'Research assistant', lab_id: 7, lab_name: 'Imaging Lab' },
        { id: 2, title: 'Data assistant' }
    ]);
    getLab.mockResolvedValue({ name: 'Imaging Lab', location: 'Rice Hall', website: 'javascript:alert(1)' });
    render(<App />);
    await screen.findByRole('link', { name: 'Imaging Lab' });
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search', exact: true }), 'imaging');
    await userEvent.click(screen.getByRole('link', { name: 'Imaging Lab' }));
    expect(await screen.findByRole('heading', { name: 'Imaging Lab' })).toBeInTheDocument();
    expect(getLab).toHaveBeenCalledWith('7');
    expect(screen.queryByRole('link', { name: 'Visit Lab Website' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: '← Browse Postings' }));
    expect(await screen.findByRole('searchbox', { name: 'Search', exact: true })).toHaveValue('imaging');
});

test('opens the posting owner profile and links to affiliated labs', async () => {
    getPostings.mockResolvedValue([{ title: 'Research assistant', user_id: 7, owner_name: 'Alex Rivera' }]);
    getFaculty.mockResolvedValue({
        name: 'Alex Rivera',
        departments: ['Electrical Engineering'],
        labs: [{ id: 12, name: 'Vision Lab', topic: 'Computer vision' }],
        latest_publication: { title: 'Imaging in motion', year: 2025, doi: 'https://doi.org/10.1234/imaging' }
    });
    render(<App />);

    await userEvent.click(await screen.findByRole('link', { name: 'Alex Rivera' }));
    expect(await screen.findByRole('heading', { name: 'Alex Rivera' })).toBeInTheDocument();
    expect(getFaculty).toHaveBeenCalledWith('7');
    expect(screen.getByText('Electrical Engineering')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Imaging in motion' })).toHaveAttribute('href', 'https://doi.org/10.1234/imaging');
    expect(screen.getByText('(2025)')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Vision Lab' })).toHaveAttribute('href', '#lab/12');
    expect(screen.getByText('Computer vision')).toBeInTheDocument();
});

test('faculty can publish a posting and see it in the refreshed feed', async () => {
    saveSession({ user: { email: 'faculty@virginia.edu', role: 'faculty' } });
    getPostings.mockResolvedValueOnce([]).mockResolvedValue([{ title: 'Vision research' }]);
    createPosting.mockResolvedValue({ id: 1 });
    render(<App />);

    await userEvent.click(screen.getByRole('link', { name: 'Create Posting' }));
    const form = within(await screen.findByRole('form', { name: 'Create posting' }));
    await userEvent.type(form.getByLabelText('Title'), 'Vision research');
    await userEvent.type(form.getByLabelText('Description'), 'Study computer vision');
    await userEvent.type(form.getByLabelText('Term'), 'Fall 2099');
    await userEvent.selectOptions(form.getByLabelText('Compensation'), 'paid');
    await userEvent.type(form.getByLabelText('Weekly hours'), '10');
    await userEvent.type(form.getByLabelText('Deadline'), '2099-10-01');
    await userEvent.type(form.getByLabelText('Confirm password'), 'test-password');
    await userEvent.click(form.getByRole('button', { name: 'Publish Posting' }));

    expect(await screen.findByRole('heading', { name: 'Vision research' })).toBeInTheDocument();
    expect(createPosting).toHaveBeenCalledWith(expect.objectContaining({
        title: 'Vision research', weekly_hours: 10, email: 'faculty@virginia.edu', password: 'test-password',
    }));
});

test('students cannot open the create posting form from a direct link', async () => {
    history.replaceState(null, '', '#create-posting');
    getPostings.mockResolvedValue([]);
    render(<App />);

    expect(await screen.findByText('Only faculty can create postings.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Publish Posting' })).not.toBeInTheDocument();
});

test('opens and updates the signed-in student profile', async () => {
    getPostings.mockResolvedValue([]);
    getOwnStudentProfile.mockResolvedValue({ major: 'Math', skills: ['Java'] });
    updateOwnStudentProfile.mockResolvedValue({ major: 'Computer Science', skills: ['Python'] });
    render(<App />);

    await userEvent.click(screen.getByRole('link', { name: 'My Profile' }));
    await userEvent.type(await screen.findByLabelText('Confirm password'), 'test-password');
    await userEvent.click(screen.getByRole('button', { name: 'Open Profile' }));
    const major = await screen.findByLabelText('Major');
    expect(major).toHaveValue('Math');
    await userEvent.clear(major);
    await userEvent.type(major, 'Computer Science');
    await userEvent.click(screen.getByRole('button', { name: 'Remove Java' }));
    await userEvent.type(screen.getByLabelText('Add a skill'), 'Python');
    await userEvent.click(screen.getByRole('button', { name: 'Add Skill' }));
    await userEvent.type(screen.getByLabelText('Confirm password'), 'test-password');
    await userEvent.click(screen.getByRole('button', { name: 'Save Profile' }));

    expect(await screen.findByText('Profile saved.')).toBeInTheDocument();
    expect(updateOwnStudentProfile).toHaveBeenCalledWith(
        { email: 'student@virginia.edu', password: 'test-password' },
        expect.objectContaining({ major: 'Computer Science', skills: ['Python'] }),
    );
});

test('faculty cannot open the student profile from a direct link', async () => {
    saveSession({ user: { id: 2, role: 'faculty' } });
    history.replaceState(null, '', '#student-profile');
    getPostings.mockResolvedValue([]);
    render(<App />);

    expect(screen.getByRole('alert')).toHaveTextContent('Student accounts only.');
    expect(getOwnStudentProfile).not.toHaveBeenCalled();
});


test('faculty can review applicants and download submitted resumes from My Postings', async () => {
    saveSession({ user: { id: 7, email: 'faculty@virginia.edu', role: 'faculty' } });
    getPostings.mockResolvedValue([]);
    getFacultyPostings.mockResolvedValue([{
        post_id: 9, title: 'Vision research', term: 'Spring 2027', applicant_count: 1
    }]);
    getPostingApplications.mockResolvedValue([{
        user_id: 42, user_name: 'Taylor Student', email: 'student@virginia.edu',
        major: 'Computer Science', year: 3, application_timestamp: '2026-12-05T12:00:00'
    }]);
    getApplicationResume.mockResolvedValue({ resume: 'JVBERi0xLjc=' });
    render(<App />);

    await userEvent.click(screen.getByRole('link', { name: 'My Postings' }));
    expect(await screen.findByRole('heading', { name: 'Vision research' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'View applicants (1)' }));
    getApplicantProfile.mockResolvedValue({
        user_id: 42, user_name: 'Taylor Student', email: 'student@virginia.edu',
        major: 'Computer Science', year: 3, skills: ['Python'], availability: 10
    });
    await userEvent.click(await screen.findByRole('link', { name: 'Taylor Student' }));
    expect(await screen.findByRole('heading', { name: 'Taylor Student' })).toBeInTheDocument();
    expect(await screen.findByText('Python')).toBeInTheDocument();
    expect(getApplicantProfile).toHaveBeenCalledWith('9', '42');
    await userEvent.click(screen.getByRole('link', { name: 'Back to My Postings' }));
    await userEvent.click(await screen.findByRole('button', { name: 'View applicants (1)' }));
    await userEvent.click(screen.getByRole('button', { name: 'View resume' }));
    const download = await screen.findByRole('link', { name: 'Download resume' });
    expect(download).toHaveAttribute('href', 'data:application/pdf;base64,JVBERi0xLjc=');
    expect(download).toHaveAttribute('download', 'resume-42.pdf');
    expect(getPostingApplications).toHaveBeenCalledWith(9);
    expect(getApplicationResume).toHaveBeenCalledWith(9, 42);
});


test('students can view and remove saved postings', async () => {
    history.replaceState(null, '', '#saved-postings');
    getSavedPostings.mockResolvedValue([{
        post_id: 12, title: 'Vision research', term: 'Spring 2027',
        compensation: 'paid', deadline: '2027-01-15', description: 'Study computer vision.'
    }]);
    unsavePosting.mockResolvedValue({ post_id: 12, saved: false });
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Saved Postings' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Vision research' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(unsavePosting).toHaveBeenCalledWith(12);
    expect(await screen.findByText(/haven't saved any postings yet/)).toBeInTheDocument();
});

test('students can save a posting from the browse preview', async () => {
    saveSession({ user: { id: 1, role: 'student' }, token: 'student-token' });
    getPostings.mockResolvedValue([{ post_id: 8, title: 'Robotics research' }]);
    getMyApplications.mockResolvedValue([]);
    getSavedPostings.mockResolvedValue([]);
    savePosting.mockResolvedValue({ post_id: 8, saved: true });
    render(<App />);

    await userEvent.click(await screen.findByRole('button', { name: 'Save Posting' }));
    expect(savePosting).toHaveBeenCalledWith(8);
    expect(await screen.findByRole('button', { name: 'Remove from Saved' })).toBeInTheDocument();
});
