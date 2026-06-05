"use client";

import { ShoppingCart } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  Button,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@mediloop/ui";
import { MarketplaceCartView } from "@/components/MarketplaceCartView";
import { useMarketplaceCart } from "@/context/MarketplaceCartContext";

type MarketplaceCartDrawerContextValue = {
  openCart: () => void;
  closeCart: () => void;
  isOpen: boolean;
};

const MarketplaceCartDrawerContext =
  createContext<MarketplaceCartDrawerContextValue | null>(null);

export function MarketplaceCartDrawerProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const openCart = useCallback(() => setIsOpen(true), []);
  const closeCart = useCallback(() => setIsOpen(false), []);

  const value = useMemo(
    () => ({ openCart, closeCart, isOpen }),
    [openCart, closeCart, isOpen],
  );

  return (
    <MarketplaceCartDrawerContext.Provider value={value}>
      {children}
      <Sheet open={isOpen} onOpenChange={setIsOpen}>
        <SheetContent className="flex w-full flex-col p-0 sm:max-w-md" data-testid="marketplace-cart-drawer">
          <SheetHeader className="border-b px-6 py-4">
            <SheetTitle>Cart</SheetTitle>
            <SheetDescription>
              Review items and proceed to checkout when ready.
            </SheetDescription>
          </SheetHeader>
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <MarketplaceCartView />
          </div>
        </SheetContent>
      </Sheet>
    </MarketplaceCartDrawerContext.Provider>
  );
}

export function useMarketplaceCartDrawer() {
  const ctx = useContext(MarketplaceCartDrawerContext);
  if (!ctx) {
    throw new Error("useMarketplaceCartDrawer must be used within MarketplaceCartDrawerProvider");
  }
  return ctx;
}

export function MarketplaceCartDrawerTrigger() {
  const { openCart } = useMarketplaceCartDrawer();
  const { items } = useMarketplaceCart();
  const count = items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="relative"
      aria-label="Open cart"
      data-testid="marketplace-nav-cart"
      onClick={openCart}
    >
      <ShoppingCart className="h-5 w-5 text-gray-700" />
      {count > 0 ? (
        <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-xs font-medium text-primary-foreground">
          {count > 9 ? "9+" : count}
        </span>
      ) : null}
    </Button>
  );
}
