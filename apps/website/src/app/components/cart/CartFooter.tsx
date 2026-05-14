import React from 'react';
import { Button } from '../ui/button';
import { useCart } from '../../contexts/CartContext';
import { getCartTotal } from '../../utils/cartUtils';
import { useNavigate, useLocation } from 'react-router-dom';
import { toast } from 'sonner';

const CartFooter = () => {
  const { state } = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  
  const cartTotal = getCartTotal(state.items);
  
  const handleCheckout = async () => {
    if (state.items.length === 0) {
      toast.error("Empty Cart", {
        description: "Please add items to your cart before checkout",
      });
      return;
    }
    
    // For now, just show a toast - you can implement Stripe checkout later
    toast.success("Proceeding to checkout...");
    
    // TODO: Implement Stripe checkout integration
    // Example from your code:
    // const { data, error } = await supabase.functions.invoke('create-delivery-payment', {
    //   body: { items: apiItems, comment: '' }
    // });
  };
  
  const handleContinueShopping = () => {
    // Close the cart drawer/modal if it exists
    const closeCartEvent = new CustomEvent('closeCart');
    window.dispatchEvent(closeCartEvent);
    
    // Check if we're on a product detail page or not on products page at all
    const isProductsListPage = location.pathname === '/products' || location.pathname === '/products/';
    
    // Only navigate if we're not on the products list page
    if (!isProductsListPage) {
      window.location.href = '#/products';
    }
  };
  
  return (
    <div className="border-t pt-4">
      <div className="flex justify-between mb-4">
        <span>Total</span>
        <span>€{cartTotal.toFixed(2)}</span>
      </div>
      
      <div className="space-y-2">
        <Button 
          className="w-full bg-teal-600 hover:bg-teal-700 text-white shadow-lg" 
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