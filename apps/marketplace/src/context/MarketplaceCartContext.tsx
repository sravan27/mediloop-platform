"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

export type MarketplaceCartItem = {
  /** Server cart line id when authenticated; listingId for guest lines. */
  id: string;
  listingId: string;
  name: string;
  price: number;
  quantity: number;
  imageUrl?: string;
  category?: string;
  cartItemId?: string;
};

type ServerCartPayload = {
  cart?: {
    items?: Array<{
      id: string;
      listingId: string;
      quantity: number;
      unitPriceAmount: number | null;
      displayName: string;
      imageUrl: string | null;
      categoryLabel: string | null;
      publicAvailability?: string;
    }>;
    totalsAreEstimate?: boolean;
  };
  mergeWarnings?: Array<{ code: string; message: string; listingId: string }>;
};

type MarketplaceCartContextValue = {
  items: MarketplaceCartItem[];
  addItem: (item: Omit<MarketplaceCartItem, "quantity" | "listingId"> & {
    id: string;
    listingId?: string;
  }, quantity?: number) => void;
  removeItem: (id: string) => void;
  updateQuantity: (id: string, quantity: number) => void;
  clearCart: () => void;
  total: number;
  count: number;
  isAuthenticated: boolean;
  isLoading: boolean;
  totalsAreEstimate: boolean;
  mergeNotice: string | null;
  clearMergeNotice: () => void;
};

const STORAGE_KEY = "mediloop_marketplace_cart_v1";
const MERGE_FLAG_KEY = "mediloop_marketplace_cart_merged_v1";

type GuestStoredLine = {
  listingId: string;
  quantity: number;
  name?: string;
  price?: number;
  imageUrl?: string;
  category?: string;
};

const MarketplaceCartContext = createContext<MarketplaceCartContextValue | null>(
  null,
);

function readGuestLines(): GuestStoredLine[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as GuestStoredLine[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((line) => line.listingId && line.quantity > 0);
  } catch {
    return [];
  }
}

function writeGuestLines(lines: GuestStoredLine[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
}

function clearGuestStorage(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(STORAGE_KEY);
}

function guestLinesToItems(lines: GuestStoredLine[]): MarketplaceCartItem[] {
  return lines.map((line) => ({
    id: line.listingId,
    listingId: line.listingId,
    name: line.name ?? "Marketplace item",
    price: line.price ?? 0,
    quantity: line.quantity,
    imageUrl: line.imageUrl,
    category: line.category,
  }));
}

function serverPayloadToItems(payload: ServerCartPayload): MarketplaceCartItem[] {
  return (payload.cart?.items ?? []).map((row) => ({
    id: row.id,
    cartItemId: row.id,
    listingId: row.listingId,
    name: row.displayName,
    price: row.unitPriceAmount != null ? row.unitPriceAmount / 100 : 0,
    quantity: row.quantity,
    imageUrl: row.imageUrl ?? undefined,
    category: row.categoryLabel ?? undefined,
  }));
}

export function MarketplaceCartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<MarketplaceCartItem[]>([]);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [totalsAreEstimate, setTotalsAreEstimate] = useState(true);
  const [mergeNotice, setMergeNotice] = useState<string | null>(null);
  const mergeAttempted = useRef(false);

  const clearMergeNotice = useCallback(() => setMergeNotice(null), []);

  const syncServerCart = useCallback(async () => {
    const res = await fetch("/api/marketplace/cart", { cache: "no-store" });
    if (res.status === 401) {
      setIsAuthenticated(false);
      setItems(guestLinesToItems(readGuestLines()));
      setTotalsAreEstimate(true);
      return false;
    }
    if (!res.ok) {
      setIsAuthenticated(false);
      setItems(guestLinesToItems(readGuestLines()));
      return false;
    }
    const data = (await res.json()) as ServerCartPayload;
    setIsAuthenticated(true);
    setItems(serverPayloadToItems(data));
    setTotalsAreEstimate(data.cart?.totalsAreEstimate ?? true);
    return true;
  }, []);

  const mergeGuestCartIfNeeded = useCallback(async () => {
    if (mergeAttempted.current) return;
    mergeAttempted.current = true;

    const guestLines = readGuestLines();
    if (!guestLines.length) return;

    const alreadyMerged = window.sessionStorage.getItem(MERGE_FLAG_KEY) === "1";
    if (alreadyMerged) return;

    const res = await fetch("/api/marketplace/cart/merge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: guestLines.map((line) => ({
          listingId: line.listingId,
          quantity: line.quantity,
        })),
      }),
    });

    if (res.ok) {
      clearGuestStorage();
      window.sessionStorage.setItem(MERGE_FLAG_KEY, "1");
      const data = (await res.json()) as ServerCartPayload;
      setItems(serverPayloadToItems(data));
      if (data.mergeWarnings?.length) {
        setMergeNotice("Some items were updated because stock changed.");
      }
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      const authed = await syncServerCart();
      if (!cancelled && authed) {
        await mergeGuestCartIfNeeded();
        if (!cancelled) await syncServerCart();
      }
      if (!cancelled) setIsLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [mergeGuestCartIfNeeded, syncServerCart]);

  useEffect(() => {
    if (isLoading || isAuthenticated) return;
    writeGuestLines(
      items.map((item) => ({
        listingId: item.listingId,
        quantity: item.quantity,
        name: item.name,
        price: item.price,
        imageUrl: item.imageUrl,
        category: item.category,
      })),
    );
  }, [items, isAuthenticated, isLoading]);

  const addItem = useCallback(
    async (
      item: Omit<MarketplaceCartItem, "quantity" | "listingId"> & {
        id: string;
        listingId?: string;
      },
      quantity = 1,
    ) => {
      const listingId = item.listingId ?? item.id;
      if (isAuthenticated) {
        const res = await fetch("/api/marketplace/cart/items", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ listingId, quantity }),
        });
        if (res.ok) {
          const data = (await res.json()) as ServerCartPayload;
          setItems(serverPayloadToItems(data));
        }
        return;
      }

      setItems((current) => {
        const existing = current.find((entry) => entry.listingId === listingId);
        if (existing) {
          return current.map((entry) =>
            entry.listingId === listingId
              ? { ...entry, quantity: entry.quantity + quantity }
              : entry,
          );
        }
        return [
          ...current,
          {
            id: listingId,
            listingId,
            name: item.name,
            price: item.price,
            quantity,
            imageUrl: item.imageUrl,
            category: item.category,
          },
        ];
      });
    },
    [isAuthenticated],
  );

  const removeItem = useCallback(
    async (id: string) => {
      if (isAuthenticated) {
        const target = items.find((item) => item.id === id || item.cartItemId === id);
        const itemId = target?.cartItemId ?? target?.id ?? id;
        const res = await fetch(
          `/api/marketplace/cart/items/${encodeURIComponent(itemId)}`,
          { method: "DELETE" },
        );
        if (res.ok) {
          const data = (await res.json()) as ServerCartPayload;
          setItems(serverPayloadToItems(data));
        }
        return;
      }
      setItems((current) => current.filter((entry) => entry.id !== id));
    },
    [isAuthenticated, items],
  );

  const updateQuantity = useCallback(
    async (id: string, quantity: number) => {
      if (isAuthenticated) {
        const target = items.find((item) => item.id === id || item.cartItemId === id);
        const itemId = target?.cartItemId ?? target?.id ?? id;
        const res = await fetch(
          `/api/marketplace/cart/items/${encodeURIComponent(itemId)}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ quantity }),
          },
        );
        if (res.ok) {
          const data = (await res.json()) as ServerCartPayload;
          setItems(serverPayloadToItems(data));
        }
        return;
      }
      setItems((current) =>
        current
          .map((entry) => (entry.id === id ? { ...entry, quantity } : entry))
          .filter((entry) => entry.quantity > 0),
      );
    },
    [isAuthenticated, items],
  );

  const clearCart = useCallback(async () => {
    if (isAuthenticated) {
      const res = await fetch("/api/marketplace/cart", { method: "DELETE" });
      if (res.ok) {
        const data = (await res.json()) as ServerCartPayload;
        setItems(serverPayloadToItems(data));
      }
      return;
    }
    setItems([]);
    clearGuestStorage();
  }, [isAuthenticated]);

  const total = useMemo(
    () => items.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [items],
  );
  const count = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items],
  );

  const value = useMemo(
    () => ({
      items,
      addItem,
      removeItem,
      updateQuantity,
      clearCart,
      total,
      count,
      isAuthenticated,
      isLoading,
      totalsAreEstimate,
      mergeNotice,
      clearMergeNotice,
    }),
    [
      items,
      addItem,
      removeItem,
      updateQuantity,
      clearCart,
      total,
      count,
      isAuthenticated,
      isLoading,
      totalsAreEstimate,
      mergeNotice,
      clearMergeNotice,
    ],
  );

  return (
    <MarketplaceCartContext.Provider value={value}>
      {children}
    </MarketplaceCartContext.Provider>
  );
}

export function useMarketplaceCart() {
  const context = useContext(MarketplaceCartContext);
  if (!context) {
    throw new Error("useMarketplaceCart must be used within MarketplaceCartProvider");
  }
  return context;
}

export { STORAGE_KEY as MARKETPLACE_GUEST_CART_STORAGE_KEY };
