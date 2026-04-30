// Auth system toggle configuration
export interface AuthToggleConfig {
  useNewAuthService: boolean;
  allowRuntimeToggle: boolean;
}

const DEFAULT_CONFIG: AuthToggleConfig = {
  useNewAuthService: true, // Default to legacy system for safety
  allowRuntimeToggle: true, // Allow runtime switching via localStorage
};

export const getAuthToggleConfig = (): AuthToggleConfig => {
  if (typeof window === "undefined") {
    return DEFAULT_CONFIG;
  }

  // Check localStorage for runtime toggle
  const runtimeToggle = localStorage.getItem("auth-system-toggle");
  if (runtimeToggle !== null) {
    return {
      ...DEFAULT_CONFIG,
      useNewAuthService: runtimeToggle === "new",
    };
  }

  return DEFAULT_CONFIG;
};

export const setAuthSystemToggle = (useNew: boolean) => {
  if (typeof window !== "undefined") {
    localStorage.setItem("auth-system-toggle", useNew ? "new" : "legacy");
    if (import.meta.env.DEV) {
      console.debug(`Auth system switched to: ${useNew ? "new" : "legacy"}`);
    }
    // Trigger storage event to update other components
    window.dispatchEvent(new Event("storage"));
  }
};

// Global functions for browser console debugging
const setupGlobalFunctions = () => {
  if (typeof window === "undefined") return;

  const w = window as unknown as { __mediloopAuthToggleSetup?: boolean };
  if (w.__mediloopAuthToggleSetup) return;
  w.__mediloopAuthToggleSetup = true;

  // Define the toggle function
  const toggleAuthSystem = (useNew: boolean) => {
    if (import.meta.env.DEV) {
      console.debug(
        `toggleAuthSystem(${useNew}) — refresh the page to apply`,
      );
    }
    setAuthSystemToggle(useNew);
  };

  // Define the config getter
  const getAuthConfig = () => {
    return getAuthToggleConfig();
  };

  // Attach to window with error handling
  try {
    (window as any).toggleAuthSystem = toggleAuthSystem;
    (window as any).getAuthConfig = getAuthConfig;

    if (import.meta.env.DEV) {
      console.debug(
        "Auth console helpers: toggleAuthSystem(true|false), getAuthConfig()",
      );
    }
  } catch (error) {
    console.error("Error setting up global auth functions:", error);
  }
};

// Set up global functions once (guard inside avoids duplicate logs in dev)
setupGlobalFunctions();
