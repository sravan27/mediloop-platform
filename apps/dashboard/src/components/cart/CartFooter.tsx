
import React from 'react';
import { Button } from '@/components/ui/button';
import { useCart } from '@/contexts/CartContext';
import { useCurrency } from '@/contexts/CurrencyContext';
import { getCartTotal } from '@/utils/cartUtils';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/auth/useAuth';
import { useSupabaseClient } from '@supabase/auth-helpers-react';
import { toast } from '@/components/ui/use-toast';
import { CartItem, BoostCartItem, PlanCartItem } from '@/types/cart';

const CartFooter = () => {
  const { state } = useCart();
  const { formatCurrency } = useCurrency();
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated } = useAuth();
  const supabase = useSupabaseClient();
  
  const cartTotal = getCartTotal(state.items);
  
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
      // Transform items for API
      const apiItems = state.items.map(item => {
        // Handle different item types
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
        // Regular cart item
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
        // Redirect to Stripe checkout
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
    // Close the cart drawer/modal if it exists
    const closeCartEvent = new CustomEvent('closeCart');
    window.dispatchEvent(closeCartEvent);
    
    // Check if we're on a product detail page or not on products page at all
    const isProductsListPage = location.pathname === '/products' || location.pathname === '/products/';
    
    // Only navigate if we're not on the products list page
    if (!isProductsListPage) {
      navigate('/products');
    }
  };
  
  return (
    <div className="border-t pt-4">
      <div className="flex justify-between mb-4">
        <span className="font-medium">Total</span>
        <span className="font-bold">{formatCurrency(cartTotal)}</span>
      </div>
      
      <div className="space-y-2">
        <Button 
          className="w-full" 
          size="lg"
          onClick={handleCheckout}
        >
          Checkout
        </Button>
        
        <Button 
          variant="outline" 
          className="w-full" 
          size="lg"
          onClick={handleContinueShopping}
        >
          Continue Shopping
        </Button>
      </div>
    </div>
  );
};

export default CartFooter;
