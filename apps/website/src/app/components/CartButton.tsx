import { ShoppingCart } from "lucide-react";
import { Button } from "./ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "./ui/sheet";
import CartPreview from "./CartPreview";
import { useCart } from "../contexts/CartContext";
import { useEffect, useState } from "react";
import { getCartCount } from "../utils/cartUtils";

interface CartButtonProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

const CartButton = ({ isOpen, onOpenChange }: CartButtonProps) => {
  const { state } = useCart();
  const [itemCount, setItemCount] = useState(0);
  
  // Calculate item count whenever cart state changes
  useEffect(() => {
    if (state?.items) {
      const count = getCartCount(state.items);
      setItemCount(count);
    }
  }, [state]);

  // Listen for custom closeCart event
  useEffect(() => {
    const handleCloseCart = () => {
      onOpenChange(false);
    };
    
    window.addEventListener('closeCart', handleCloseCart);
    return () => {
      window.removeEventListener('closeCart', handleCloseCart);
    };
  }, [onOpenChange]);

  return (
    <Sheet open={isOpen} onOpenChange={onOpenChange}>
      <Button 
        variant="ghost"
        size="icon" 
        className="relative hover:bg-gray-100"
        onClick={() => onOpenChange(true)}
      >
        <ShoppingCart className="h-5 w-5 text-gray-700" />
        {itemCount > 0 && (
          <span className="absolute -top-1 -right-1 bg-purple-600 text-white text-xs rounded-full h-5 w-5 flex items-center justify-center">
            {itemCount}
          </span>
        )}
      </Button>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Shopping Cart</SheetTitle>
          <SheetDescription>
            Review and manage your items in the cart
          </SheetDescription>
        </SheetHeader>
        <CartPreview onClose={() => onOpenChange(false)} />
      </SheetContent>
    </Sheet>
  );
};

export default CartButton;