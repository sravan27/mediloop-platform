import { Plugin } from 'vite';

export function aggressiveImportMetaFixPlugin(): Plugin {
  return {
    name: 'aggressive-import-meta-fix',
    enforce: 'pre', // Run before other plugins
    
    // Transform ALL code, no exceptions
    transform(code, id) {
      // Check if code contains import.meta
      if (!code.includes('import.meta')) {
        return null;
      }

      console.log(`[AGGRESSIVE FIX] Transforming: ${id}`);
      
      let transformedCode = code;
      
      // Replace ALL variations of import.meta access
      // Order matters: most specific first!
      
      // Specific env properties
      transformedCode = transformedCode.replace(
        /import\.meta\.env\.DEV\b/g,
        'false'
      );
      
      transformedCode = transformedCode.replace(
        /import\.meta\.env\.PROD\b/g,
        'true'
      );
      
      transformedCode = transformedCode.replace(
        /import\.meta\.env\.MODE\b/g,
        '"production"'
      );
      
      transformedCode = transformedCode.replace(
        /import\.meta\.env\.SSR\b/g,
        'false'
      );
      
      transformedCode = transformedCode.replace(
        /import\.meta\.env\.BASE_URL\b/g,
        '"/"'
      );
      
      // Generic env access (but not followed by a dot - that's covered above)
      transformedCode = transformedCode.replace(
        /import\.meta\.env(?!\.)/g,
        '({"DEV":false,"PROD":true,"MODE":"production","SSR":false,"BASE_URL":"/"})'
      );
      
      // Hot module replacement (HMR) - replace with no-op
      transformedCode = transformedCode.replace(
        /import\.meta\.hot/g,
        'undefined'
      );
      
      // Generic import.meta access (catch-all)
      transformedCode = transformedCode.replace(
        /import\.meta(?!\.env|\.hot)/g,
        '({"env":{"DEV":false,"PROD":true,"MODE":"production","SSR":false,"BASE_URL":"/"}})'
      );
      
      if (transformedCode !== code) {
        console.log(`[AGGRESSIVE FIX] ✅ Transformed ${id}`);
      }

      return {
        code: transformedCode,
        map: null
      };
    },
    
    // Also handle HTML transformation to inject polyfill
    transformIndexHtml(html) {
      // Inject a script at the very beginning
      const polyfillScript = `
        <script>
          // Ultra-aggressive polyfill - runs before ANYTHING else
          (function() {
            console.log('[POLYFILL] Setting up import.meta polyfill');
            
            // Create a global that modules can access
            window.__IMPORT_META__ = {
              env: {
                DEV: false,
                PROD: true,
                MODE: 'production',
                SSR: false,
                BASE_URL: '/'
              },
              hot: undefined
            };
            
            // Also set __VITE_ENV__ for compatibility
            window.__VITE_ENV__ = window.__IMPORT_META__.env;
            
            console.log('[POLYFILL] ✅ Polyfill ready');
          })();
        </script>
      `;
      
      return html.replace('<head>', '<head>' + polyfillScript);
    }
  };
}
