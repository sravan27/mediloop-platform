// EMERGENCY CDN BRIDGE
// This file helps transition from CDN React to module-based app
// It uses the already-loaded React from CDN

console.log('[EMERGENCY CDN BRIDGE] Starting...');
console.log('[EMERGENCY CDN BRIDGE] React from CDN:', typeof window.React);
console.log('[EMERGENCY CDN BRIDGE] ReactDOM from CDN:', typeof window.ReactDOM);

// Import only the App component, using CDN React
import App from '../App.tsx';
import '../../styles/globals.css';

console.log('[EMERGENCY CDN BRIDGE] App imported successfully');
console.log('[EMERGENCY CDN BRIDGE] App:', App);

// Use the CDN React to render our App
const root = document.getElementById('root');
if (root && window.ReactDOM && window.React) {
  console.log('[EMERGENCY CDN BRIDGE] Rendering with CDN React...');
  
  // Clear the CDN test message
  window.ReactDOM.createRoot(root).render(
    window.React.createElement(App)
  );
  
  console.log('[EMERGENCY CDN BRIDGE] ✅ App rendered successfully with CDN React!');
} else {
  console.error('[EMERGENCY CDN BRIDGE] ❌ Missing requirements');
}
