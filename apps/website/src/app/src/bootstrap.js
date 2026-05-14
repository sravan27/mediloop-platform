// Plain JavaScript bootstrapper - NO TypeScript, NO modules, NO import.meta
// This file sets up the environment BEFORE React loads

(function() {
  'use strict';
  
  // Define the environment globally
  window.__VITE_ENV__ = {
    DEV: false,
    PROD: true,
    MODE: 'production',
    SSR: false,
    BASE_URL: '/'
  };
  
  // Patch import.meta for any modules that might use it
  const originalImport = window.import;
  
  // Create a safer environment
  console.log('[Mediloop] Bootstrap: Environment configured', window.__VITE_ENV__);
  
  // Now dynamically import and start React
  import('./index-1731715200.tsx').then(function() {
    console.log('[Mediloop] Bootstrap: React application loaded successfully');
  }).catch(function(error) {
    console.error('[Mediloop] Bootstrap: Failed to load React application:', error);
    // Show error to user
    const root = document.getElementById('root');
    if (root) {
      root.innerHTML = '<div style="padding: 20px; text-align: center; font-family: system-ui;"><h1>Loading Error</h1><p>Failed to load application. Please refresh the page.</p><pre style="text-align: left; background: #f5f5f5; padding: 10px; margin: 20px auto; max-width: 600px;">' + error.message + '</pre></div>';
    }
  });
})();
