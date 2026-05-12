# 🚀 Freshdesk Quick Start Guide for Mediloop

## ✅ Answer to Your Question

**YES! You can start completely FREE with Freshdesk and get a basic AI bot on your homepage!**

- ✅ **Cost**: $0 (free tier for up to 10 agents)
- ✅ **AI Bot**: Included (basic Freddy AI)
- ✅ **Location**: Appears on homepage AND all pages
- ✅ **Credit Card**: NOT required
- ✅ **Setup Time**: ~20 minutes

---

## 🎯 What You Get with FREE Freshdesk

| Feature | Free Tier |
|---------|-----------|
| **AI Chatbot** | ✅ Basic Freddy AI |
| **Widget on Homepage** | ✅ Yes (all pages) |
| **Ticketing System** | ✅ Full system |
| **Email Support** | ✅ Yes |
| **Knowledge Base** | ✅ Yes |
| **Number of Agents** | ✅ Up to 10 |
| **Branding** | ⚠️ Has Freshdesk logo |
| **Advanced AI** | ❌ Upgrade to Pro |
| **Advanced Automation** | ❌ Upgrade to Pro |

---

## 📋 Implementation Steps

### Step 1: Create Free Freshdesk Account (3 minutes)

1. Go to **https://freshdesk.com/signup**
2. Fill in:
   - Email: your@email.com
   - Company: Mediloop
   - Helpdesk Name: `mediloop` (this becomes mediloop.freshdesk.com)
3. Click **"Get Started for Free"**
4. Verify your email
5. **Skip** any upgrade prompts - stay on FREE tier

### Step 2: Get Your Widget ID (2 minutes)

1. Log into your Freshdesk dashboard
2. Click **Admin** (bottom left corner)
3. Go to **Channels → Messaging**
4. Click **"+ New Widget"**
5. Name it: "Mediloop Website Chat"
6. Customize:
   - **Widget Name**: Mediloop Support
   - **Color**: #0d9488 (teal to match Mediloop)
   - **Icon**: Chat bubble
7. Click **Save**
8. Copy your **Widget ID** (looks like: `a1b2c3d4-e5f6-7890-g1h2-i3j4k5l6m7n8`)

### Step 3: Add Widget to Your Website (1 minute)

**Good news!** I've already created the `FreshdeskWidget.tsx` component for you at `/components/FreshdeskWidget.tsx`

Just update the Widget ID:

1. Open `/components/FreshdeskWidget.tsx`
2. Find line 17: `const WIDGET_ID = 'YOUR_WIDGET_ID';`
3. Replace `YOUR_WIDGET_ID` with your actual Widget ID from Step 2
4. Save the file

**That's it!** The widget is already added to your App.tsx, so it will appear on all pages including the homepage.

### Step 4: Configure AI Bot (10 minutes)

1. In Freshdesk, go to **Admin → Bots**
2. Click **"Create Bot"**
3. Name it: "Mediloop AI Assistant"
4. Add **Intents** (common questions):

**Booking Questions:**
- User says: "How do I book a consultation?" / "book appointment" / "see a doctor"
- Bot replies: "You can book a consultation through our booking page. Would you like me to guide you?"

**Prescription Questions:**
- User says: "Where is my prescription?" / "refill prescription" / "medication"
- Bot replies: "I can help you with prescriptions. Are you looking to refill or track a delivery?"

**Delivery Questions:**
- User says: "Where is my delivery?" / "track medication" / "delivery status"
- Bot replies: "Let me help you track your medication delivery. Please provide your order number."

**Operating Hours:**
- User says: "What are your hours?" / "when are you open"
- Bot replies: "Mediloop is available 24/7 for online consultations. Our support team is available Monday-Friday, 9 AM - 6 PM."

5. **Enable Escalation**:
   - Go to **Bot Settings**
   - Enable "Escalate to human agent when bot can't answer"
   - This automatically creates tickets for complex questions

### Step 5: Connect to Your Help Center (5 minutes)

1. In Freshdesk, go to **Admin → Knowledge Base**
2. Click **"Import Articles"**
3. You have two options:
   
   **Option A: Manual Link**
   - Add your help article URLs one by one
   - Example: https://mediloop.com/help/booking-consultation
   
   **Option B: Smart Suggestions (Recommended)**
   - Enable "Smart Answer Suggestions"
   - The bot will automatically suggest relevant help articles
   - Articles from your existing help system will be recommended

### Step 6: Test It! (2 minutes)

1. Open your Mediloop homepage in a browser
2. Look for the chat widget in the **bottom-right corner**
3. Click it to open
4. Type: "How do I book a consultation?"
5. See the bot respond!

---

## 🎨 What Your Widget Looks Like

```
┌─────────────────────────────────────┐
│  Homepage (or any page)              │
│                                      │
│  [Your content here]                 │
│                                      │
│                         ┌─────────┐  │
│                         │ 💬 Need  │  │
│                         │  Help?  │  │ ← Chat bubble
│                         └─────────┘  │   (bottom-right)
└─────────────────────────────────────┘

When clicked:
┌──────────────────────────┐
│ Mediloop Support    [X]  │ ← Teal header
├──────────────────────────┤
│ 🤖 Hi! How can we help?  │
│                          │
│ Quick options:           │
│ • Book consultation      │
│ • Track prescription     │
│ • Delivery status        │
├──────────────────────────┤
│ Type your message...  [→]│
└──────────────────────────┘
```

---

## 🔧 Advanced Setup (Optional)

### Pass User Information to Widget

If a user is logged in, you can pre-fill their information:

```tsx
// In your login component, after successful login:
if (window.FreshworksWidget && user) {
  window.FreshworksWidget('identify', 'ticketForm', {
    name: user.firstName + ' ' + user.lastName,
    email: user.email,
    phone: user.phone,
  });
}
```

### Hide Widget on Specific Pages

```tsx
// In a specific page component:
useEffect(() => {
  if (window.FreshworksWidget) {
    window.FreshworksWidget('hide', 'launcher');
  }
  
  return () => {
    if (window.FreshworksWidget) {
      window.FreshworksWidget('show', 'launcher');
    }
  };
}, []);
```

### Support Multiple Languages

Already configured! The widget supports both English and French. It will detect the user's language automatically.

---

## 📊 What Happens When a User Chats

```
1. User clicks chat widget on homepage
         ↓
2. AI bot (Freddy) greets them
         ↓
3. User asks: "How do I book a consultation?"
         ↓
4. Bot recognizes intent and responds
         ↓
5. If bot can answer → User gets immediate help ✅
         ↓
6. If bot can't answer → Creates support ticket automatically
         ↓
7. Ticket assigned to you (or your support team)
         ↓
8. You respond via Freshdesk dashboard or email
         ↓
9. User sees your response in the chat widget ✅
```

---

## 💰 When to Upgrade

### Upgrade to Freshdesk Pro ($49/agent/month) when you need:
- Remove Freshdesk branding
- Advanced automation
- Custom SLA policies
- Better AI capabilities
- Advanced reporting

### Add Freshchat ($15/agent/month) when you need:
- Much smarter AI bot
- Proactive messaging campaigns
- In-app mobile chat
- Custom conversation flows
- No branding

---

## ✅ Quick Checklist

- [ ] Sign up for Freshdesk FREE
- [ ] Create widget and get Widget ID
- [ ] Update Widget ID in `/components/FreshdeskWidget.tsx`
- [ ] Create AI bot with common health intents
- [ ] Enable escalation to human agents
- [ ] Link to Help Center articles
- [ ] Test on homepage
- [ ] Train your support team on Freshdesk dashboard

---

## 🎉 Summary

**You now have:**
- ✅ FREE AI chatbot on your homepage (and all pages)
- ✅ Automatic ticket creation for complex questions
- ✅ Full support ticketing system
- ✅ Knowledge base integration
- ✅ Multi-language support (EN/FR)
- ✅ Email support
- ✅ 10 support agents included

**Total cost: $0**

**Next step:** Sign up at https://freshdesk.com/signup and get your Widget ID!

Once you have your Widget ID, just update line 17 in `/components/FreshdeskWidget.tsx` and you're done! 🚀
