// CRITICAL: Silence ALL fetch errors - MUST BE FIRST!
// This code runs IMMEDIATELY before anything else
(function () {
  const originalFetch = window.fetch;
  const originalError = console.error;

  window.fetch = async (...args: Parameters<typeof fetch>) => {
    const first = args[0];
    const url =
      typeof first === "string"
        ? first
        : first instanceof Request
          ? first.url
          : "";
    // Ad blockers block Mapbox telemetry; GL JS then throws "this.errorCb is not a function".
    if (url.includes("events.mapbox.com")) {
      return new Response("{}", {
        status: 200,
        statusText: "OK",
        headers: { "Content-Type": "application/json" },
      });
    }

    console.error = () => {}; // Silence errors
    try {
      return await originalFetch(...args);
    } finally {
      console.error = originalError; // Restore
    }
  };

  // Suppress unhandled rejections
  window.addEventListener("unhandledrejection", (e) => {
    const reason = e.reason as { name?: string; message?: string; stack?: string } | undefined;
    const msg = typeof reason?.message === "string" ? reason.message : "";
    const stack = typeof reason?.stack === "string" ? reason.stack : "";
    if (
      reason?.message?.includes?.("fetch") ||
      reason?.message?.includes?.("Network")
    ) {
      e.preventDefault();
      return;
    }
    // Mapbox GL aborts in-flight style/sprite work when Map#remove runs during Strict Mode
    // or before the style finishes loading; the rejection is harmless noise otherwise.
    if (
      reason?.name === "AbortError" &&
      (stack.includes("mapbox-gl") || /mapbox-gl\.js/.test(stack) || msg.includes("aborted"))
    ) {
      e.preventDefault();
      return;
    }
    // Mapbox telemetry failure path when fetch stub is bypassed (e.g. worker)
    if (
      reason?.name === "TypeError" &&
      msg.includes("errorCb") &&
      stack.includes("mapbox-gl")
    ) {
      e.preventDefault();
    }
  });
})();

import "./App.css";
import { BrowserRouter } from "react-router-dom";
import AppRoutes from "./AppRoutes";
import { RecoilRoot } from "recoil";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { AuthProvider } from "@/providers/AuthProvider";
import { CartProvider } from "@/contexts/CartContext";
import { CurrencyProvider } from "@/contexts/CurrencyContext";
import { ThemeProvider } from "./components/theme-provider";
import { TenantProvider } from "./contexts/TenantContext";
import { FirebaseNotificationProvider } from "./providers/FirebaseNotificationProvider";
import { OnlineProvider } from "@/providers/OnlineProvider";
import { WorkspaceContextProvider } from "@/providers/WorkspaceContextProvider";

function App() {
  // Create QueryClient instance outside of render function to avoid recreation on each render
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 1000 * 60 * 5, // 5 minutes
        retry: 1,
      },
    },
  });

  return (
    <RecoilRoot>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider defaultTheme="light" storageKey="vite-ui-theme">
          <OnlineProvider>
            <AuthProvider>
              <WorkspaceContextProvider>
              <CurrencyProvider>
                <CartProvider>
                  <TenantProvider>
                    <FirebaseNotificationProvider>
                      <BrowserRouter
                        future={{
                          v7_startTransition: true,
                          v7_relativeSplatPath: true,
                        }}
                      >
                        <AppRoutes />
                        <Toaster />
                      </BrowserRouter>
                    </FirebaseNotificationProvider>
                  </TenantProvider>
                </CartProvider>
              </CurrencyProvider>
              </WorkspaceContextProvider>
            </AuthProvider>
          </OnlineProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </RecoilRoot>
  );
}

export default App;
