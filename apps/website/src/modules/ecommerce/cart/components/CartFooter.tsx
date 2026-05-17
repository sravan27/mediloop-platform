import React from "react";
import { Button } from "@/components/ui/button";
import { useCart } from "../CartContext";
import { getCartTotal } from "../cartUtils";
import { useLocation } from "react-router-dom";
import { toast } from "sonner";

const CartFooter = () => {
  const { state } = useCart();
  const location = useLocation();
  const cartTotal = getCartTotal(state.items);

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
    window.dispatchEvent(new CustomEvent("closeCart"));
    const isProductsListPage =
      location.pathname === "/products" || location.pathname === "/products/";
    if (!isProductsListPage) {
      window.location.href = "#/products";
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
