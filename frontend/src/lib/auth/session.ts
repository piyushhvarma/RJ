export type UserRole = 'OWNER' | 'MANAGER' | 'APPRAISER' | 'CASHIER' | 'STAFF';

export interface SessionUser {
    id: string;
    employeeCode: string;
    name: string;
    role: UserRole;
}

export interface Session {
    user: SessionUser;
}

const SESSION_KEY = 'gl_session';

export function setSession(session: Session): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function getSession(): Session | null {
    if (typeof window === 'undefined') return null;
    try {
        const raw = localStorage.getItem(SESSION_KEY);
        if (!raw) return null;
        const session = JSON.parse(raw);
        if (!session.user || 'accessToken' in session) {
            localStorage.removeItem(SESSION_KEY);
            return null;
        }
        return { user: session.user };
    } catch {
        return null;
    }
}

export async function clearSession(): Promise<void> {
    if (typeof window === 'undefined') return;
    const res = await fetch('/api/erp/auth/logout', { method: 'POST' });
    if (!res.ok) throw new Error('Sign-out failed. Please try again.');
    localStorage.removeItem(SESSION_KEY);
}

export function getRole(): UserRole | null {
    return getSession()?.user.role ?? null;
}

export function hasRole(roles: UserRole[]): boolean {
    const role = getRole();
    if (!role) return false;
    return roles.includes(role);
}

export type ActiveBook = 'book1' | 'book2';
const BOOK_KEY = 'gl_active_book';

export function getActiveBook(): ActiveBook {
    if (typeof window === 'undefined') return 'book1';
    return (sessionStorage.getItem(BOOK_KEY) as ActiveBook) || 'book1';
}

export function setActiveBook(book: ActiveBook): void {
    if (typeof window === 'undefined') return;
    sessionStorage.setItem(BOOK_KEY, book);
    window.dispatchEvent(new CustomEvent('book_changed', { detail: book }));
}
