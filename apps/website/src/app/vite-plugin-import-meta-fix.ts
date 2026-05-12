import { Plugin } from 'vite';

export function importMetaFixPlugin(): Plugin {
  return {
    name: 'import-meta-fix',
    enforce: 'pre',
    transform(code, id) {
      // Process ALL files, including node_modules
      // The error might be coming from a dependency
      
      // Replace all import.meta.env access with window.__VITE_ENV__
      if (code.includes('import.meta')) {
        let transformedCode = code;
        
        // Replace specific property access FIRST (more specific patterns)
        transformedCode = transformedCode.replace(
          /import\.meta\.env\.DEV/g,
          '(window.__VITE_ENV__?.DEV ?? false)'
        );
        transformedCode = transformedCode.replace(
          /import\.meta\.env\.PROD/g,
          '(window.__VITE_ENV__?.PROD ?? true)'
        );
        transformedCode = transformedCode.replace(
          /import\.meta\.env\.MODE/g,
          '(window.__VITE_ENV__?.MODE ?? "production")'
        );
        transformedCode = transformedCode.replace(
          /import\.meta\.env\.SSR/g,
          '(window.__VITE_ENV__?.SSR ?? false)'
        );
        transformedCode = transformedCode.replace(
          /import\.meta\.env\.BASE_URL/g,
          '(window.__VITE_ENV__?.BASE_URL ?? "/")'
        );
        
        // Replace generic import.meta.env access
        transformedCode = transformedCode.replace(
          /import\.meta\.env(?!\.)/g,
          '(window.__VITE_ENV__ ?? {})'
        );

        return {
          code: transformedCode,
          map: null
        };
      }

      return null;
    }
  };
}