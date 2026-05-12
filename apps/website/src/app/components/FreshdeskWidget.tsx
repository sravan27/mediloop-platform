import { useEffect } from 'react';

declare global {
  interface Window {
    fwSettings?: {
      widget_id: string;
      locale: string;
    };
    FreshworksWidget?: any;
  }
}

export function FreshdeskWidget() {
  useEffect(() => {
    // TODO: Replace 'YOUR_WIDGET_ID' with your actual Freshdesk Widget ID
    // Get this from: Freshdesk Admin → Channels → Messaging → Web Widget
    const WIDGET_ID = 'YOUR_WIDGET_ID';
    
    // Skip if widget ID not configured yet
    if (WIDGET_ID === 'YOUR_WIDGET_ID') {
      console.warn('Freshdesk Widget ID not configured. Please update WIDGET_ID in FreshdeskWidget.tsx');
      return;
    }

    // Initialize Freshdesk settings
    window.fwSettings = {
      widget_id: WIDGET_ID,
      locale: 'en' // Change to 'fr' for French, or detect user language
    };

    // Initialize widget function queue
    if (typeof window.FreshworksWidget !== 'function') {
      const freshworksWidget: any = function () {
        freshworksWidget.q.push(arguments);
      };
      freshworksWidget.q = [];
      window.FreshworksWidget = freshworksWidget;
    }

    // Load Freshdesk widget script
    const script = document.createElement('script');
    script.src = `https://widget.freshworks.com/widgets/${WIDGET_ID}.js`;
    script.async = true;
    script.defer = true;
    
    script.onload = () => {
      // Customize widget appearance to match Mediloop branding
      if (window.FreshworksWidget) {
        // Set custom labels
        window.FreshworksWidget('setLabels', {
          en: {
            banner: "Hi! How can we help you today?",
            launcher: "Need Help?",
          },
          fr: {
            banner: "Bonjour! Comment pouvons-nous vous aider?",
            launcher: "Besoin d'aide?",
          }
        });

        // Set Mediloop theme colors
        window.FreshworksWidget('setSettings', {
          theme: {
            color: "#0d9488", // Teal-600 from Mediloop brand
            headerProperty: {
              backgroundColor: "#0d9488",
              foregroundColor: "#FFFFFF",
              backgroundImage: ""
            }
          },
          launcher: {
            type: "icon", // or "label" for text button
          }
        });

        // Optionally hide widget on specific pages
        // window.FreshworksWidget('hide', 'launcher');
        
        // Show widget
        window.FreshworksWidget('show', 'launcher');
      }
    };

    document.body.appendChild(script);

    return () => {
      // Cleanup on unmount
      if (script.parentNode) {
        document.body.removeChild(script);
      }
    };
  }, []);

  // Widget renders itself, no need for JSX
  return null;
}

/**
 * SETUP INSTRUCTIONS:
 * 
 * 1. Sign up for Freshdesk at https://freshdesk.com
 * 2. Go to Admin → Channels → Messaging
 * 3. Create a new Web Widget
 * 4. Copy your Widget ID
 * 5. Replace 'YOUR_WIDGET_ID' in this file with your actual Widget ID
 * 6. Add <FreshdeskWidget /> to your App.tsx Layout component
 * 
 * Optional customizations:
 * - Change locale based on user language preference
 * - Customize colors to match your brand
 * - Show/hide on specific pages
 * - Pre-populate user information if logged in
 * 
 * Example with user data:
 * 
 * window.FreshworksWidget('identify', 'ticketForm', {
 *   name: 'User Name',
 *   email: 'user@example.com',
 *   phone: '+352123456789'
 * });
 */
