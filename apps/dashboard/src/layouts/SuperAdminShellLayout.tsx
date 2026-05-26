/**
 * Superadmin portal routes — same unified shell as pharmacy (sidebar, header, right drawer).
 */

import { Outlet } from "react-router-dom";
import UnifiedLayoutTemplate from "@/components/layout/UnifiedLayoutTemplate";
import { MessagesAboutProvider } from "@/contexts/MessagesAboutContext";
import { CartProvider } from "@/contexts/CartContext";

export default function SuperAdminShellLayout() {
  return (
    <CartProvider>
      <MessagesAboutProvider>
        <UnifiedLayoutTemplate>
          <Outlet />
        </UnifiedLayoutTemplate>
      </MessagesAboutProvider>
    </CartProvider>
  );
}
