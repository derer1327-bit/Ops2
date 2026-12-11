import {Menu, X} from 'lucide-react';
import {AnimatePresence, motion, useScroll, useSpring} from 'motion/react';
import {useState, type ReactNode} from 'react';
import {OPSLY_EASE, PageTransition} from '../../components/MotionPrimitives';
import type {AppRoute, PublicPageSlug} from '../../lib/router';
import {PUBLIC_NAV_PAGES} from './marketingData';

interface PublicShellProps {
  currentPage: PublicPageSlug;
  onNavigate: (route: AppRoute) => void;
  children: ReactNode;
}

export function PublicShell({currentPage, onNavigate, children}: PublicShellProps) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const {scrollYProgress} = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 32,
    restDelta: 0.001,
  });

  function go(e: React.MouseEvent, route: AppRoute) {
    e.preventDefault();
    setMobileNavOpen(false);
    onNavigate(route);
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9] text-slate-950">
      {/* Top Bar Contract: strictly 3 zones — [Brand] — [Links] — [Sign In] */}
      <header className="sticky top-0 z-30 bg-white/88 backdrop-blur-xl border-b border-slate-200/80">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="/"
            onClick={(e) => go(e, {area: 'public', page: 'home'})}
            className="font-display text-lg font-extrabold tracking-tight text-[#0B1120] whitespace-nowrap shrink-0 inline-flex items-center gap-2.5"
          >
            <img
              src="/assets/aistudio/opslydesk-logo_4b82d315.png"
              alt="OpslyDesk logo"
              referrerPolicy="no-referrer"
              className="w-7 h-7 object-contain shrink-0"
            />
            <span>OpslyDesk</span>
          </a>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-600"
          >
            {PUBLIC_NAV_PAGES.map((item) => {
              const active = currentPage === item.page;
              return (
                <a
                  key={item.page}
                  href={item.href}
                  onClick={(e) => go(e, {area: 'public', page: item.page})}
                  className={`relative whitespace-nowrap shrink-0 py-1.5 transition-colors ${
                    active ? 'text-[#0B1120] font-semibold' : 'hover:text-[#0B1120]'
                  }`}
                >
                  <span>{item.label}</span>
                  {active && (
                    <motion.span
                      layoutId="public-nav-underline"
                      transition={{type: 'spring', stiffness: 460, damping: 36}}
                      className="absolute inset-x-0 -bottom-[2px] h-[2px] bg-blue-700"
                      aria-hidden="true"
                    />
                  )}
                </a>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              className="md:hidden p-2 text-slate-600 hover:text-slate-950 rounded-md cursor-pointer"
              aria-label="Toggle site menu"
            >
              {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => onNavigate({area: 'auth', mode: 'login'})}
              className="ops-btn-dark px-4 py-2"
            >
              Sign In
            </button>
          </div>
        </div>

        <AnimatePresence>
          {mobileNavOpen && (
            <motion.div
              key="public-mobile-nav"
              initial={{opacity: 0, y: -6}}
              animate={{opacity: 1, y: 0}}
              exit={{opacity: 0, y: -6}}
              transition={{duration: 0.16, ease: OPSLY_EASE}}
              className="md:hidden border-t border-slate-200 bg-white px-6 py-3 flex flex-wrap gap-4 text-sm font-medium text-slate-700"
            >
              <a href="/" onClick={(e) => go(e, {area: 'public', page: 'home'})}>
                Overview
              </a>
              {PUBLIC_NAV_PAGES.map((item) => (
                <a
                  key={item.page}
                  href={item.href}
                  onClick={(e) => go(e, {area: 'public', page: item.page})}
                  className={currentPage === item.page ? 'text-blue-700 font-semibold' : ''}
                >
                  {item.label}
                </a>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Scroll reading progress hairline */}
        <motion.div
          style={{scaleX: smoothProgress, transformOrigin: '0% 50%'}}
          className="h-[2px] w-full bg-blue-700/85 pointer-events-none"
          aria-hidden="true"
        />
      </header>

      <main className="flex-1">
        <PageTransition routeKey={currentPage}>{children}</PageTransition>
      </main>

      {/* Executive Architectural Footer */}
      <footer className="border-t border-slate-200/90 bg-white">
        <div className="max-w-[1280px] mx-auto px-6 py-12 grid grid-cols-1 md:grid-cols-12 gap-8 text-xs">
          <div className="md:col-span-5 space-y-3">
            <a
              href="/"
              onClick={(e) => go(e, {area: 'public', page: 'home'})}
              className="font-display font-extrabold text-[#0B1120] text-base inline-flex items-center gap-2.5"
            >
              <img
                src="/assets/aistudio/opslydesk-logo_4b82d315.png"
                alt="OpslyDesk logo"
                referrerPolicy="no-referrer"
                className="w-6 h-6 object-contain shrink-0"
              />
              <span>OpslyDesk</span>
            </a>
            <p className="text-slate-600 leading-relaxed max-w-sm">
              Tenant-isolated IT Service Management platform unifying incident triage, scheduled UTC
              SLAs, QR asset tracking, CMDB blast radius mapping, and knowledge-grounded AI support.
            </p>
            <div className="pt-1 font-mono text-[11px] text-slate-500">
              11 Enterprise Roles · 23 ITSM Modules · EN / AR RTL
            </div>
          </div>

          <div className="md:col-span-4 space-y-2.5">
            <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">
              Platform
            </div>
            <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-slate-600">
              <a
                href="/"
                onClick={(e) => go(e, {area: 'public', page: 'home'})}
                className={currentPage === 'home' ? 'text-[#0B1120] font-semibold' : 'hover:text-[#0B1120]'}
              >
                Overview
              </a>
              {PUBLIC_NAV_PAGES.map((item) => (
                <a
                  key={item.page}
                  href={item.href}
                  onClick={(e) => go(e, {area: 'public', page: item.page})}
                  className={
                    currentPage === item.page
                      ? 'text-[#0B1120] font-semibold'
                      : 'hover:text-[#0B1120]'
                  }
                >
                  {item.label}
                </a>
              ))}
            </div>
          </div>

          <div className="md:col-span-3 space-y-2.5">
            <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">
              Workspace Access
            </div>
            <div className="flex flex-col items-start gap-2">
              <button
                type="button"
                onClick={() => onNavigate({area: 'auth', mode: 'register', planId: 'growth'})}
                className="text-blue-700 hover:underline font-semibold cursor-pointer"
              >
                Create Organization Workspace →
              </button>
              <button
                type="button"
                onClick={() => onNavigate({area: 'auth', mode: 'login'})}
                className="text-slate-600 hover:text-[#0B1120] cursor-pointer"
              >
                Sign In to Workspace
              </button>
              <button
                type="button"
                onClick={() => onNavigate({area: 'auth', mode: 'invite'})}
                className="text-slate-600 hover:text-[#0B1120] cursor-pointer"
              >
                Accept Team Invitation
              </button>
            </div>
          </div>
        </div>

        <div className="border-t border-slate-200/80 bg-[#F8FAFC]">
          <div className="max-w-[1280px] mx-auto px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>© {new Date().getFullYear()} OpslyDesk Enterprise ITSM. All tenant data isolated by organization.</span>
            <span className="font-mono">Cloud Firestore · Whop Billing · Edge Ready</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
