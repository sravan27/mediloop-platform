
import { ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import CartPreview from "@/components/CartPreview";
import { useCart } from "@/contexts/CartContext";
import { useAuth } from "@/hooks/auth/useAuth";
import { useEffect, useState } from "react";
import { getCartCount } from "@/utils/cartUtils";
import {
  usePendingPharmacyOrderCount,
  usePendingPharmacyOrders,
} from "@/components/prescription-orders/PharmacyOrderCartSection";
import { cn } from "@/lib/utils";
import { chatAppHeaderIconButtonClass } from "@/lib/chatAppChrome";

interface CartButtonProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

const CartButton = ({ isOpen, onOpenChange }: CartButtonProps) => {
  // Use a try/catch to prevent errors when used outside a CartProvider
  const [itemCount, setItemCount] = useState(0);
  
  try {
    const { state } = useCart();
    // Use the utility function to calculate item count
    useEffect(() => {
      if (state?.items) {
        const count = getCartCount(state.items);
        setItemCount(count);
      }
    }, [state]);
  } catch (error) {
    // If using outside a CartProvider context, silently handle the error
    // Already using itemCount initialized as 0
  }

  const { isAuthenticated } = useAuth();
  const pendingPharmacyOrders = usePendingPharmacyOrderCount();
  const { pending } = usePendingPharmacyOrders();
  const badgeCount = itemCount + pendingPharmacyOrders;
  const sheetTitle =
    pending.length > 0 && itemCount === 0
      ? "Your pharmacy orders"
      : pending.length > 0
        ? "Cart & pharmacy orders"
        : "Shopping cart";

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
        variant="outline"
        size="icon"
        className={cn(
          chatAppHeaderIconButtonClass,
          "relative hover:bg-slate-50 border-slate-200 shadow-sm",
        )}
        onClick={() => onOpenChange(true)}
      >
        <ShoppingCart className="h-5 w-5 text-slate-700" />
        {badgeCount > 0 && (
          <span className="absolute right-2 top-1 grid h-5 w-5 place-items-center rounded-full bg-red-500 text-xs font-bold text-white">
            {badgeCount > 9 ? "9+" : badgeCount}
          </span>
        )}
      </Button>
      <SheetContent className="flex flex-col">
        <SheetHeader>
          <SheetTitle>{sheetTitle}</SheetTitle>
        </SheetHeader>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <CartPreview onClose={() => onOpenChange(false)} />
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default CartButton;
