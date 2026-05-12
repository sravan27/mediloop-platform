// ABSOLUTE MINIMAL TEST - No imports except React
console.log('[TEST ENTRY] Starting minimal test');
console.log('[TEST ENTRY] window.__VITE_ENV__:', window.__VITE_ENV__);

import React from 'react';
import ReactDOM from 'react-dom/client';

console.log('[TEST ENTRY] React imported successfully');

const root = document.getElementById('root');
if (root) {
  ReactDOM.createRoot(root).render(
    React.createElement('div', { style: { padding: '50px', textAlign: 'center', fontFamily: 'sans-serif' } },
      React.createElement('h1', { style: { color: '#10b981' } }, '✅ SUCCESS!'),
      React.createElement('p', null, 'React loaded successfully without errors.'),
      React.createElement('p', { style: { marginTop: '20px', color: '#666' } }, 
        'Environment: ', JSON.stringify(window.__VITE_ENV__)
      )
    )
  );
  console.log('[TEST ENTRY] ✅ Rendered successfully');
} else {
  console.error('[TEST ENTRY] ❌ Root element not found');
}
