import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import App from './App.jsx';
import { applyToPosting, getPostings } from '../api.js';
import { saveSession } from './session.js';

vi.mock('../api.js', () => ({ applyToPosting: vi.fn(), getPostings: vi.fn(), getLab: vi.fn(), getLabs: vi.fn() }));

beforeEach(() => {
    saveSession({ user: { id: 42, role: 'student' }, token: 'test-session' });
    getPostings.mockResolvedValue([{ post_id: 9, title: 'Lab assistant', deadline: '2099-01-01' }]);
});

afterEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    history.replaceState(null, '', location.pathname);
});

async function submitResume() {
    render(<App />);
    const user = userEvent.setup();
    const preview = within(await screen.findByRole('article', { name: 'Posting preview' }));
    await user.click(await preview.findByRole('button', { name: 'Apply Now' }));
    await user.upload(preview.getByLabelText(/Resume/), new File(['%PDF-1.7'], 'resume.pdf', { type: 'application/pdf' }));
    await user.click(preview.getByRole('button', { name: 'Submit application' }));
    return preview;
}

test('submits a resume for the selected posting and confirms the application', async () => {
    applyToPosting.mockResolvedValue({ status: 'submitted' });
    const preview = await submitResume();
    expect(await preview.findByRole('status')).toHaveTextContent('Application submitted.');
    expect(applyToPosting).toHaveBeenCalledExactlyOnceWith(9, { resume: 'JVBERi0xLjc=' });
    expect(preview.queryByRole('button', { name: 'Apply Now' })).not.toBeInTheDocument();
});

test.each(['Posting is closed', 'Already applied to this posting'])('shows the server message: %s', async message => {
    applyToPosting.mockRejectedValue(new Error(message));
    const preview = await submitResume();
    expect(await preview.findByRole('alert')).toHaveTextContent(message);
});

test('shows the deadline restriction in the posting preview', async () => {
    getPostings.mockResolvedValue([{ post_id: 9, title: 'Old posting', deadline: '2000-01-01' }]);
    render(<App />);
    expect(await screen.findByText('Applications are closed for this posting.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Apply Now' })).not.toBeInTheDocument();
});

test('asks a student with an old session to sign in again', async () => {
    saveSession({ user: { id: 42, role: 'student' } });
    render(<App />);
    await userEvent.click(await screen.findByRole('button', { name: 'Apply Now' }));
    expect(screen.getByRole('link', { name: 'Sign in again' })).toHaveAttribute('href', '#login');
    expect(applyToPosting).not.toHaveBeenCalled();
});
