
import React, { useEffect, useMemo, useState } from 'react';
import {
  Button,
  ShoppingCartFooter,
  ShoppingCartPreview,
  getShoppingCartTotal,
  toShoppingCartLine,
} from '@mediloop/ui';
import { useCart } from '@/contexts/CartContext';
import { useCurrency } from '@/contexts/CurrencyContext';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/auth/useAuth';
import { useSupabaseClient } from '@supabase/auth-helpers-react';
import { toast } from '@/components/ui/use-toast';
import { PlanCartItem } from '@/types/cart';
import {
  PharmacyOrderCartSection,
  PharmacyOrderCartFooter,
  usePendingPharmacyOrders,
} from '@/components/prescription-orders/PharmacyOrderCartSection';

const CartPreview = ({ onClose }: { onClose?: () => void }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { formatCurrency } = useCurrency();
  const { isAuthenticated } = useAuth();
  const supabase = useSupabaseClient();
  const { state, updateQuantity, removeFromCart } = useCart();
  const [cartItems, setCartItems] = useState<any[]>([]);
  const { pending: pendingPharmacyOrders, isLoading: pharmacyOrdersLoading } =
    usePendingPharmacyOrders();

  const lines = useMemo(
    () => cartItems.map((item) => toShoppingCartLine(item)),
    [cartItems],
  );
  const hasPharmacyOrders = pendingPharmacyOrders.length > 0;
  const hasMarketplaceItems = lines.length > 0;
  const pharmacyOnly = hasPharmacyOrders && !hasMarketplaceItems;

  useEffect(() => {
    if (state?.items) {
      setCartItems(state.items);
    }
  }, [state]);

  const handleStartShopping = () => {
    onClose?.();
    navigate('/products');
  };

  const handleCheckout = async () => {
    if (!isAuthenticated) {
      toast({
        title: "Authentication required",
        description: "Please login to proceed with checkout",
        variant: "destructive",
      });
      navigate('/login');
      return;
    }

    if (state.items.length === 0) {
      toast({
        title: "Empty Cart",
        description: "Please add items to your cart before checkout",
        variant: "destructive",
      });
      return;
    }

    const hasLegacyBoost = state.items.some(
      (item) => "type" in item && item.type === "boost",
    );
    if (hasLegacyBoost) {
      toast({
        title: "Boost checkout unavailable",
        description:
          "Legacy Supabase boost purchases are deprecated. View the boost catalog under Upgrade → Boosts (activation coming soon).",
        variant: "destructive",
      });
      return;
    }

    try {
      const apiItems = state.items.map(item => {
        if ('type' in item) {
          if (item.type === 'boost') {
            throw new Error("Legacy boost cart items are deprecated");
          } else if (item.type === 'plan') {
            const planItem = item as PlanCartItem;
            return {
              id: planItem.id,
              name: planItem.name,
              price: planItem.price,
              type: 'plan',
              interval: planItem.interval,
              features: planItem.features,
              quantity: 1
            };
          }
        }
        return item;
      });

      const { data, error } = await supabase.functions.invoke('create-delivery-payment', {
        body: {
          items: apiItems,
          comment: ''
        }
      });

      if (error) throw error;

      if (data?.url) {
        window.location.href = data.url;
      } else {
        throw new Error('No checkout URL returned');
      }
    } catch (error) {
      console.error('Error creating checkout session:', error);
      toast({
        title: "Checkout Failed",
        description: "There was a problem initiating checkout. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleContinueShopping = () => {
    window.dispatchEvent(new CustomEvent('closeCart'));
    const isProductsListPage = location.pathname === '/products' || location.pathname === '/products/';
    if (!isProductsListPage) {
      navigate('/products');
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <PharmacyOrderCartSection
        onNavigate={onClose}
        mode={pharmacyOnly ? "pharmacy-only" : "mixed"}
      />

      {hasMarketplaceItems ? (
        <ShoppingCartPreview
          items={lines}
          onUpdateQuantity={updateQuantity}
          onRemoveItem={removeFromCart}
          formatPrice={formatCurrency}
          sectionTitle="Marketplace"
          footer={
            <ShoppingCartFooter
              totalFormatted={formatCurrency(getShoppingCartTotal(lines))}
            >
              <Button type="button" className="w-full" size="lg" onClick={handleCheckout}>
                Checkout
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                size="lg"
                onClick={handleContinueShopping}
              >
                Continue Shopping
              </Button>
            </ShoppingCartFooter>
          }
        />
      ) : pharmacyOnly ? (
        !pharmacyOrdersLoading ? (
          <PharmacyOrderCartFooter
            pending={pendingPharmacyOrders}
            onNavigate={onClose}
          />
        ) : null
      ) : !pharmacyOrdersLoading && !hasPharmacyOrders ? (
        <ShoppingCartPreview
          items={[]}
          onRemoveItem={() => undefined}
          emptyTitle="Your cart is empty"
          emptyDescription="Looks like you haven't added any marketplace items yet."
          emptyActionLabel="Start shopping"
          onEmptyAction={handleStartShopping}
        />
      ) : null}
    </div>
  );
};

export default CartPreview;
