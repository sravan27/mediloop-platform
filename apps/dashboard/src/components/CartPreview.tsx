import React, { useState, useEffect } from 'react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useCart } from '@/contexts/CartContext';
import { Button } from '@/components/ui/button';
import { ShoppingCart } from 'lucide-react';
import { CartItem } from './cart/CartItem';
import CartFooter from './cart/CartFooter';
import { useNavigate } from 'react-router-dom';
import {
  PharmacyOrderCartSection,
  PharmacyOrderCartFooter,
  usePendingPharmacyOrders,
} from '@/components/prescription-orders/PharmacyOrderCartSection';

const CartPreview = ({ onClose }: { onClose?: () => void }) => {
  const navigate = useNavigate();
  const [cartItems, setCartItems] = useState<any[]>([]);
  const { pending: pendingPharmacyOrders, isLoading: pharmacyOrdersLoading } =
    usePendingPharmacyOrders();

  const hasPharmacyOrders = pendingPharmacyOrders.length > 0;
  const hasMarketplaceItems = cartItems.length > 0;
  const pharmacyOnly = hasPharmacyOrders && !hasMarketplaceItems;

  try {
    const { state } = useCart();

    useEffect(() => {
      if (state?.items) {
        setCartItems(state.items);
      }
    }, [state]);
  } catch {
    // Outside CartProvider — keep empty marketplace items.
  }

  const handleStartShopping = () => {
    onClose?.();
    navigate('/products');
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <PharmacyOrderCartSection
        onNavigate={onClose}
        mode={pharmacyOnly ? "pharmacy-only" : "mixed"}
      />

      {hasMarketplaceItems ? (
        <>
          <div className="px-4 py-3 border-b">
            <h2 className="text-lg font-semibold">Marketplace</h2>
            <p className="text-sm text-muted-foreground">
              {cartItems.length} {cartItems.length === 1 ? 'item' : 'items'}
            </p>
          </div>
          <ScrollArea className="flex-1 p-4">
            <div className="space-y-4">
              {cartItems.map((item) => (
                <CartItem key={item.id} item={item} />
              ))}
            </div>
          </ScrollArea>
          <div className="p-4 mt-auto border-t">
            <CartFooter />
          </div>
        </>
      ) : pharmacyOnly ? (
        !pharmacyOrdersLoading ? (
          <PharmacyOrderCartFooter
            pending={pendingPharmacyOrders}
            onNavigate={onClose}
          />
        ) : null
      ) : !pharmacyOrdersLoading && !hasPharmacyOrders ? (
        <div className="flex-1 flex flex-col items-center justify-center p-4 text-center">
          <ShoppingCart className="h-12 w-12 text-muted-foreground mb-4" />
          <h3 className="text-lg font-medium mb-2">Your cart is empty</h3>
          <p className="text-sm text-muted-foreground mb-6">
            Looks like you haven&apos;t added any marketplace items yet.
          </p>
          <Button onClick={handleStartShopping}>Start shopping</Button>
        </div>
      ) : null}
    </div>
  );
};

export default CartPreview;
