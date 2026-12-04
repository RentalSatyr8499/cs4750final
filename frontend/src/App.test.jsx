import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import App from './App.jsx';
import { getPostings } from '../api.js';

vi.mock('../api.js', () => ({ getPostings: vi.fn() }));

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
