
import React, { useState } from 'react';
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
import OpenMarketplaceButton from '@/components/marketplace/OpenMarketplaceButton';

const UnifiedHeader = () => {
  const { isAuthenticated } = useAuth();
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const isMobile = useIsMobile();

  return (
    <header className="sticky top-0 z-50 w-full shrink-0 border-b border-slate-200 bg-white">
      <div className="flex min-h-[56px] items-center justify-between gap-3 px-4 py-2 lg:px-6">
        <div className="flex items-center gap-3 overflow-visible">
          {isMobile ? (
            <MobileMenu
              isOpen={isMobileMenuOpen}
              onOpenChange={setIsMobileMenuOpen}
            />
          ) : null}
          <WorkspaceSwitcher />
          <div className="hidden md:flex">
            <MainNavigation />
          </div>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-3">
          <div className="hidden items-center gap-3 md:flex">
            <LanguageSelector />
            <CurrencySelector />
            {isAuthenticated ? <NotificationBell /> : null}
          </div>
          <CartButton isOpen={isCartOpen} onOpenChange={setIsCartOpen} />
          {isAuthenticated ? <OpenMarketplaceButton /> : null}
          <UserMenu />
        </div>
      </div>
    </header>
  );
};

export default UnifiedHeader;
