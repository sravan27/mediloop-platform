import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { projectId, publicAnonKey } from '../utils/supabase/info';

export interface ProductListItem {
  id: string;
  name: string;
  price: number;
  image: string;
  category: string;
  addedAt: string;
}

export interface ProductList {
  id: string;
  userId: string;
  name: string;
  description?: string;
  products: ProductListItem[];
  createdAt: string;
  updatedAt: string;
  isDefault?: boolean;
}

interface ListsContextType {
  lists: ProductList[];
  loading: boolean;
  error: string | null;
  fetchLists: (signal?: AbortSignal) => Promise<void>;
  createList: (name: string, description?: string) => Promise<ProductList | null>;
  updateList: (listId: string, updates: { name?: string; description?: string }) => Promise<void>;
  deleteList: (listId: string) => Promise<void>;
  addProductToList: (listId: string, product: Omit<ProductListItem, 'addedAt'>) => Promise<void>;
  removeProductFromList: (listId: string, productId: string) => Promise<void>;
  getDefaultWishlist: () => ProductList | null;
  isProductInList: (listId: string, productId: string) => boolean;
  getListsContainingProduct: (productId: string) => ProductList[];
}

const ListsContext = createContext<ListsContextType | undefined>(undefined);

export function ListsProvider({ children }: { children: ReactNode }) {
  const [lists, setLists] = useState<ProductList[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const baseUrl = `https://${projectId}.supabase.co/functions/v1/make-server-0d065801`;

  const fetchLists = async (signal?: AbortSignal) => {
    try {
      setLoading(true);
      setError(null);
      
      const response = await fetch(`${baseUrl}/lists`, {
        headers: {
          'Authorization': `Bearer ${publicAnonKey}`,
          'Content-Type': 'application/json',
        },
        signal,
      }).catch((fetchError) => {
        // Catch network errors immediately and return null
        if (fetchError.name === 'TypeError' || fetchError.message?.includes('NetworkError') || fetchError.message?.includes('fetch')) {
          return null;
        }
        throw fetchError;
      });

      if (signal?.aborted) return;
      
      // If fetch failed due to network error, gracefully degrade
      if (!response) {
        setLists([]);
        setError(null);
        setLoading(false);
        return;
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        // Silently handle API errors
        if (errorData.success === false && errorData.lists !== undefined) {
          // Graceful degradation - database not set up
          setLists([]);
          setError(null);
          return;
        }
        throw new Error(errorData.details || errorData.error || 'Failed to fetch lists');
      }

      const data = await response.json();
      
      if (signal?.aborted) return;
      
      // Handle graceful degradation when database isn't set up
      if (data.success === false && data.lists) {
        setLists([]);
        setError(null); // Don't show error for graceful degradation
        return;
      }
      
      setLists(data.lists || []);
    } catch (err: any) {
      if (err.name === 'AbortError') {
        return;
      }
      
      if (!signal?.aborted) {
        // For network errors, silently degrade instead of showing error
        if (err instanceof TypeError && (err.message.includes('NetworkError') || err.message.includes('fetch'))) {
          // Completely silent - no console logs
          setError(null); // Don't show error to user
          setLists([]); // Empty lists
        } else {
          // Only log non-network errors
          console.error('Error fetching lists:', err);
          setError(err instanceof Error ? err.message : 'Failed to fetch lists');
        }
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  };

  const createList = async (name: string, description?: string): Promise<ProductList | null> => {
    try {
      const response = await fetch(`${baseUrl}/lists`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${publicAnonKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name, description }),
      });

      if (!response.ok) {
        throw new Error('Failed to create list');
      }

      const data = await response.json();
      const newList = data.list;
      
      setLists(prev => [...prev, newList]);
      return newList;
    } catch (err) {
      console.error('Error creating list:', err);
      setError(err instanceof Error ? err.message : 'Failed to create list');
      return null;
    }
  };

  const updateList = async (listId: string, updates: { name?: string; description?: string }) => {
    try {
      const response = await fetch(`${baseUrl}/lists/${listId}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${publicAnonKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(updates),
      });

      if (!response.ok) {
        throw new Error('Failed to update list');
      }

      const data = await response.json();
      const updatedList = data.list;
      
      setLists(prev => prev.map(list => list.id === listId ? updatedList : list));
    } catch (err) {
      console.error('Error updating list:', err);
      setError(err instanceof Error ? err.message : 'Failed to update list');
    }
  };

  const deleteList = async (listId: string) => {
    try {
      const response = await fetch(`${baseUrl}/lists/${listId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${publicAnonKey}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error('Failed to delete list');
      }

      setLists(prev => prev.filter(list => list.id !== listId));
    } catch (err) {
      console.error('Error deleting list:', err);
      setError(err instanceof Error ? err.message : 'Failed to delete list');
    }
  };

  const addProductToList = async (listId: string, product: Omit<ProductListItem, 'addedAt'>) => {
    try {
      const response = await fetch(`${baseUrl}/lists/${listId}/products`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${publicAnonKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ product }),
      });

      if (!response.ok) {
        throw new Error('Failed to add product to list');
      }

      const data = await response.json();
      const updatedList = data.list;
      
      setLists(prev => prev.map(list => list.id === listId ? updatedList : list));
    } catch (err) {
      console.error('Error adding product to list:', err);
      setError(err instanceof Error ? err.message : 'Failed to add product to list');
      throw err;
    }
  };

  const removeProductFromList = async (listId: string, productId: string) => {
    try {
      const response = await fetch(`${baseUrl}/lists/${listId}/products/${productId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${publicAnonKey}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error('Failed to remove product from list');
      }

      const data = await response.json();
      const updatedList = data.list;
      
      setLists(prev => prev.map(list => list.id === listId ? updatedList : list));
    } catch (err) {
      console.error('Error removing product from list:', err);
      setError(err instanceof Error ? err.message : 'Failed to remove product from list');
    }
  };

  const getDefaultWishlist = (): ProductList | null => {
    return lists.find(list => list.isDefault) || lists[0] || null;
  };

  const isProductInList = (listId: string, productId: string): boolean => {
    const list = lists.find(l => l.id === listId);
    return list ? list.products.some(p => p.id === productId) : false;
  };

  const getListsContainingProduct = (productId: string): ProductList[] => {
    return lists.filter(list => list.products.some(p => p.id === productId));
  };

  useEffect(() => {
    const abortController = new AbortController();
    
    fetchLists(abortController.signal);
    
    return () => {
      abortController.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <ListsContext.Provider
      value={{
        lists,
        loading,
        error,
        fetchLists,
        createList,
        updateList,
        deleteList,
        addProductToList,
        removeProductFromList,
        getDefaultWishlist,
        isProductInList,
        getListsContainingProduct,
      }}
    >
      {children}
    </ListsContext.Provider>
  );
}

export function useLists() {
  const context = useContext(ListsContext);
  if (context === undefined) {
    throw new Error('useLists must be used within a ListsProvider');
  }
  return context;
}