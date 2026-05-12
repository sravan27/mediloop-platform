// EMERGENCY LOADER - Plain JavaScript, no modules, no TypeScript
// This runs FIRST and sets up everything before React loads

(function() {
  'use strict';
  
  console.log('[Mediloop Emergency Loader] Starting...');
  
  // Define global environment FIRST
  window.__VITE_ENV__ = {
    DEV: false,
    PROD: true,
    MODE: 'production',
    SSR: false,
    BASE_URL: '/'
  };
  
  console.log('[Mediloop Emergency Loader] Environment configured:', window.__VITE_ENV__);
  
  // Attempt to polyfill import.meta for cached modules
  // This is a heuristic approach since we can't directly modify import.meta
  try {
    // Store the environment in multiple places
    window.VITE_ENV = window.__VITE_ENV__;
    window.env = window.__VITE_ENV__;
    
    // Add to global scope
    if (typeof globalThis !== 'undefined') {
      globalThis.__VITE_ENV__ = window.__VITE_ENV__;
    }
    
    console.log('[Mediloop Emergency Loader] Global environment variables set');
  } catch (err) {
    console.warn('[Mediloop Emergency Loader] Failed to set some globals:', err);
  }
  
  console.log('[Mediloop Emergency Loader] Ready. Loading React application...');
})();
