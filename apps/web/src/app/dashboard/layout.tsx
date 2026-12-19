'use client';

import React, { useState, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { SidebarNav, HeaderNav, MobileBottomNav } from '../../components/Navigation';
import { Loader2 } from 'lucide-react';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const { status } = useSession();

  // Close mobile drawer whenever the user navigates
  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  // Client-side authentication guard strictly backed by NextAuth session
  useEffect(() => {
    if (status === 'unauthenticated') {
      const destination = encodeURIComponent(pathname || '/dashboard');
      router.replace(`/login?callbackUrl=${destination}&error=Unauthorized`);
    }
  }, [status, pathname, router]);

  // Back-Forward Cache (BFCache) protection: prevent restoring stale protected DOM after logout
  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted && status === 'unauthenticated') {
        window.location.replace('/login?error=SessionExpired');
      }
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, [status]);

  if (status === 'loading') {
    return (
      <div className="min-h-screen min-h-[100dvh] flex flex-col items-center justify-center bg-zinc-50 dark:bg-[#09090b] text-zinc-400 font-sans">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-6 h-6 animate-spin text-emerald-500" />
          <span className="text-xs font-mono tracking-tight text-zinc-500 dark:text-zinc-400">
            Verifying secure session...
          </span>
        </div>
      </div>
    );
  }

  if (status === 'unauthenticated') {
    return null;
  }

  return (
    <div className="min-h-screen min-h-[100dvh] flex bg-zinc-50 dark:bg-[#09090b] font-sans text-zinc-900 dark:text-zinc-100 transition-colors duration-300 relative overflow-x-hidden">
      <SidebarNav mobileOpen={mobileNavOpen} onCloseMobile={() => setMobileNavOpen(false)} />
      <div className="flex-1 flex flex-col min-w-0 w-full overflow-x-hidden">
        <HeaderNav onOpenMobileNav={() => setMobileNavOpen(true)} />
        <main className="flex-1 p-3.5 sm:p-6 md:p-8 pb-28 lg:pb-8 max-w-7xl w-full mx-auto overflow-y-auto overflow-x-hidden">
          {children}
        </main>
      </div>
      <MobileBottomNav onOpenMobileMenu={() => setMobileNavOpen(true)} />
    </div>
  );
}
