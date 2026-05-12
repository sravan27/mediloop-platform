import { Plugin } from 'vite';

export function nuclearImportMetaFixPlugin(): Plugin {
  let transformCount = 0;
  
  return {
    name: 'nuclear-import-meta-fix',
    enforce: 'pre',
    
    config() {
      console.log('🔥 [NUCLEAR PLUGIN] Plugin loaded and config() called');
      return {};
    },
    
    configResolved(config) {
      console.log('🔥 [NUCLEAR PLUGIN] Config resolved, mode:', config.mode);
      console.log('🔥 [NUCLEAR PLUGIN] Command:', config.command);
    },
    
    buildStart() {
      console.log('🔥 [NUCLEAR PLUGIN] Build started');
      transformCount = 0;
    },
    
    transform(code, id) {
      // Log EVERY file that comes through
      if (transformCount < 20) { // Limit logging to first 20 to avoid spam
        console.log(`🔥 [NUCLEAR PLUGIN] Checking file ${transformCount + 1}:`, id);
      }
      
      // Check if this file has import.meta
      const hasImportMeta = code.includes('import.meta');
      
      if (hasImportMeta) {
        console.log('🔥🔥🔥 [NUCLEAR PLUGIN] FOUND import.meta in:', id);
        
        let transformedCode = code;
        let changesMade = false;
        
        // Ultra-aggressive replacements - order matters!
        const replacements = [
          // Specific env properties first
          { pattern: /import\.meta\.env\.DEV\b/g, replacement: 'false', name: 'DEV' },
          { pattern: /import\.meta\.env\.PROD\b/g, replacement: 'true', name: 'PROD' },
          { pattern: /import\.meta\.env\.MODE\b/g, replacement: '"production"', name: 'MODE' },
          { pattern: /import\.meta\.env\.SSR\b/g, replacement: 'false', name: 'SSR' },
          { pattern: /import\.meta\.env\.BASE_URL\b/g, replacement: '"/"', name: 'BASE_URL' },
          
          // Generic env (not followed by a dot)
          { 
            pattern: /import\.meta\.env(?!\.)/g, 
            replacement: '(window.__VITE_ENV__||(window.__VITE_ENV__={"DEV":false,"PROD":true,"MODE":"production","SSR":false,"BASE_URL":"/"}))', 
            name: 'env object' 
          },
          
          // HMR
          { pattern: /import\.meta\.hot\b/g, replacement: 'undefined', name: 'hot' },
          
          // URL
          { pattern: /import\.meta\.url\b/g, replacement: '"http://localhost:3000/"', name: 'url' },
          
          // Generic import.meta as last resort
          { 
            pattern: /import\.meta\b/g, 
            replacement: '(window.__IMPORT_META__||(window.__IMPORT_META__={"env":window.__VITE_ENV__||{"DEV":false,"PROD":true,"MODE":"production","SSR":false,"BASE_URL":"/"},"hot":undefined}))', 
            name: 'import.meta generic' 
          },
        ];
        
        for (const { pattern, replacement, name } of replacements) {
          const before = transformedCode;
          transformedCode = transformedCode.replace(pattern, replacement);
          if (transformedCode !== before) {
            console.log(`  ✅ Replaced ${name}`);
            changesMade = true;
          }
        }
        
        if (changesMade) {
          console.log(`🔥✅ [NUCLEAR PLUGIN] Transformed:`, id);
          transformCount++;
          
          return {
            code: transformedCode,
            map: null
          };
        } else {
          console.log(`  ⚠️ No changes made (patterns didn't match)`);
        }
      }
      
      return null;
    },
    
    transformIndexHtml(html) {
      console.log('🔥 [NUCLEAR PLUGIN] Transforming HTML');
      
      const polyfillScript = `
    <!-- NUCLEAR POLYFILL injected by plugin -->
    <script>
      (function() {
        console.log('[HTML POLYFILL] Initializing import.meta polyfill');
        
        window.__VITE_ENV__ = window.__VITE_ENV__ || {
          DEV: false,
          PROD: true,
          MODE: 'production',
          SSR: false,
          BASE_URL: '/'
        };
        
        window.__IMPORT_META__ = window.__IMPORT_META__ || {
          env: window.__VITE_ENV__,
          hot: undefined,
          url: 'http://localhost:3000/'
        };
        
        // Also set on globalThis if available
        if (typeof globalThis !== 'undefined') {
          globalThis.__VITE_ENV__ = window.__VITE_ENV__;
          globalThis.__IMPORT_META__ = window.__IMPORT_META__;
        }
        
        console.log('[HTML POLYFILL] ✅ Polyfill ready:', window.__VITE_ENV__);
      })();
    </script>
      `;
      
      const transformed = html.replace('<head>', '<head>' + polyfillScript);
      console.log('🔥✅ [NUCLEAR PLUGIN] HTML transformed');
      
      return transformed;
    },
    
    buildEnd() {
      console.log(`🔥 [NUCLEAR PLUGIN] Build ended. Transformed ${transformCount} files with import.meta`);
    }
  };
}
