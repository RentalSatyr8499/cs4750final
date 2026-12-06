import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import App from './App.jsx';
import { createUser, getPostings, login } from '../api.js';
import { getSession, saveSession } from './session.js';

vi.mock('../api.js', () => ({ getLab: vi.fn(), getPostings: vi.fn(), login: vi.fn(), createUser: vi.fn() }));

afterEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    history.replaceState(null, '', location.pathname);
});

const user = { id: 5, email: 'ab1cd@virginia.edu', user_name: 'Alex', role: 'student' };

async function fillSignIn(email, password) {
    await userEvent.type(screen.getByLabelText('Email'), email);
    await userEvent.type(screen.getByLabelText('Password'), password);
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
}

test('shows only the sign-in page when signed out', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Browse Postings' })).not.toBeInTheDocument();
    expect(getPostings).not.toHaveBeenCalled();
});

test('signs in, remembers the session, and shows the board', async () => {
    login.mockResolvedValue({ user, token: 'abc' });
    getPostings.mockResolvedValue([{ title: 'Research assistant' }]);
    render(<App />);
    await fillSignIn('ab1cd@virginia.edu', 'secret-pass');
    expect(login).toHaveBeenCalledWith('ab1cd@virginia.edu', 'secret-pass');
    expect(await screen.findByRole('heading', { name: 'Research assistant' })).toBeInTheDocument();
    expect(screen.getByText('Alex')).toBeInTheDocument();
    expect(getSession()).toEqual({ user, token: 'abc' });
});

test('shows the backend error on bad credentials', async () => {
    login.mockRejectedValue(new Error('Invalid email or password.'));
    render(<App />);
    await fillSignIn('ab1cd@virginia.edu', 'wrong-pass');
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password.');
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
    expect(getSession()).toBeNull();
});

test('explains when the server cannot be reached', async () => {
    login.mockRejectedValue(new TypeError('Failed to fetch'));
    render(<App />);
    await fillSignIn('ab1cd@virginia.edu', 'secret-pass');
    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server');
});

test('sign up creates a student account and signs in', async () => {
    createUser.mockResolvedValue(user);
    login.mockResolvedValue({ user });
    getPostings.mockReturnValue(new Promise(() => {}));
    render(<App />);
    await userEvent.click(screen.getByRole('button', { name: 'Create an account' }));
    await userEvent.type(screen.getByLabelText('Name'), 'Alex');
    await userEvent.type(screen.getByLabelText('Email'), 'ab1cd@virginia.edu');
    await userEvent.type(screen.getByLabelText('Password'), 'secret-pass');
    await userEvent.type(screen.getByLabelText('Confirm password'), 'secret-pass');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(createUser).toHaveBeenCalledWith({
        email: 'ab1cd@virginia.edu', password: 'secret-pass', user_name: 'Alex', role: 'student'
    });
    expect(await screen.findByRole('button', { name: 'Sign out' })).toBeInTheDocument();
});

test('sign up rejects mismatched or short passwords without calling the API', async () => {
    render(<App />);
    await userEvent.click(screen.getByRole('button', { name: 'Create an account' }));
    await userEvent.type(screen.getByLabelText('Email'), 'ab1cd@virginia.edu');
    await userEvent.type(screen.getByLabelText('Password'), 'secret-pass');
    await userEvent.type(screen.getByLabelText('Confirm password'), 'other-pass');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Passwords do not match.');
    expect(createUser).not.toHaveBeenCalled();
});

test('sign out clears the session and returns to sign in', async () => {
    saveSession({ user });
    getPostings.mockReturnValue(new Promise(() => {}));
    render(<App />);
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(getSession()).toBeNull();
});
