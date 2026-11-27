'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { getSession, clearSession, getActiveBook, setActiveBook, type ActiveBook } from '@/lib/auth/session';
import { RoleGate } from '@/components/shared/RoleGate';
import { cn } from '@/lib/utils';
import { telemetry } from '@/lib/telemetry/tracker';
import {
    LayoutDashboard, Users, Landmark, Gem, CreditCard, Package,
    LockKeyhole, FileText, Settings, ChevronRight, ChevronLeft, LogOut, User,
    HardDrive, Usb,
} from 'lucide-react';

interface SidebarContextValue {
    open: boolean;
    setOpen: React.Dispatch<React.SetStateAction<boolean>>;
    toggleSidebar: () => void;
    state: 'expanded' | 'collapsed';
}

const SidebarContext = createContext<SidebarContextValue | null>(null);

export function useSidebar(): SidebarContextValue {
    const ctx = useContext(SidebarContext);
    if (!ctx) {
        throw new Error('useSidebar must be used within a SidebarProvider');
    }
    return ctx;
}

const SIDEBAR_STORAGE_KEY = 'gl_sidebar_open';

export function SidebarProvider({
    children,
    defaultOpen = true,
}: {
    children: React.ReactNode;
    defaultOpen?: boolean;
}) {
    const [open, setOpen] = useState<boolean>(defaultOpen);

    useEffect(() => {
        const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
        if (saved !== null) {
            setOpen(saved === 'true');
        }
    }, []);

    const toggleSidebar = useCallback(() => {
        setOpen((prev) => {
            const next = !prev;
            if (typeof window !== 'undefined') {
                window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
            }
            return next;
        });
    }, []);

    useEffect(() => {
        const handleKey = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'b') {
                e.preventDefault();
                toggleSidebar();
            }
        };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, [toggleSidebar]);

    return (
        <SidebarContext.Provider
            value={{
                open,
                setOpen,
                toggleSidebar,
                state: open ? 'expanded' : 'collapsed',
            }}
        >
            {children}
        </SidebarContext.Provider>
    );
}

export function SidebarTrigger({ className }: { className?: string }) {
    const { open, toggleSidebar } = useSidebar();
    return (
        <button
            type="button"
            onClick={toggleSidebar}
            title={open ? 'Collapse sidebar (Ctrl+B)' : 'Expand sidebar (Ctrl+B)'}
            aria-label={open ? 'Collapse sidebar' : 'Expand sidebar'}
            className={cn(
                'flex h-7 w-7 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-500 shadow-2xs transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800',
                className,
            )}
        >
            {open ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </button>
    );
}

interface NavItem {
    href: string;
    label: string;
    icon: React.ElementType;
    roles?: string[];
    children?: { href: string; label: string }[];
}

const NAV: NavItem[] = [
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    {
        href: '/customers',
        label: 'Customers',
        icon: Users,
        children: [
            { href: '/customers', label: 'Customer Directory' },
            { href: '/customers/new', label: 'Add Customer' },
        ],
    },
    {
        href: '/loans',
        label: 'Loans',
        icon: Landmark,
        children: [
            { href: '/loans/new', label: 'New Pledge' },
            { href: '/loans', label: 'All Loans' },
            { href: '/loans?status=ACTIVE', label: 'Active Loans' },
            { href: '/loans?status=OVERDUE', label: 'Overdue Loans' },
            { href: '/loans?status=CLOSED', label: 'Closed Loans' },
        ],
    },
    {
        href: '/jewellery',
        label: 'Jewellery',
        icon: Gem,
        roles: ['OWNER', 'MANAGER', 'APPRAISER'],
        children: [
            { href: '/jewellery', label: 'Jewellery Inventory' },
            { href: '/jewellery/appraisals', label: 'Appraisals' },
        ],
    },
    {
        href: '/payments',
        label: 'Payments',
        icon: CreditCard,
        roles: ['OWNER', 'MANAGER', 'CASHIER'],
        children: [
            { href: '/payments/new', label: 'Receive Payment' },
            { href: '/payments', label: "Today's Payments" },
        ],
    },
    {
        href: '/packets',
        label: 'Packets',
        icon: Package,
        children: [
            { href: '/packets', label: 'All Packets' },
        ],
    },
    {
        href: '/closures',
        label: 'Closures',
        icon: LockKeyhole,
        roles: ['OWNER', 'MANAGER', 'CASHIER'],
        children: [
            { href: '/closures/form9', label: 'Form No. 9 Return Receipt' },
            { href: '/closures', label: 'Pending Closures' },
        ],
    },
    {
        href: '/reports',
        label: 'Reports & Registers',
        icon: FileText,
        roles: ['OWNER', 'MANAGER'],
        children: [
            { href: '/reports', label: 'All Reports & Audits' },
            { href: '/reports/registers?register=audit', label: 'Activity Log' },
            { href: '/reports?tab=form7_rokad', label: 'Cash Book (Form 7)' },
            { href: '/reports?tab=form13_bhandwal', label: 'Capital Register (Form 13)' },
        ],
    },
    { href: '/settings', label: 'Settings', icon: Settings, roles: ['OWNER'] },
];

export function SidebarLink({ item }: { item: NavItem }) {
    const { open: sidebarOpen } = useSidebar();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const isParentActive =
        pathname === item.href ||
        (item.children?.some((c) => {
            const cPath = c.href.split('?')[0];
            return pathname === cPath || pathname.startsWith(cPath + '/');
        }) ?? false);
    const [submenuOpen, setSubmenuOpen] = useState(isParentActive);

    useEffect(() => {
        if (isParentActive) {
            setSubmenuOpen(true);
        }
    }, [isParentActive]);

    // When collapsed to 60px icons, render a direct link so one click navigates.
    if (!sidebarOpen || !item.children) {
        return (
            <Link
                href={item.href}
                title={!sidebarOpen ? item.label : undefined}
                className={cn(
                    'flex items-center rounded-lg text-sm font-medium transition-colors',
                    sidebarOpen ? 'gap-3 px-3 py-2' : 'justify-center px-0 py-2.5',
                    isParentActive
                        ? 'bg-amber-50 text-amber-800 font-semibold'
                        : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900',
                )}
            >
                <item.icon className="w-4 h-4 flex-shrink-0" />
                {sidebarOpen && <span className="truncate">{item.label}</span>}
            </Link>
        );
    }

    return (
        <div>
            <button
                type="button"
                onClick={() => setSubmenuOpen((v) => !v)}
                className={cn(
                    'w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
                    isParentActive
                        ? 'bg-amber-50 text-amber-800 font-semibold'
                        : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900',
                )}
            >
                <item.icon className="w-4 h-4 flex-shrink-0" />
                <span className="flex-1 text-left truncate">{item.label}</span>
                <ChevronRight className={cn('w-3.5 h-3.5 transition-transform duration-200', submenuOpen ? 'rotate-90' : '')} />
            </button>
            {submenuOpen && (
                <div className="ml-7 mt-0.5 space-y-0.5">
                    {item.children.map((child) => {
                        const [childPath, childQuery] = child.href.split('?');
                        const isSamePath = pathname === childPath;
                        let isChildActive = false;

                        if (isSamePath) {
                            if (childQuery) {
                                const childParams = new URLSearchParams(childQuery);
                                let allMatch = true;
                                childParams.forEach((val, key) => {
                                    if (searchParams.get(key) !== val) allMatch = false;
                                });
                                isChildActive = allMatch;
                            } else {
                                if (child.href === '/loans') {
                                    isChildActive = !searchParams.get('status');
                                } else {
                                    isChildActive = pathname === child.href;
                                }
                            }
                        }

                        return (
                            <Link
                                key={child.href}
                                href={child.href}
                                className={cn(
                                    'block px-3 py-1.5 rounded-lg text-sm transition-colors truncate',
                                    isChildActive
                                        ? 'text-amber-800 font-semibold bg-amber-100/70 shadow-2xs'
                                        : 'text-gray-500 hover:text-gray-900 hover:bg-gray-50',
                                )}
                            >
                                {child.label}
                            </Link>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

export function Sidebar() {
    const existing = useContext(SidebarContext);
    if (existing) {
        return <SidebarInner />;
    }
    return (
        <SidebarProvider>
            <SidebarInner />
        </SidebarProvider>
    );
}

function SidebarInner() {
    const { open } = useSidebar();
    const router = useRouter();
    const pathname = usePathname();
    const session = getSession();
    const [book, setBook] = useState<ActiveBook>('book1');

    useEffect(() => {
        setBook(getActiveBook());
        telemetry.track('PAGE_VIEW', { path: pathname });

        const handleKey = (e: KeyboardEvent) => {
            if (e.ctrlKey && e.shiftKey && (e.key === 'B' || e.key === 'b')) {
                e.preventDefault();
                const current = getActiveBook();
                const next = current === 'book1' ? 'book2' : 'book1';
                setActiveBook(next);
                setBook(next);
                telemetry.track('CLICK', { action: 'HOTKEY_SWITCH_BOOK', to: next });
                window.location.assign('/dashboard');
            }
        };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, [pathname]);

    function toggleBook() {
        const next = book === 'book1' ? 'book2' : 'book1';
        setActiveBook(next);
        setBook(next);
        telemetry.track('CLICK', { action: 'CLICK_SWITCH_BOOK', to: next });
        window.location.assign('/dashboard');
    }

    function handleLogout() {
        clearSession();
        router.push('/login');
    }

    return (
        <aside
            data-state={open ? 'expanded' : 'collapsed'}
            className={cn(
                'relative flex flex-col min-h-screen shrink-0 bg-white border-r border-gray-200 transition-[width] duration-200 ease-in-out overflow-x-hidden',
                open ? 'w-[220px]' : 'w-[60px]',
            )}
        >
            {/* Logo & Explicit Toggle Button */}
            <div className={cn('flex items-center h-14 border-b border-gray-200 shrink-0', open ? 'justify-between px-3' : 'justify-center px-1.5')}>
                {open ? (
                    <>
                        <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-lg bg-amber-500 flex items-center justify-center flex-shrink-0">
                                <Gem className="w-4 h-4 text-white" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-sm font-bold text-gray-900 truncate">Radhika Jewellers</p>
                                <p className="text-[11px] text-gray-500 truncate">Gold Loan ERP</p>
                            </div>
                        </div>
                        <SidebarTrigger />
                    </>
                ) : (
                    <SidebarTrigger />
                )}
            </div>

            {/* Book Switcher Badge */}
            <div className={cn('pt-2.5 pb-1 shrink-0', open ? 'px-2.5' : 'px-1.5')}>
                <button
                    type="button"
                    onClick={toggleBook}
                    title={book === 'book1' ? 'Active: VARMA · PC (Ctrl+Shift+B to switch)' : 'Active: xyz · Pendrive (Ctrl+Shift+B to switch)'}
                    className={cn(
                        'w-full flex items-center rounded-xl text-xs font-semibold transition-all border shadow-xs',
                        open ? 'justify-between px-2.5 py-2' : 'justify-center px-0 py-2',
                        book === 'book1'
                            ? 'bg-blue-50/80 border-blue-200 text-blue-800 hover:bg-blue-100'
                            : 'bg-emerald-50/80 border-emerald-200 text-emerald-800 hover:bg-emerald-100',
                    )}
                >
                    <div className="flex items-center gap-2 min-w-0">
                        {book === 'book1' ? (
                            <HardDrive className="w-4 h-4 text-blue-600 shrink-0" />
                        ) : (
                            <Usb className="w-4 h-4 text-emerald-600 shrink-0" />
                        )}
                        {open && <span className="truncate">{book === 'book1' ? 'VARMA · PC' : 'xyz · Pendrive'}</span>}
                    </div>
                    {open && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/80 border border-current opacity-70 shrink-0 ml-1">
                            Ctrl+⇧+B
                        </span>
                    )}
                </button>
            </div>

            {/* Nav */}
            <nav className={cn('flex-1 overflow-y-auto py-3 space-y-1 custom-scrollbar', open ? 'px-2.5' : 'px-1.5')}>
                {NAV.map((item) => {
                    const el = <SidebarLink key={item.href} item={item} />;
                    if (item.roles) {
                        return (
                            <RoleGate key={item.href} roles={item.roles as any}>
                                {el}
                            </RoleGate>
                        );
                    }
                    return el;
                })}
            </nav>

            {/* Cloud Vault & Sync Indicator */}
            <div
                title="Cloud Vault Protected · WAL 60s"
                className={cn(
                    'py-2 border-t border-gray-100 bg-gray-50/50 flex items-center text-[11px] shrink-0',
                    open ? 'justify-between px-3' : 'justify-center px-1',
                )}
            >
                <div className="flex items-center gap-1.5 text-emerald-700 font-medium">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                    {open && <span className="truncate">Cloud Vault Protected</span>}
                </div>
                {open && <span className="text-[10px] text-gray-400 font-mono shrink-0">WAL 60s</span>}
            </div>

            {/* User footer */}
            <div className={cn('border-t border-gray-200 py-2.5 shrink-0', open ? 'px-2.5' : 'px-1.5')}>
                <div className={cn('flex items-center', open ? 'gap-2.5 px-1.5 py-1' : 'flex-col gap-2 py-1')}>
                    <div
                        title={open ? undefined : `${session?.user.name ?? 'Owner'} (${session?.user.role ?? 'OWNER'})`}
                        className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center flex-shrink-0"
                    >
                        <User className="w-4 h-4 text-gray-500" />
                    </div>
                    {open && (
                        <div className="flex-1 min-w-0" suppressHydrationWarning>
                            <p className="text-sm font-medium text-gray-900 truncate" suppressHydrationWarning>
                                {session?.user.name ?? 'Owner'}
                            </p>
                            <p className="text-xs text-gray-500" suppressHydrationWarning>
                                {session?.user.role}
                            </p>
                        </div>
                    )}
                    <button
                        type="button"
                        onClick={handleLogout}
                        title="Sign out"
                        className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
                    >
                        <LogOut className="w-4 h-4" />
                    </button>
                </div>
            </div>
        </aside>
    );
}
