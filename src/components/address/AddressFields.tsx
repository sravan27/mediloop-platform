
import React, { useEffect } from "react";
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { MapPin, Loader2 } from "lucide-react";
import { UseFormReturn } from "react-hook-form";
import { useAddressSuggestions } from "@/hooks/useAddressSuggestions";

interface AddressFieldsProps {
  form: UseFormReturn<any>;
  prefix?: string; // For nested fields, e.g., "nextOfKin" for "nextOfKin.street"
  disabled?: boolean;
}

const AddressFields = ({ form, prefix = "", disabled = false }: AddressFieldsProps) => {
  const {
    suggestions,
    isSearching,
    showSuggestions,
    streetInputRef,
    handleStreetInputChange,
    handleAddressSelect,
    handleDocumentClick
  } = useAddressSuggestions(form, prefix);

  // Handle document click to close suggestions
  useEffect(() => {
    if (showSuggestions) {
      document.addEventListener('click', handleDocumentClick);
    }
    
    return () => {
      document.removeEventListener('click', handleDocumentClick);
    };
  }, [showSuggestions, handleDocumentClick]);

  // Field names with prefix handling
  const getFieldName = (field: string) => prefix ? `${prefix}.${field}` : field;
  const streetField = getFieldName('street');
  const cityField = getFieldName('city');
  const postalCodeField = getFieldName('postal_code');
  const countryField = getFieldName('country');

  return (
    <div className="space-y-4">
      <FormField
        control={form.control}
        name={streetField}
        render={({ field }) => (
          <FormItem>
            <FormLabel>Street</FormLabel>
            <div className="relative" ref={streetInputRef}>
              <FormControl>
                <Input 
                  {...field}
                  onChange={(e) => {
                    field.onChange(e);
                    handleStreetInputChange(e);
                  }}
                  placeholder="Street address" 
                  className="pr-10"
                  disabled={disabled}
                  autoComplete="off"
                />
              </FormControl>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-0 top-0 h-full"
                tabIndex={-1}
                disabled={disabled}
              >
                <MapPin className="h-4 w-4" />
              </Button>
              
              {showSuggestions && (
                <div
                  className="absolute z-[200] w-full mt-1 rounded-md border border-gray-200 bg-popover text-popover-foreground shadow-md max-h-60 overflow-auto py-1"
                  role="listbox"
                  aria-label="Address suggestions"
                >
                  {isSearching ? (
                    <div className="flex items-center justify-center p-4">
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      <span>Searching addresses...</span>
                    </div>
                  ) : suggestions.length > 0 ? (
                    suggestions.map((address, index) => (
                      <button
                        key={`${address.formatted}-${index}`}
                        type="button"
                        role="option"
                        className="flex w-full flex-col px-3 py-2 text-left text-sm hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handleAddressSelect(address)}
                      >
                        <span className="font-medium">{address.street}</span>
                        <span className="text-xs text-muted-foreground">
                          {[address.city, address.postal_code, address.country]
                            .filter(Boolean)
                            .join(", ")}
                        </span>
                      </button>
                    ))
                  ) : (
                    <div className="p-4 text-sm text-muted-foreground text-center">
                      {field.value && field.value.length >= 3
                        ? "No suggestions found. Try adding more details."
                        : "Type at least 3 characters to search"}
                    </div>
                  )}
                </div>
              )}
            </div>
            <FormMessage />
          </FormItem>
        )}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name={cityField}
          render={({ field }) => (
            <FormItem>
              <FormLabel>City</FormLabel>
              <FormControl>
                <Input {...field} placeholder="City" disabled={disabled} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name={postalCodeField}
          render={({ field }) => (
            <FormItem>
              <FormLabel>Postal Code</FormLabel>
              <FormControl>
                <Input {...field} placeholder="Postal Code" disabled={disabled} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      <FormField
        control={form.control}
        name={countryField}
        render={({ field }) => (
          <FormItem>
            <FormLabel>Country</FormLabel>
            <FormControl>
              <Input {...field} placeholder="Country" disabled={disabled} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </div>
  );
};

export default AddressFields;
