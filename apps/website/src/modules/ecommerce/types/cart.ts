export interface CartItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  image_url?: string;
  category?: string;
}

export interface BoostCartItem extends Omit<CartItem, "quantity"> {
  type: "boost";
  boost_type: "top-position" | "first-position";
  duration: string;
}

export interface PlanCartItem extends CartItem {
  type: "plan";
  interval: string;
  features: string[];
}
