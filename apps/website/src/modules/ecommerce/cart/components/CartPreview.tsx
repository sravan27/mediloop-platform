import React, { useEffect, useMemo, useState } from "react";
import {
  Button,
  ShoppingCartFooter,
  ShoppingCartPreview,
  formatEuroPrice,
  getShoppingCartTotal,
  toShoppingCartLine,
} from "@mediloop/ui";
import { useCart } from "../CartContext";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

const CartPreview = ({ onClose }: { onClose?: () => void }) => {
  const navigate = useNavigate();
  const { state, updateQuantity, removeFromCart } = useCart();
  const [cartItems, setCartItems] = useState<unknown[]>([]);

  const lines = useMemo(
    () => cartItems.map((item) => toShoppingCartLine(item as never)),
    [cartItems],
  );

  useEffect(() => {
    if (state?.items) {
      setCartItems(state.items);
    }
  }, [state]);

  const handleStartShopping = () => {
    onClose?.();
    navigate("/products");
  };

  const handleCheckout = async () => {
    if (state.items.length === 0) {
      toast.error("Empty Cart", {
        description: "Please add items to your cart before checkout",
      });
      return;
    }
    toast.success("Proceeding to checkout...");
  };

  const handleContinueShopping = () => {
    onClose?.();
    window.dispatchEvent(new CustomEvent("closeCart"));
    const isProductsListPage =
      window.location.hash.includes("/products") &&
      !window.location.hash.match(/\/products\/[^/]+/);
    if (!isProductsListPage) {
      navigate("/products");
    }
  };

  return (
    <ShoppingCartPreview
      items={lines}
      onUpdateQuantity={updateQuantity}
      onRemoveItem={removeFromCart}
      formatPrice={formatEuroPrice}
      onEmptyAction={handleStartShopping}
      footer={
        lines.length > 0 ? (
          <ShoppingCartFooter
            totalFormatted={formatEuroPrice(getShoppingCartTotal(lines))}
          >
            <Button
              type="button"
              className="w-full bg-teal-600 text-white shadow-lg hover:bg-teal-700"
              size="lg"
              onClick={handleCheckout}
            >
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
        ) : undefined
      }
    />
  );
};

export default CartPreview;
