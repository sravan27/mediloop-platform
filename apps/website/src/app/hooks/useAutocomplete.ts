import { useState, useEffect, useRef, useCallback } from 'react';

export interface AutocompleteOptions<T> {
  fetchSuggestions: (query: string) => Promise<T[]>;
  minChars?: number;
  debounceMs?: number;
  onSelect?: (item: T) => void;
}

export interface AutocompleteResult<T> {
  query: string;
  setQuery: (query: string) => void;
  suggestions: T[];
  isLoading: boolean;
  showSuggestions: boolean;
  setShowSuggestions: (show: boolean) => void;
  selectedIndex: number;
  setSelectedIndex: (index: number) => void;
  handleKeyPress: (e: React.KeyboardEvent) => void;
  handleSelect: (item: T, index: number) => void;
  suggestionRef: React.RefObject<HTMLDivElement>;
}

/**
 * Reusable autocomplete hook with debouncing and keyboard navigation
 */
export function useAutocomplete<T>({
  fetchSuggestions,
  minChars = 1,
  debounceMs = 300,
  onSelect,
}: AutocompleteOptions<T>): AutocompleteResult<T> {
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<T[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  
  const debounceRef = useRef<NodeJS.Timeout | null>(null);
  const suggestionRef = useRef<HTMLDivElement>(null);

  // Debounced fetch
  useEffect(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    
    if (query.length >= minChars) {
      setIsLoading(true);
      debounceRef.current = setTimeout(async () => {
        try {
          const results = await fetchSuggestions(query);
          setSuggestions(results);
        } catch (error) {
          console.error('Autocomplete fetch error:', error);
          setSuggestions([]);
        } finally {
          setIsLoading(false);
        }
      }, debounceMs);
    } else {
      setSuggestions([]);
      setIsLoading(false);
    }
    
    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [query, minChars, debounceMs, fetchSuggestions]);

  // Handle keyboard navigation
  const handleKeyPress = useCallback((e: React.KeyboardEvent) => {
    if (!showSuggestions || suggestions.length === 0) {
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setSelectedIndex(prev => 
          prev < suggestions.length - 1 ? prev + 1 : prev
        );
        break;
      case 'ArrowUp':
        e.preventDefault();
        setSelectedIndex(prev => (prev > 0 ? prev - 1 : -1));
        break;
      case 'Enter':
        e.preventDefault();
        if (selectedIndex >= 0 && selectedIndex < suggestions.length) {
          handleSelect(suggestions[selectedIndex], selectedIndex);
        }
        break;
      case 'Escape':
        e.preventDefault();
        setShowSuggestions(false);
        setSelectedIndex(-1);
        break;
    }
  }, [showSuggestions, suggestions, selectedIndex]);

  // Handle selection
  const handleSelect = useCallback((item: T, index: number) => {
    setSelectedIndex(index);
    setShowSuggestions(false);
    if (onSelect) {
      onSelect(item);
    }
  }, [onSelect]);

  return {
    query,
    setQuery,
    suggestions,
    isLoading,
    showSuggestions,
    setShowSuggestions,
    selectedIndex,
    setSelectedIndex,
    handleKeyPress,
    handleSelect,
    suggestionRef,
  };
}
