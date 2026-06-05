
import React from 'react';
import { CartLineItem, toShoppingCartLine } from '@mediloop/ui';
import { CartItem as CartItemType, BoostCartItem, PlanCartItem } from "@/types/cart";
import { useCart } from "@/contexts/CartContext";

interface CartItemProps {
  item: CartItemType | BoostCartItem | PlanCartItem;
}

export const CartItem: React.FC<CartItemProps> = ({ item }) => {
  const { updateQuantity, removeFromCart } = useCart();

  return (
    <CartLineItem
      item={toShoppingCartLine(item)}
      onUpdateQuantity={updateQuantity}
      onRemoveItem={removeFromCart}
    />
  );
};
