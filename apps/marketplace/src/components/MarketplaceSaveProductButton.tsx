"use client";

import { Heart } from "lucide-react";
import { useState } from "react";
import {
  Button,
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@mediloop/ui";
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
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label={saved ? "Remove from saved" : "Save product"}
        disabled={isLoading || busy}
        className="rounded-full shadow-sm"
        onClick={handleToggle}
      >
        <Heart
          className={saved ? "fill-red-500 text-red-500" : "text-primary"}
          aria-hidden
        />
      </Button>
      {isAuthenticated ? (
        <Popover open={dialogOpen} onOpenChange={setDialogOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="link"
              className="ml-1 h-auto p-0 text-xs"
              onClick={(event) => event.stopPropagation()}
            >
              Lists
            </Button>
          </PopoverTrigger>
          <PopoverContent
            className="w-56 p-3 text-left text-sm"
            align="start"
            onClick={(event) => event.stopPropagation()}
          >
            <p className="font-medium text-gray-900">Save to list</p>
            <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto">
              {lists.map((list) => (
                <li key={list.id}>
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-auto w-full justify-start px-2 py-1 text-left font-normal"
                    onClick={() => handleAddToList(list.id)}
                    disabled={busy}
                  >
                    {list.name}
                    {list.isDefault ? " (default)" : ""}
                  </Button>
                </li>
              ))}
            </ul>
            <div className="mt-3 border-t border-gray-100 pt-2">
              <Input
                type="text"
                placeholder="New list name"
                value={newListName}
                onChange={(e) => setNewListName(e.target.value)}
                className="text-xs"
              />
              <Button
                type="button"
                size="sm"
                className="mt-2 w-full"
                onClick={handleCreateList}
                disabled={busy || !newListName.trim()}
              >
                Create list
              </Button>
            </div>
          </PopoverContent>
        </Popover>
      ) : null}
    </div>
  );
}
