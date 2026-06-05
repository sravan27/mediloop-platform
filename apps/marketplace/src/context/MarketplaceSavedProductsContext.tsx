"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type SavedListSummary = {
  id: string;
  name: string;
  description: string | null;
  isDefault: boolean;
  itemCount: number;
};

type MarketplaceSavedProductsContextValue = {
  lists: SavedListSummary[];
  isAuthenticated: boolean;
  isLoading: boolean;
  isListingSaved: (listingId: string) => boolean;
  refreshLists: () => Promise<void>;
  saveToDefault: (listingId: string) => Promise<boolean>;
  unsaveListing: (listingId: string) => Promise<boolean>;
  addToList: (listId: string, listingId: string) => Promise<boolean>;
  removeFromList: (listId: string, itemId: string) => Promise<boolean>;
  createList: (name: string, description?: string) => Promise<SavedListSummary | null>;
  promptSignIn: (returnTo: string) => void;
};

const MarketplaceSavedProductsContext =
  createContext<MarketplaceSavedProductsContextValue | null>(null);

export function MarketplaceSavedProductsProvider({ children }: { children: ReactNode }) {
  const [lists, setLists] = useState<SavedListSummary[]>([]);
  const [savedListingIds, setSavedListingIds] = useState<Set<string>>(new Set());
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const refreshLists = useCallback(async () => {
    const res = await fetch("/api/marketplace/saved-lists", { cache: "no-store" });
    if (res.status === 401) {
      setIsAuthenticated(false);
      setLists([]);
      setSavedListingIds(new Set());
      return;
    }
    if (!res.ok) return;
    const data = (await res.json()) as { lists?: SavedListSummary[] };
    setIsAuthenticated(true);
    const nextLists = data.lists ?? [];
    setLists(nextLists);

    const ids = new Set<string>();
    for (const list of nextLists) {
      const itemsRes = await fetch(
        `/api/marketplace/saved-lists/${encodeURIComponent(list.id)}/items`,
        { cache: "no-store" },
      );
      if (!itemsRes.ok) continue;
      const itemsData = (await itemsRes.json()) as {
        items?: Array<{ listingId: string }>;
      };
      for (const item of itemsData.items ?? []) {
        ids.add(item.listingId);
      }
    }
    setSavedListingIds(ids);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      await refreshLists();
      if (!cancelled) setIsLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshLists]);

  const promptSignIn = useCallback((returnTo: string) => {
    window.location.href = `/auth/sso-start?returnTo=${encodeURIComponent(returnTo)}`;
  }, []);

  const saveToDefault = useCallback(async (listingId: string) => {
    const res = await fetch(
      `/api/marketplace/listings/${encodeURIComponent(listingId)}/save`,
      { method: "POST" },
    );
    if (res.status === 401) return false;
    if (!res.ok) return false;
    setSavedListingIds((prev) => new Set(prev).add(listingId));
    await refreshLists();
    return true;
  }, [refreshLists]);

  const unsaveListing = useCallback(async (listingId: string) => {
    const res = await fetch(
      `/api/marketplace/listings/${encodeURIComponent(listingId)}/save`,
      { method: "DELETE" },
    );
    if (!res.ok) return false;
    setSavedListingIds((prev) => {
      const next = new Set(prev);
      next.delete(listingId);
      return next;
    });
    await refreshLists();
    return true;
  }, [refreshLists]);

  const addToList = useCallback(async (listId: string, listingId: string) => {
    const res = await fetch(
      `/api/marketplace/saved-lists/${encodeURIComponent(listId)}/items`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingId }),
      },
    );
    if (!res.ok) return false;
    setSavedListingIds((prev) => new Set(prev).add(listingId));
    await refreshLists();
    return true;
  }, [refreshLists]);

  const removeFromList = useCallback(async (listId: string, itemId: string) => {
    const res = await fetch(
      `/api/marketplace/saved-lists/${encodeURIComponent(listId)}/items/${encodeURIComponent(itemId)}`,
      { method: "DELETE" },
    );
    if (!res.ok) return false;
    await refreshLists();
    return true;
  }, [refreshLists]);

  const createList = useCallback(async (name: string, description?: string) => {
    const res = await fetch("/api/marketplace/saved-lists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, description }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { list?: SavedListSummary };
    await refreshLists();
    return data.list ?? null;
  }, [refreshLists]);

  const value = useMemo(
    () => ({
      lists,
      isAuthenticated,
      isLoading,
      isListingSaved: (listingId: string) => savedListingIds.has(listingId),
      refreshLists,
      saveToDefault,
      unsaveListing,
      addToList,
      removeFromList,
      createList,
      promptSignIn,
    }),
    [
      lists,
      isAuthenticated,
      isLoading,
      savedListingIds,
      refreshLists,
      saveToDefault,
      unsaveListing,
      addToList,
      removeFromList,
      createList,
      promptSignIn,
    ],
  );

  return (
    <MarketplaceSavedProductsContext.Provider value={value}>
      {children}
    </MarketplaceSavedProductsContext.Provider>
  );
}

export function useMarketplaceSavedProducts(): MarketplaceSavedProductsContextValue {
  const ctx = useContext(MarketplaceSavedProductsContext);
  if (!ctx) {
    throw new Error("useMarketplaceSavedProducts must be used within MarketplaceSavedProductsProvider");
  }
  return ctx;
}
