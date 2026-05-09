
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import CartButton from './navigation/CartButton';
import { MainNavigation } from './navigation/MainNavigation';
import MobileMenu from './navigation/MobileMenu';
import { useAuth } from '@/hooks/auth/useAuth';
import { CurrencySelector } from '@/components/CurrencySelector';
import LanguageSelector from '@/components/LanguageSelector';
import NotificationBell from '@/components/NotificationBell';
import WorkspaceSwitcher from '@/components/tenant/WorkspaceSwitcher';
import { useIsMobile } from '@/hooks/use-mobile';
import UserMenu from '@/components/UserMenu';

const UnifiedHeader = () => {
  const { isAuthenticated } = useAuth();
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const isMobile = useIsMobile();

  return (
    <header className="sticky top-0 z-50 w-full shrink-0 border-b border-slate-200 bg-white">
      <div className="container flex min-h-[104px] items-center justify-between gap-3 px-5 py-2 lg:px-8">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {isMobile ? (
            <MobileMenu
              isOpen={isMobileMenuOpen}
              onOpenChange={setIsMobileMenuOpen}
            />
          ) : null}
          <Link
            to="/dashboard"
            className="flex shrink-0 items-center justify-center rounded-xl px-3 py-5"
            aria-label="Mediloop home"
          >
            <img
              src="/images/mediloop-lockup.svg"
              alt=""
              className="h-8 w-auto max-w-[min(100%,220px)] object-contain"
            />
          </Link>
          <WorkspaceSwitcher />
        </div>
        <div className="hidden min-w-0 flex-[1.2] justify-center md:flex">
          <MainNavigation />
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <div className="hidden items-center gap-3 md:flex">
            <LanguageSelector />
            <CurrencySelector />
            {isAuthenticated ? <NotificationBell /> : null}
          </div>
          <CartButton isOpen={isCartOpen} onOpenChange={setIsCartOpen} />
          <UserMenu />
        </div>
      </div>
    </header>
  );
};

export default UnifiedHeader;
