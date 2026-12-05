import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import App from './App.jsx';
import { getPosting, getPostings } from '../api.js';

vi.mock('../api.js', () => ({ getPosting: vi.fn(), getPostings: vi.fn(), getLab: vi.fn(), getLabs: vi.fn() }));
const posting = { post_id: 12, title: 'Research assistant', lab_id: 7, lab_name: 'Imaging Lab',
    owner_name: 'Professor Lee', description: 'Analyze images.', prerequisites: 'Python', post_status: 'active' };

beforeEach(() => {
    vi.resetAllMocks();
    getPostings.mockResolvedValue([posting]);
    getPosting.mockResolvedValue(posting);
});
afterEach(() => history.replaceState(null, '', location.pathname));

test('opens a shareable posting page from the selected preview and preserves filters', async () => {
    render(<App />);
    await screen.findByRole('heading', { name: posting.title });
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search', exact: true }), 'imaging');
    const link = screen.getByRole('link', { name: 'View posting details' });
    expect(link).toHaveAttribute('href', '#posting/12');
    await userEvent.click(link);
    expect(await screen.findByRole('heading', { level: 1, name: posting.title })).toBeInTheDocument();
    expect(getPosting).toHaveBeenCalledWith('12');
    expect(screen.getByRole('link', { name: 'Browse Postings', exact: true })).toHaveAttribute('aria-current', 'page');
    await userEvent.click(screen.getByRole('link', { name: '← Browse Postings' }));
    expect(await screen.findByRole('searchbox', { name: 'Search', exact: true })).toHaveValue('imaging');
});

test('loads a direct posting URL independently of the feed', async () => {
    history.replaceState(null, '', '#posting/12');
    getPostings.mockResolvedValue([]);
    render(<App />);
    expect(await screen.findByRole('heading', { level: 1, name: posting.title })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Imaging Lab' })).toHaveAttribute('href', '#lab/7');
    expect(screen.getByText('Professor Lee')).toBeInTheDocument();
    expect(screen.getByText('Analyze images.')).toBeInTheDocument();
    expect(screen.getByText('Python')).toBeInTheDocument();
});

test('shows loading on a direct link', () => {
    history.replaceState(null, '', '#posting/12');
    getPosting.mockReturnValue(new Promise(() => {}));
    render(<App />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading posting details');
});

test('shows the backend not-found message and recovers on retry', async () => {
    history.replaceState(null, '', '#posting/12');
    getPosting.mockRejectedValueOnce(new Error('Posting not found.')).mockResolvedValueOnce(posting);
    render(<App />);
    expect(await screen.findByText(/Posting not found/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { level: 1, name: posting.title })).toBeInTheDocument();
});

test.each([[null], [[]], [{ title: '' }]])('rejects malformed posting details: %j', async data => {
    history.replaceState(null, '', '#posting/12');
    getPosting.mockResolvedValue(data);
    render(<App />);
    expect(await screen.findByText(/unexpected posting format/)).toBeInTheDocument();
});

test('marks an inactive posting closed without offering an application action', async () => {
    history.replaceState(null, '', '#posting/12');
    getPosting.mockResolvedValue({ ...posting, post_status: 'inactive' });
    render(<App />);
    expect(await screen.findByText('Posting is closed')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /apply/i })).not.toBeInTheDocument();
});

test('does not invent a detail URL when a posting has no ID', async () => {
    getPostings.mockResolvedValue([{ title: 'Untitled opportunity' }]);
    render(<App />);
    await screen.findByRole('heading', { name: 'Untitled opportunity' });
    expect(screen.queryByRole('link', { name: 'View posting details' })).not.toBeInTheDocument();
});
