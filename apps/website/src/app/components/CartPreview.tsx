import React, { useState, useEffect } from 'react';
import { ScrollArea } from './ui/scroll-area';
import { useCart } from '../contexts/CartContext';
import { Button } from './ui/button';
import { ShoppingCart } from 'lucide-react';
import { CartItem } from './cart/CartItem';
import CartFooter from './cart/CartFooter';
import { useNavigate } from 'react-router-dom';

const CartPreview = ({ onClose }: { onClose?: () => void }) => {
  const navigate = useNavigate();
  const [cartItems, setCartItems] = useState<any[]>([]);
  
  try {
    // Try to use the cart context
    const { state } = useCart();
    
    // Update local state when the cart context changes
    useEffect(() => {
      if (state?.items) {
        setCartItems(state.items);
      }
    }, [state]);
  } catch (error) {
    // If outside of CartProvider, keep using the empty cartItems array
  }
  
  const handleStartShopping = () => {
    if (onClose) {
      onClose();
    }
    navigate('/products');
  };
  
  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-3 border-b">
        <h2 className="text-lg">Your Cart</h2>
        <p className="text-sm text-gray-600">
          {cartItems.length} {cartItems.length === 1 ? 'item' : 'items'}
        </p>
      </div>
      
      {cartItems.length > 0 ? (
        <>
          <ScrollArea className="flex-1 p-4">
            <div className="space-y-4">
              {cartItems.map((item) => (
                <CartItem key={item.id} item={item} />
              ))}
            </div>
          </ScrollArea>
          
          <div className="p-4 mt-auto">
            <CartFooter />
          </div>
        </>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center p-4 text-center">
          <ShoppingCart className="h-12 w-12 text-gray-400 mb-4" />
          <h3 className="text-lg mb-2">Your cart is empty</h3>
          <p className="text-sm text-gray-600 mb-6">
            Looks like you haven't added any items to your cart yet.
          </p>
          <Button 
            onClick={handleStartShopping}
            className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white shadow-lg"
          >
            Start Shopping
          </Button>
        </div>
      )}
    </div>
  );
};

export default CartPreview;