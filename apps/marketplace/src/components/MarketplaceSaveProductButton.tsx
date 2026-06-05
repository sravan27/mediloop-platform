"use client";

import { useState } from "react";
import { useMarketplaceSavedProducts } from "@/context/MarketplaceSavedProductsContext";

type Props = {
  listingId: string;
  className?: string;
};

export function MarketplaceSaveProductButton({ listingId, className }: Props) {
  const {
    isAuthenticated,
    isLoading,
    isListingSaved,
    saveToDefault,
    unsaveListing,
    lists,
    addToList,
    createList,
    promptSignIn,
  } = useMarketplaceSavedProducts();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [newListName, setNewListName] = useState("");
  const [busy, setBusy] = useState(false);

  const saved = isListingSaved(listingId);

  async function handleToggle(event: React.MouseEvent) {
    event.stopPropagation();
    if (!isAuthenticated) {
      promptSignIn(
        typeof window !== "undefined" ? window.location.pathname : "/products",
      );
      return;
    }
    setBusy(true);
    if (saved) {
      await unsaveListing(listingId);
    } else {
      await saveToDefault(listingId);
    }
    setBusy(false);
  }

  async function handleAddToList(listId: string) {
    setBusy(true);
    await addToList(listId, listingId);
    setBusy(false);
    setDialogOpen(false);
  }

  async function handleCreateList() {
    if (!newListName.trim()) return;
    setBusy(true);
    const list = await createList(newListName.trim());
    if (list) await addToList(list.id, listingId);
    setNewListName("");
    setBusy(false);
    setDialogOpen(false);
  }

  return (
    <div className={className} onClick={(event) => event.stopPropagation()}>
      <button
        type="button"
        aria-label={saved ? "Remove from saved" : "Save product"}
        disabled={isLoading || busy}
        className="rounded-full border border-teal-200 bg-white p-2 shadow-sm hover:border-teal-400 hover:bg-teal-50 disabled:opacity-50"
        onClick={handleToggle}
      >
        <span className={saved ? "text-red-500" : "text-teal-600"} aria-hidden>
          {saved ? "♥" : "♡"}
        </span>
      </button>
      {isAuthenticated ? (
        <button
          type="button"
          className="ml-1 text-xs text-teal-700 underline"
          onClick={(event) => {
            event.stopPropagation();
            setDialogOpen((open) => !open);
          }}
        >
          Lists
        </button>
      ) : null}
      {dialogOpen && isAuthenticated ? (
        <div
          className="absolute z-20 mt-2 w-56 rounded-lg border border-gray-200 bg-white p-3 text-left text-sm shadow-lg"
          role="dialog"
        >
          <p className="font-medium text-gray-900">Save to list</p>
          <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto">
            {lists.map((list) => (
              <li key={list.id}>
                <button
                  type="button"
                  className="w-full rounded px-2 py-1 text-left hover:bg-gray-50"
                  onClick={() => handleAddToList(list.id)}
                  disabled={busy}
                >
                  {list.name}
                  {list.isDefault ? " (default)" : ""}
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-3 border-t border-gray-100 pt-2">
            <input
              type="text"
              placeholder="New list name"
              value={newListName}
              onChange={(e) => setNewListName(e.target.value)}
              className="w-full rounded border border-gray-300 px-2 py-1 text-xs"
            />
            <button
              type="button"
              className="mt-2 w-full rounded bg-ml-teal-600 px-2 py-1 text-xs text-white hover:bg-ml-teal-700"
              onClick={handleCreateList}
              disabled={busy || !newListName.trim()}
            >
              Create list
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
