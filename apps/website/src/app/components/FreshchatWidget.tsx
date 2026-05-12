import { useEffect } from 'react';

declare global {
  interface Window {
    fcWidget?: {
      init: (config: any) => void;
      open: () => void;
      close: () => void;
      show: () => void;
      hide: () => void;
      destroy: () => void;
      setExternalId: (userId: string) => void;
      on: (event: string, callback: () => void) => void;
      user: {
        setProperties: (properties: any) => void;
        setFirstName: (name: string) => void;
        setLastName: (name: string) => void;
        setEmail: (email: string) => void;
        setPhone: (phone: string) => void;
      };
    };
  }
}

/**
 * Freshchat Widget Component
 * 
 * Displays an AI-powered chat widget on your website for real-time customer support.
 * 
 * Setup Instructions:
 * 1. Sign up at https://www.freshworks.com/live-chat-software/
 * 2. Go to Admin Settings → Web Messenger
 * 3. Copy your widget token
 * 4. Replace YOUR_FRESHCHAT_TOKEN below with your actual token
 * 5. Add this component to your App.tsx layout
 * 
 * Features:
 * - AI-powered chatbot (Freddy AI)
 * - Real-time messaging with support agents
 * - Proactive campaigns
 * - Rich messaging (images, files, quick replies)
 * - Mobile-responsive
 */
export function FreshchatWidget() {
  useEffect(() => {
    // Skip initialization if already loaded
    if (window.fcWidget) {
      return;
    }

    // Initialize Freshchat
    function initFreshChat() {
      if (!window.fcWidget) return;

      window.fcWidget.init({
        token: "YOUR_FRESHCHAT_TOKEN", // Replace with your token from Freshchat dashboard
        host: "https://wchat.freshchat.com",
        config: {
          headerProperty: {
            backgroundColor: '#0d9488', // Mediloop teal-600
            foregroundColor: '#ffffff',
            hideChatButton: false,
          },
          content: {
            placeholders: {
              search_field: 'Search for help...',
              reply_field: 'Type your message...',
            },
            headers: {
              chat: 'Chat with Mediloop Support',
              chat_help: 'We typically reply in a few minutes',
            },
            actions: {
              csat_yes: 'Yes 👍',
              csat_no: 'No 👎',
            },
          },
        },
        onInit: () => {
          console.log('Freshchat widget initialized');
        },
      });

      // Optional: Listen to widget events
      window.fcWidget.on('widget:opened', () => {
        console.log('Chat widget opened');
      });

      window.fcWidget.on('widget:closed', () => {
        console.log('Chat widget closed');
      });
    }

    // Load Freshchat script
    const script = document.createElement('script');
    script.src = 'https://wchat.freshchat.com/js/widget.js';
    script.async = true;
    script.defer = true;
    script.onload = initFreshChat;
    script.onerror = () => {
      console.error('Failed to load Freshchat widget');
    };
    
    document.head.appendChild(script);

    // Cleanup function
    return () => {
      if (window.fcWidget) {
        try {
          window.fcWidget.destroy();
        } catch (error) {
          console.error('Error destroying Freshchat widget:', error);
        }
      }
      if (document.head.contains(script)) {
        document.head.removeChild(script);
      }
    };
  }, []);

  return null; // Widget renders itself
}

/**
 * Helper function to set user context after login
 * Call this function when a user logs in to provide personalized support
 * 
 * Example usage:
 * ```tsx
 * import { setFreshchatUser } from './components/FreshchatWidget';
 * 
 * // After successful login
 * setFreshchatUser({
 *   id: user.id,
 *   firstName: user.firstName,
 *   lastName: user.lastName,
 *   email: user.email,
 *   phone: user.phone,
 *   accountType: 'Patient', // or 'Doctor', 'Pharmacist'
 *   plan: user.subscriptionType,
 * });
 * ```
 */
export function setFreshchatUser(userData: {
  id: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  accountType?: string;
  plan?: string;
  [key: string]: any;
}) {
  if (!window.fcWidget) {
    console.warn('Freshchat widget not initialized yet');
    return;
  }

  try {
    // Set external user ID
    window.fcWidget.setExternalId(userData.id);

    // Set user properties
    const properties: any = {};
    
    if (userData.accountType) properties.accountType = userData.accountType;
    if (userData.plan) properties.plan = userData.plan;

    // Add any custom properties
    Object.keys(userData).forEach(key => {
      if (!['id', 'firstName', 'lastName', 'email', 'phone', 'accountType', 'plan'].includes(key)) {
        properties[key] = userData[key];
      }
    });

    if (userData.firstName) window.fcWidget.user.setFirstName(userData.firstName);
    if (userData.lastName) window.fcWidget.user.setLastName(userData.lastName);
    if (userData.email) window.fcWidget.user.setEmail(userData.email);
    if (userData.phone) window.fcWidget.user.setPhone(userData.phone);
    
    if (Object.keys(properties).length > 0) {
      window.fcWidget.user.setProperties(properties);
    }

    console.log('Freshchat user context updated');
  } catch (error) {
    console.error('Error setting Freshchat user:', error);
  }
}

/**
 * Helper function to open the chat widget programmatically
 * 
 * Example usage:
 * ```tsx
 * import { openFreshchat } from './components/FreshchatWidget';
 * 
 * <Button onClick={openFreshchat}>
 *   Need Help?
 * </Button>
 * ```
 */
export function openFreshchat() {
  if (window.fcWidget) {
    window.fcWidget.open();
  } else {
    console.warn('Freshchat widget not available');
  }
}

/**
 * Helper function to close the chat widget programmatically
 */
export function closeFreshchat() {
  if (window.fcWidget) {
    window.fcWidget.close();
  }
}

/**
 * Helper function to show the chat widget
 */
export function showFreshchat() {
  if (window.fcWidget) {
    window.fcWidget.show();
  }
}

/**
 * Helper function to hide the chat widget
 */
export function hideFreshchat() {
  if (window.fcWidget) {
    window.fcWidget.hide();
  }
}
