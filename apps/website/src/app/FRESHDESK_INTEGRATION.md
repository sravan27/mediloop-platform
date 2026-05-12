# Freshdesk & Freshchat Integration Guide for Mediloop

## Overview

This guide covers both **Freshdesk** and **Freshchat** - two separate Freshworks products that serve different purposes:

- **Freshdesk**: Full helpdesk/ticketing system with email, phone, and basic chat support
- **Freshchat**: Dedicated AI-powered live chat and messaging platform

## 🤔 Which One Do You Need?

### **🆓 RECOMMENDED: Start with Freshdesk FREE Tier**
✅ **Completely FREE** for up to 10 agents  
✅ **AI chatbot included** (basic Freddy AI)  
✅ **Widget on homepage** and all pages  
✅ **Full ticketing system**  
✅ **Email support**  
✅ **Knowledge base**  
✅ **No credit card required**  
⚠️ AI is more basic than Freshchat  
⚠️ Has Freshdesk branding on widget  

**Perfect for**: Starting out, validating support needs, small teams

---

### Upgrade to Freshchat when you want:
✅ Advanced AI-powered chatbot  
✅ Proactive chat campaigns  
✅ Mobile in-app messaging  
✅ Remove branding  
✅ Custom conversation flows  
💰 **Cost**: From $15/agent/month (21-day free trial)

### Upgrade to Freshdesk Pro when you want:
✅ Advanced automation  
✅ Custom roles and SLA management  
✅ Advanced analytics  
✅ Remove branding  
✅ Better AI capabilities  
💰 **Cost**: From $49/agent/month

### Choose Both for enterprise solution:
✅ Best AI chat + comprehensive ticketing  
✅ Unified customer history  
✅ Maximum capabilities  
💰 **Cost**: ~$64/agent/month combined

**Recommended Path for Mediloop**: 
1. **Start FREE** with Freshdesk (now) → 2. **Add Freshchat** when you have 100+ daily users → 3. **Upgrade both** when you scale

---

# Part 1: Freshchat Integration (AI Chat Widget)

## What is Freshchat?

**Freshchat** is a modern messaging platform built for AI-powered conversations:

✅ **AI Chatbots**: Advanced Freddy AI for automated responses  
✅ **Live Chat**: Real-time conversations with support agents  
✅ **Proactive Messaging**: Trigger messages based on user behavior  
✅ **Campaign Manager**: Send targeted messages to users  
✅ **Rich Messaging**: Images, files, carousels, quick replies  
✅ **Mobile SDK**: In-app chat for iOS/Android apps  
✅ **IntelliAssign**: Smart routing to the right agent  

## Freshchat Setup for Mediloop

### 1. Create Freshchat Account

1. Sign up at [freshchat.com](https://www.freshworks.com/live-chat-software/)
2. Choose your workspace name (e.g., "Mediloop")
3. Select your industry: Healthcare
4. Set your website: https://mediloop.com

### 2. Install Freshchat Widget

#### A. Get Widget Code

1. Go to **Admin Settings → Web Messenger**
2. Click **"Install on your website"**
3. Copy the installation script

#### B. Create Freshchat Widget Component

Create `/components/FreshchatWidget.tsx`:

```tsx
import { useEffect } from 'react';

declare global {
  interface Window {
    fcWidget: {
      init: (config: any) => void;
      open: () => void;
      close: () => void;
      show: () => void;
      hide: () => void;
      setExternalId: (userId: string) => void;
      user: {
        setProperties: (properties: any) => void;
        setFirstName: (name: string) => void;
        setEmail: (email: string) => void;
      };
    };
  }
}

export function FreshchatWidget() {
  useEffect(() => {
    // Initialize Freshchat
    function initFreshChat() {
      window.fcWidget.init({
        token: "YOUR_FRESHCHAT_TOKEN", // Get from Freshchat dashboard
        host: "https://wchat.freshchat.com",
        config: {
          headerProperty: {
            backgroundColor: '#0d9488', // Mediloop teal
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
          },
        },
      });
    }

    // Load Freshchat script
    const script = document.createElement('script');
    script.src = 'https://wchat.freshchat.com/js/widget.js';
    script.async = true;
    script.defer = true;
    script.onload = initFreshChat;
    document.head.appendChild(script);

    return () => {
      // Cleanup
      if (document.head.contains(script)) {
        document.head.removeChild(script);
      }
    };
  }, []);

  return null; // Widget renders itself
}
```

#### C. Add to Your App

Update `/App.tsx`:

```tsx
import { FreshchatWidget } from "./components/FreshchatWidget";

function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-white">
      <Header />
      <main>{children}</main>
      <Footer />
      <CookieBanner />
      <ScrollToTop />
      <FreshchatWidget /> {/* Add this line */}
    </div>
  );
}
```

### 3. Configure AI Chatbot in Freshchat

1. Go to **Bots → Freddy AI**
2. Create a new bot
3. Set up **Intents** for common queries:
   - "How do I book a consultation?"
   - "Where is my prescription?"
   - "How do I track my medication delivery?"
   - "What are your operating hours?"
   - "How do I contact a doctor?"

4. Add **Conversation Flows**:
   - Greeting message
   - Quick reply buttons
   - Form collection (name, email, phone)
   - Escalation to human agent

5. **Enable Smart Plug**:
   - Automatically suggests articles from your Help Center
   - Links to booking page
   - Provides appointment status

### 4. Customize Freshchat Appearance

Match Mediloop branding:

```javascript
// In FreshchatWidget.tsx config
config: {
  headerProperty: {
    backgroundColor: '#0d9488', // Mediloop teal
    foregroundColor: '#ffffff',
    backgroundImage: 'url(YOUR_LOGO_URL)', // Optional
  },
  content: {
    headers: {
      chat: 'Mediloop Support 🏥',
      chat_help: 'We\'re here to help with your health needs',
    },
    actions: {
      csat_yes: 'Yes 👍',
      csat_no: 'No 👎',
      push_notify_yes: 'Yes',
      push_notify_no: 'No',
    },
  },
}
```

### 5. Set Up User Context (Optional)

Pass user data to Freshchat for personalized support:

```tsx
// After user logs in
if (window.fcWidget && user) {
  window.fcWidget.setExternalId(user.id);
  window.fcWidget.user.setProperties({
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    phone: user.phone,
    plan: 'Premium', // or user.subscriptionType
    accountType: 'Patient', // or 'Doctor', 'Pharmacist'
  });
}
```

### 6. Proactive Messaging Campaigns

Set up triggered messages:

1. **Welcome Message**: When user lands on homepage
2. **Booking Help**: If user stays on booking page for 30+ seconds
3. **Cart Abandonment**: If user adds prescription but doesn't checkout
4. **Re-engagement**: For users who haven't visited in 30 days

### 7. Integration with Help Center

Link Freshchat to your help articles:

1. Go to **Admin → Knowledge Base**
2. Add your help article URLs
3. Enable **Smart Plug** to suggest articles automatically
4. Articles appear in chat when relevant

### 8. Mobile App Integration (Future)

Freshchat provides native SDKs:
- iOS SDK
- Android SDK
- React Native SDK

When you build mobile apps, use these to provide in-app chat.

## Freshchat Pricing

- **Free Trial**: 21 days
- **Growth**: $15/agent/month (billed annually)
- **Pro**: $49/agent/month
- **Enterprise**: $79/agent/month

**Recommendation**: Start with Growth plan for 2-3 agents.

---

# Part 2: Freshdesk Integration (Full Helpdesk)

## What is Freshdesk?

Freshdesk is a comprehensive customer support platform that offers:

---

## 🚀 Quick Start (No Backend Required!)

**Important**: Freshdesk is a **standalone platform**. You do NOT need to build a support team system in your Mediloop backend!

**What happens:**
1. ✅ You create support team in Freshdesk (separate platform)
2. ✅ Add widget code to your Mediloop website
3. ✅ Users chat with AI bot on your website
4. ✅ Complex questions → Freshdesk creates ticket automatically
5. ✅ Your team responds via Freshdesk dashboard or email
6. ✅ User sees response in chat widget

**Backend integration is OPTIONAL** and only needed for advanced features like:
- Creating tickets from your app code
- Syncing user data automatically
- Displaying ticket status in your dashboard

For basic chatbot + support tickets, **just use Freshdesk alone!**

---

## Why Freshdesk is Perfect

### Why Freshdesk is Perfect for Mediloop:

✅ **Multi-channel Support**: Email, chat, phone, social media, and web forms
✅ **AI-Powered Chatbot**: Freddy AI can handle basic queries automatically
✅ **Ticketing System**: Organized ticket management with automation
✅ **Knowledge Base**: Integrates with your existing Help Center
✅ **Healthcare-Ready**: Used by many healthcare organizations
✅ **GDPR Compliant**: Important for patient data protection
✅ **Scalable Pricing**: Starts free, grows with your business

---

## Integration Steps

### 1. Set Up Freshdesk Account

1. Sign up at [freshdesk.com](https://freshdesk.com)
2. Choose a subdomain (e.g., `mediloop.freshdesk.com`)
3. Configure your support email (e.g., `support@mediloop.com`)
4. **Set up your team and agents (IN FRESHDESK, not your Mediloop backend)**:
   - Go to Admin → Team → Agents
   - Click "Add Agent"
   - Add team members with their email addresses
   - Assign roles: Administrator, Agent, or Custom roles
   - Set working hours and availability

**IMPORTANT**: The support team is managed entirely within Freshdesk. You do NOT need to create a support team in your Mediloop backend. Freshdesk handles all team management, ticket routing, and escalation automatically.

### 2. Install Freshdesk Widget (Chat & Support)

Add the Freshdesk Messaging widget to your Mediloop website:

#### A. Get Widget Code

1. Go to Admin → Channels → Messaging
2. Create a new Web Widget
3. Customize appearance to match Mediloop branding (teal/blue colors)
4. Copy the widget installation code

#### B. Add Widget to Your App

Add the following to your `index.html` or create a new component:

```html
<!-- Freshdesk Messaging Widget -->
<script>
  window.fwSettings = {
    'widget_id': YOUR_WIDGET_ID,
    'locale': 'en' // or 'fr' for French support
  };
  !function(){if("function"!=typeof window.FreshworksWidget){var n=function(){n.q.push(arguments)};n.q=[],window.FreshworksWidget=n}}()
</script>
<script type='text/javascript' src='https://widget.freshworks.com/widgets/YOUR_WIDGET_ID.js' async defer></script>
```

#### C. Create Freshdesk Widget Component

Create `/components/FreshdeskWidget.tsx`:

```tsx
import { useEffect } from 'react';

export function FreshdeskWidget() {
  useEffect(() => {
    // Initialize Freshdesk Widget
    const script = document.createElement('script');
    script.src = 'https://widget.freshworks.com/widgets/YOUR_WIDGET_ID.js';
    script.async = true;
    script.defer = true;
    
    document.body.appendChild(script);

    // Configuration
    window.fwSettings = {
      widget_id: 'YOUR_WIDGET_ID',
      locale: 'en' // Change based on user language preference
    };

    return () => {
      // Cleanup
      document.body.removeChild(script);
    };
  }, []);

  return null; // Widget renders itself
}
```

### 3. Add Widget to Your App

Update `/App.tsx`:

```tsx
import { FreshdeskWidget } from "./components/FreshdeskWidget";

function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-white">
      <Header />
      <main>{children}</main>
      <Footer />
      <CookieBanner />
      <ScrollToTop />
      <FreshdeskWidget /> {/* Add this line */}
    </div>
  );
}
```

### 4. Configure AI Chatbot (Freddy AI)

1. Go to Admin → Freddy AI → Bots
2. Create a new bot
3. Set up intents for common queries:
   - "How do I book a consultation?"
   - "Where is my medication delivery?"
   - "How do I refill my prescription?"
   - "What are your hours?"
   - "How do I contact a doctor?"

4. Connect bot to your Knowledge Base articles
5. **Set escalation rules (AUTOMATIC - no backend code needed)**:
   - When bot can't answer → Creates ticket automatically
   - Ticket appears in Freshdesk dashboard
   - Agent assigned based on your routing rules
   - Agent gets email notification
   - Agent responds via Freshdesk or email

**How Escalation Works Without a Backend Team:**
- User asks complex question
- Freddy AI recognizes it can't answer
- Creates a support ticket in Freshdesk
- Ticket assigned to available agent (you set this in Freshdesk)
- Agent receives notification and responds
- **All managed within Freshdesk - NO Mediloop backend code required!**

### 5. Customize Widget Appearance

Match Mediloop's branding:

```javascript
FreshworksWidget('setLabels', {
  en: {
    banner: "Hi! How can we help you today?",
    launcher: "Support",
  }
});

FreshworksWidget('setSettings', {
  theme: {
    color: "#0d9488", // Teal-600
    headerProperty: {
      backgroundColor: "#0d9488",
      foregroundColor: "#FFFFFF"
    }
  }
});
```

### 6. Set Up Automated Responses

Configure canned responses for:
- Appointment confirmations
- Prescription status updates
- Delivery tracking
- Account-related queries
- Technical issues

### 7. Integrate with Help Center

Link Freshdesk to your existing Help Center:

1. Embed Help Center articles in widget responses
2. Use article IDs from your help articles system
3. Set up article suggestions based on user queries

### 8. Multi-language Support

For Luxembourg & France:
- Enable French language support
- Translate common responses
- Set up language detection based on user location

---

## Advanced Features to Consider

### A. Ticket Automation

Set up automation rules:
- Auto-assign tickets based on category
- Priority tagging for urgent medical queries
- SLA policies for response times
- Auto-responses for common questions

### B. Integration with Your Backend

Connect Freshdesk API to your Supabase backend:

```typescript
// /supabase/functions/server/freshdesk.ts
const FRESHDESK_DOMAIN = 'mediloop.freshdesk.com';
const FRESHDESK_API_KEY = Deno.env.get('FRESHDESK_API_KEY');

async function createTicket(userEmail: string, subject: string, description: string) {
  const response = await fetch(`https://${FRESHDESK_DOMAIN}/api/v2/tickets`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Basic ' + btoa(FRESHDESK_API_KEY + ':X')
    },
    body: JSON.stringify({
      email: userEmail,
      subject,
      description,
      priority: 1,
      status: 2
    })
  });
  
  return response.json();
}
```

### C. Analytics & Reporting

Monitor:
- Response times
- Customer satisfaction (CSAT)
- Most common issues
- Agent performance
- Bot vs. human resolution rates

---

## Security & Compliance

### GDPR Compliance
- Enable data retention policies
- Set up data deletion workflows
- Configure consent management
- Anonymize patient data in tickets

### Healthcare Data Protection
- Use Freshdesk's encryption features
- Set up role-based access control
- Enable audit logs
- Configure IP whitelisting for admin access

---

## Pricing Tiers

- **Free Plan**: Up to 10 agents (good for starting)
- **Growth**: €15/agent/month
- **Pro**: €49/agent/month (recommended for healthcare)
- **Enterprise**: €79/agent/month

**Recommendation**: Start with Free or Growth, upgrade to Pro when you need:
- Advanced automation
- Custom roles
- SLA management
- Advanced analytics

---

## Alternative Options

If you want to explore alternatives:

1. **Intercom**: More expensive, better for sales + support
2. **Zendesk**: Industry standard, more complex
3. **Crisp**: Simple, affordable, good chat
4. **Tawk.to**: Completely free, basic features

**Verdict**: Freshdesk offers the best balance of features, price, and healthcare suitability for Mediloop.

---

# Part 3: Freshchat + Freshdesk Integration (Best of Both Worlds)

## When to Use Both Together

If you want the **best possible support experience**, integrate both Freshchat and Freshdesk:

### Benefits of Integration:
✅ **Unified Inbox**: All conversations (chat, email, tickets) in one place  
✅ **Seamless Escalation**: Chat conversations automatically convert to tickets  
✅ **Complete Customer History**: See all interactions across channels  
✅ **Better Reporting**: Combined analytics from chat and ticketing  
✅ **Flexible Workflows**: Start with chat, escalate to full ticket when needed  

### How They Work Together:

```
User starts chat in Freshchat
       ↓
Bot answers simple questions
       ↓
Complex issue? Create Freshdesk ticket automatically
       ↓
Agent works on ticket in Freshdesk
       ↓
User continues conversation in Freshchat
       ↓
Everything synced between both platforms
```

## Setting Up the Integration

### 1. Link Freshchat to Freshdesk

1. In Freshchat: Go to **Settings → Integrations → Freshdesk**
2. Enter your Freshdesk domain: `mediloop.freshdesk.com`
3. Enter API key from Freshdesk
4. Enable automatic ticket creation

### 2. Configure Escalation Rules

Set up when chat becomes a ticket:
- User requests "speak to agent" → Create ticket
- Bot can't resolve → Create ticket  
- Conversation goes beyond 10 messages → Create ticket
- User marks as "not resolved" → Create ticket

### 3. Unified Agent Experience

Your support team will:
- Receive chat messages in Freshchat inbox
- See ticket history from Freshdesk
- Respond via either platform
- Track metrics across both

### 4. Implementation Code

Create `/components/UnifiedSupportWidget.tsx`:

```tsx
import { useEffect } from 'react';

export function UnifiedSupportWidget() {
  useEffect(() => {
    // Load Freshchat (primary chat interface)
    const freshchatScript = document.createElement('script');
    freshchatScript.src = 'https://wchat.freshchat.com/js/widget.js';
    freshchatScript.async = true;
    freshchatScript.onload = () => {
      window.fcWidget.init({
        token: "YOUR_FRESHCHAT_TOKEN",
        host: "https://wchat.freshchat.com",
        config: {
          headerProperty: {
            backgroundColor: '#0d9488',
            foregroundColor: '#ffffff',
          },
          content: {
            headers: {
              chat: 'Mediloop Support',
              chat_help: 'We typically reply in a few minutes',
            },
          },
        },
      });
      
      // Link to Freshdesk for ticket tracking
      window.fcWidget.on('widget:opened', () => {
        // Optional: Load user's Freshdesk tickets
        fetchUserTickets();
      });
    };
    
    document.head.appendChild(freshchatScript);

    return () => {
      if (document.head.contains(freshchatScript)) {
        document.head.removeChild(freshchatScript);
      }
    };
  }, []);

  const fetchUserTickets = async () => {
    // Optional: Show user's active tickets from Freshdesk
    // This requires backend integration
  };

  return null;
}
```

### 5. Cost Comparison

| Feature | Freshchat Only | Freshdesk Only | Both Combined |
|---------|---------------|----------------|---------------|
| **AI Chat** | ✅ Advanced | ⚠️ Basic | ✅ Advanced |
| **Ticketing** | ❌ No | ✅ Full | ✅ Full |
| **Email Support** | ❌ No | ✅ Yes | ✅ Yes |
| **Phone Support** | ❌ No | ✅ Yes | ✅ Yes |
| **Analytics** | Chat only | Tickets only | Unified |
| **Monthly Cost** (3 agents) | $45 | $45 (free tier) | $90 |

### 6. Recommended Approach for Mediloop

**Phase 1: Start with Freshchat** ($45/month for 3 agents)
- Get the homepage chat widget running
- Train AI bot on common health queries
- Provide immediate patient support
- Collect data on support needs

**Phase 2: Add Freshdesk** (3-6 months later)
- When you need structured ticketing
- When email support becomes necessary  
- When you need SLA management
- When reporting becomes critical

**Phase 3: Full Integration** (6-12 months later)
- Link both platforms
- Unified support workflows
- Complete customer journey tracking
- Enterprise-level support operation

---

## Alternative Live Chat Options

If you want to explore alternatives to Freshchat/Freshdesk:

### 1. **Intercom**
- 💰 **Cost**: From $74/month (more expensive)
- ✅ **Pros**: Beautiful UI, great for sales + support, powerful automation
- ❌ **Cons**: Expensive, feature overload, steep learning curve
- 🏥 **Healthcare fit**: Good, but pricey

### 2. **Zendesk**
- 💰 **Cost**: From $55/agent/month
- ✅ **Pros**: Industry standard, very comprehensive, great integrations
- ❌ **Cons**: Complex setup, expensive at scale, overwhelming for small teams
- 🏥 **Healthcare fit**: Excellent (used by major health orgs)

### 3. **Crisp**
- 💰 **Cost**: Free tier, then $25/workspace/month
- ✅ **Pros**: Simple, affordable, modern UI, good chatbot
- ❌ **Cons**: Limited advanced features, smaller ecosystem
- 🏥 **Healthcare fit**: Good for startups

### 4. **Tawk.to**
- 💰 **Cost**: **Completely FREE**
- ✅ **Pros**: Unlimited agents, chat monitoring, mobile apps
- ❌ **Cons**: No AI bot, basic features, ads in dashboard
- 🏥 **Healthcare fit**: Basic, but free to try

### 5. **Drift**
- 💰 **Cost**: From $2,500/month (enterprise pricing)
- ✅ **Pros**: Advanced chatbots, sales-focused, great for conversions
- ❌ **Cons**: Very expensive, overkill for support
- 🏥 **Healthcare fit**: Not recommended (too expensive)

### 6. **LiveChat**
- 💰 **Cost**: From $20/agent/month
- ✅ **Pros**: Simple setup, good chat interface, affordable
- ❌ **Cons**: Ticketing system not as robust, limited AI
- 🏥 **Healthcare fit**: Good for chat-only support

**Final Verdict for Mediloop**: 
- **Best Value**: Freshchat (modern AI chat) + Freshdesk (comprehensive ticketing)
- **Budget Option**: Tawk.to (free) or Crisp (affordable)
- **Enterprise**: Zendesk or Intercom (when you scale to 50+ support staff)

---

## Implementation Checklist

### Freshchat Implementation
- [ ] Create Freshchat account
- [ ] Configure workspace and branding
- [ ] Get Freshchat widget token
- [ ] Create FreshchatWidget.tsx component
- [ ] Add to App.tsx
- [ ] Configure Freddy AI bot
- [ ] Set up conversation flows
- [ ] Create proactive campaigns
- [ ] Test on all pages
- [ ] Train support team

### Freshdesk Implementation
- [ ] Create Freshdesk account
- [ ] Configure subdomain and branding
- [ ] Set up support email
- [ ] Install widget on website
- [ ] Configure Freddy AI chatbot
- [ ] Create canned responses
- [ ] Set up automation rules
- [ ] Link to Help Center articles
- [ ] Train support team
- [ ] Test widget on all pages
- [ ] Monitor and optimize

---

## Next Steps

### 🆓 Getting Started with Freshdesk FREE (Recommended)

**Step 1: Sign Up (2 minutes)**
1. Go to [freshdesk.com/signup](https://freshdesk.com/signup)
2. Choose **Free Plan** (no credit card required)
3. Create your subdomain: `mediloop.freshdesk.com`
4. Verify your email

**Step 2: Get Widget Code (3 minutes)**
1. Log into your Freshdesk account
2. Go to **Admin → Channels → Messaging**
3. Click **"Add Widget"**
4. Customize colors to match Mediloop (teal: #0d9488)
5. Copy your **Widget ID** (looks like: `a1b2c3d4-e5f6-7890-g1h2-i3j4k5l6m7n8`)

**Step 3: Add to Your Homepage (5 minutes)**
1. I'll create the `FreshdeskWidget.tsx` component for you
2. Add it to your `App.tsx` layout
3. The chat widget will appear on **all pages including homepage**

**Step 4: Configure AI Bot (10 minutes)**
1. Go to **Admin → Bots → Create Bot**
2. Add common health queries (see Part 2 above)
3. Link to your Help Center articles
4. Set escalation rules to human agents

**Step 5: Test! (2 minutes)**
1. Visit your homepage
2. Click the chat widget in bottom-right corner
3. Ask a question
4. See the bot respond!

---

### Ready to implement? 

I can create the `FreshdeskWidget.tsx` component right now with your actual Widget ID once you have it! The widget will show up on your homepage and all other pages automatically.

**What the widget looks like:**
- Small chat bubble in bottom-right corner
- Teal color (matching Mediloop)
- "Need Help?" text
- Opens chat window when clicked
- AI bot greets user and answers questions
- Escalates to human agent when needed

Would you like me to create the component now?