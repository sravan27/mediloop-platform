import { createClient } from 'jsr:@supabase/supabase-js@2';
import * as kv from './kv_store.tsx';

const supabase = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
);

export interface HelpArticle {
  id: string;
  title: string;
  excerpt: string;
  content: string;
  category: string;
  readTime: string;
  lastUpdated: string;
  tags: string[];
  helpful?: number;
  views?: number;
  imageUrl: string;
}

// Initialize help articles in KV store if not exists
export async function initializeHelpArticles() {
  try {
    console.log('initializeHelpArticles: Checking if already initialized...');
    const existing = await kv.get('help_articles_initialized');
    if (existing) {
      console.log('Help articles already initialized');
      return;
    }

    console.log('initializeHelpArticles: Generating articles...');
    const articles: HelpArticle[] = generateHelpArticles();
    console.log(`initializeHelpArticles: Generated ${articles.length} articles`);
    
    // Store each article
    console.log('initializeHelpArticles: Storing articles in KV...');
    const promises = articles.map((article) => {
      console.log(`initializeHelpArticles: Storing article ${article.id}`);
      return kv.set(`help_article_${article.id}`, article);
    });
    
    // Store article IDs list
    const articleIds = articles.map(a => a.id);
    console.log('initializeHelpArticles: Article IDs:', articleIds);
    promises.push(kv.set('help_article_ids', articleIds));
    promises.push(kv.set('help_articles_initialized', true));
    
    await Promise.all(promises);
    console.log(`Successfully initialized ${articles.length} help articles`);
  } catch (error) {
    console.error('initializeHelpArticles: Error during initialization:', error);
    throw error;
  }
}

// Generate comprehensive help articles
function generateHelpArticles(): HelpArticle[] {
  const helpArticles = [
    // Getting Started
    {
      id: 'how-to-book-teleconsultation',
      title: 'How to book your first teleconsultation',
      category: 'Getting Started',
      readTime: '3 min',
      tags: ['teleconsultation', 'booking', 'beginner'],
      excerpt: 'Step-by-step guide to booking your first virtual consultation with a healthcare provider on Mediloop.',
      content: `# How to Book Your First Teleconsultation

Booking a teleconsultation on Mediloop is simple and straightforward. Follow these steps to connect with a healthcare provider from the comfort of your home.

## Step 1: Create Your Account

If you haven't already, sign up for a Mediloop account:
- Click "Sign Up" in the top right corner
- Enter your email and create a secure password
- Verify your email address
- Complete your health profile

## Step 2: Search for a Healthcare Provider

Navigate to the "Find a Doctor" section:
- Use filters to search by specialty, location, or availability
- View doctor profiles, ratings, and patient reviews
- Check available time slots

## Step 3: Select Your Preferred Time

- Choose a date and time that works for you
- Select between video call or phone consultation
- Confirm your appointment details

## Step 4: Prepare for Your Consultation

Before your appointment:
- Test your camera and microphone
- Prepare a list of symptoms or questions
- Have your medical history ready
- Ensure you're in a quiet, private space

## Step 5: Join Your Consultation

On the day of your appointment:
- You'll receive an email and SMS reminder
- Click the "Join Consultation" button in your dashboard
- The doctor will join you at the scheduled time
- Discuss your health concerns

## After Your Consultation

- Receive prescriptions directly in the app
- Download consultation notes
- Book follow-up appointments if needed
- Receive automated reminders

## Need Help?

If you encounter any issues, our support team is available 24/7 to assist you.`,
      lastUpdated: '2024-11-01',
      helpful: 342,
      views: 1567,
      imageUrl: 'https://images.unsplash.com/photo-1758691463606-1493d79cc577?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxkb2N0b3IlMjB2aWRlbyUyMGNhbGwlMjB0ZWxlY29uc3VsdGF0aW9ufGVufDF8fHx8MTc2MjU1OTMzOHww&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral'
    },
    {
      id: 'creating-mediloop-account',
      title: 'Creating your Mediloop account',
      category: 'Getting Started',
      readTime: '4 min',
      tags: ['account', 'signup', 'registration'],
      excerpt: 'Complete guide to creating and setting up your Mediloop account for the first time.',
      content: `# Creating Your Mediloop Account

Welcome to Mediloop! Setting up your account is quick and easy. Follow this guide to get started with Europe's leading digital health platform.

## Registration Process

### Step 1: Sign Up

1. Visit mediloop.com
2. Click "Sign Up" or "Get Started"
3. Choose your registration method:
   - Email and password
   - Google account
   - Facebook account
   - Apple ID

### Step 2: Enter Your Information

Provide the following details:
- Full name (as it appears on your insurance card)
- Email address
- Phone number
- Date of birth
- Country of residence (Luxembourg or France)
- Password (minimum 8 characters with letters and numbers)

### Step 3: Verify Your Email

- Check your inbox for a verification email
- Click the verification link
- Your email is now confirmed

### Step 4: Verify Your Phone

- Enter the 6-digit code sent via SMS
- This enables important notifications and security

## Setting Up Your Profile

### Basic Information

Complete your profile with:
- Profile photo (optional but recommended)
- Preferred language (French, English, German, Luxembourgish)
- Gender
- Address for medication delivery
- Emergency contact information

### Health Information

Add important health details:
- Blood type
- Allergies (medications, food, environmental)
- Current medications
- Chronic conditions
- Previous surgeries
- Family medical history

### Insurance Details

Link your health insurance:
- **Luxembourg**: Scan your CNS card
- **France**: Scan your Carte Vitale
- Add complementary insurance if applicable
- Verify information accuracy

## Security Setup

### Two-Factor Authentication (Recommended)

Enable extra security:
1. Go to Settings > Security
2. Enable Two-Factor Authentication
3. Choose method: SMS or authenticator app
4. Scan QR code or enter code
5. Save backup codes

### Privacy Preferences

Control your data:
- Who can see your profile
- Data sharing preferences
- Marketing communications
- Research participation

## Connecting with Your GP

### Link Your Doctor

Mediloop requires connection with your real-life GP:
1. Search for your GP by name or practice
2. Send connection request
3. Your GP approves the request
4. Access to full platform features unlocked

**Why this is required:**
- Ensures continuity of care
- Your GP has complete medical history
- Complies with healthcare regulations
- Enables secure prescription management

### What if my GP isn't on Mediloop?

- Invite your GP to join the platform
- We'll contact them on your behalf
- Temporary access granted while GP signs up
- Full features available once connected

## Notification Preferences

Customize how you receive updates:
- Appointment reminders (email, SMS, push)
- Prescription notifications
- Health tips and articles
- Medication reminders
- Promotional offers

## Payment Methods

Add payment options:
- Credit/debit card
- Bank account (SEPA direct debit)
- PayPal
- Apple Pay / Google Pay

Your payment method is used for:
- Co-payments not covered by insurance
- Pharmacy purchases
- Premium features

## Default Pharmacy

Choose your preferred pharmacy:
1. Search by location or name
2. Select from list of partner pharmacies
3. Set as default
4. Change anytime

## Mobile App Setup

*Coming Q1 2026*

Reserve your spot:
- Enable "Notify me" for app launch
- Current web app works on all devices
- Responsive mobile experience

## Privacy and Security

Your data is protected:
- GDPR compliant
- End-to-end encryption
- Secure cloud storage
- Regular security audits
- You control your data

## Account Benefits

Once registered, enjoy:
- 24/7 access to healthcare
- Teleconsultations with licensed doctors
- Digital prescriptions
- Medication delivery
- Health tracking
- Loyalty rewards program
- Chronic disease management
- Integration with wearables

## Troubleshooting

### Email Not Received?

- Check spam/junk folder
- Verify email address spelling
- Request new verification email
- Contact support if still missing

### Verification Code Issues?

- Ensure correct phone number format
- Check for signal/network issues
- Request new code (wait 60 seconds)
- Try SMS instead of voice call

### Can't Find My GP?

- Search by practice name
- Search by location
- Contact support to add your GP
- Invite GP directly from platform

## Next Steps

After account creation:
1. Complete health profile (5 minutes)
2. Add insurance information
3. Connect with your GP
4. Set default pharmacy
5. Book your first consultation
6. Explore the platform

## Welcome Bonus

New users receive:
- 500 loyalty points
- Free first consultation discount
- Health assessment completion bonus
- Referral codes to share

## Support

Need help?
- Live chat (bottom right)
- Email: support@mediloop.com
- Phone: Available in app after registration
- Help Center: Extensive guides and FAQs

Welcome to better healthcare with Mediloop! 🏥✨`,
      lastUpdated: '2024-11-07',
      helpful: 156,
      views: 892,
      imageUrl: 'https://images.unsplash.com/photo-1551836022-d5d88e9218df?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxzaWdudXAlMjByZWdpc3RyYXRpb24lMjBhY2NvdW50fGVufDF8fHx8MTczMTAwNDAwMHww&ixlib=rb-4.1.0&q=80&w=1080'
    },
    {
      id: 'understanding-medication-delivery',
      title: 'Understanding medication delivery options',
      category: 'Pharmacy',
      readTime: '5 min',
      tags: ['pharmacy', 'delivery', 'medication'],
      excerpt: 'Learn about Mediloop\'s medication delivery services, delivery times, and tracking options.',
      content: `# Understanding Medication Delivery Options

Mediloop offers flexible medication delivery services to ensure you receive your prescriptions quickly and conveniently.

## Delivery Options

### Standard Delivery (24 hours)
- Free for orders over €20
- Delivered within 24 hours
- Perfect for regular prescriptions
- Track your order in real-time

### Express Delivery (2-4 hours)
- Available in urban areas
- Small additional fee
- Ideal for urgent medications
- Priority processing

### Same-Day Delivery
- Order before 2 PM
- Receive by 8 PM the same day
- Available in most locations
- Perfect for time-sensitive needs

## How It Works

1. **Prescription Sent**: Your doctor sends your prescription to your chosen pharmacy
2. **Order Confirmation**: Receive notification that your order is being prepared
3. **Pharmacy Processing**: Your medication is prepared and packaged
4. **Delivery Dispatch**: A courier is assigned to your delivery
5. **Real-Time Tracking**: Track your delivery on the app
6. **Safe Delivery**: Contactless delivery to your doorstep

## Tracking Your Order

Monitor your delivery status:
- Order received
- Pharmacy preparing
- Out for delivery
- Delivered

## Delivery Areas

We currently deliver to:
- All major cities in Luxembourg
- Most areas in France covered by Assurance Maladie
- Expanding to more locations regularly

## Prescription Requirements

For controlled substances:
- ID verification may be required
- Signature on delivery
- Age verification for certain medications

## Payment Options

- Credit/debit card
- Health insurance direct billing
- Loyalty points redemption
- Wallet funds

## Contact Support

Questions about your delivery? Contact our pharmacy support team 24/7.`,
      lastUpdated: '2024-11-02',
      helpful: 298,
      views: 1432,
      imageUrl: 'https://images.unsplash.com/photo-1705831116680-caa2197a3429?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxwaGFybWFjeSUyMG1lZGljYXRpb24lMjBkZWxpdmVyeXxlbnwxfHx8fDE3NjI1NTkzMzl8MA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral'
    },
    {
      id: 'chronic-disease-management-setup',
      title: 'Setting up chronic disease management',
      category: 'Chronic Care',
      readTime: '7 min',
      tags: ['chronic care', 'management', 'reminders'],
      excerpt: 'Complete guide to setting up automated reminders and tracking for chronic conditions.',
      content: `# Setting Up Chronic Disease Management

Mediloop's chronic disease management system helps you stay on top of your health with automated reminders, tracking, and regular check-ins.

## Supported Conditions

Our platform supports management of:
- Diabetes (Type 1 and Type 2)
- Hypertension
- Asthma and COPD
- Heart disease
- Arthritis
- Thyroid disorders
- And many more

## Initial Setup

### Step 1: Add Your Condition
- Go to "Health Profile" in your dashboard
- Click "Add Chronic Condition"
- Select your condition from the list
- Enter diagnosis date and relevant details

### Step 2: Set Up Medication Reminders
- Add all your medications
- Set reminder times (morning, afternoon, evening)
- Choose notification preferences (app, SMS, email)
- Set refill reminders

### Step 3: Configure Monitoring
- Connect wearable devices (optional)
- Set health metric tracking (blood pressure, glucose, etc.)
- Schedule regular measurements
- Set alert thresholds

### Step 4: Plan Regular Check-ups
- Schedule recurring appointments
- Set frequency (weekly, monthly, quarterly)
- Choose preferred healthcare provider
- Enable automatic booking reminders

## Medication Reminders

Never miss a dose:
- Daily medication schedules
- Customizable reminder times
- Snooze and confirm options
- Medication adherence tracking
- Pharmacy refill alerts

## Health Metric Tracking

Monitor your condition:
- Log readings manually or auto-sync from devices
- View trends over time
- Share data with your doctor
- Receive alerts for abnormal readings

## Wearable Integration

Connect devices like:
- Fitness trackers
- Smartwatches
- Blood pressure monitors
- Glucose meters
- Weight scales

## Care Team Communication

Stay connected:
- Message your healthcare team
- Share updates and concerns
- Upload photos or documents
- Schedule urgent consultations

## Reports and Insights

Access comprehensive reports:
- Medication adherence rates
- Health trend analysis
- Appointment history
- Exportable PDF reports for doctors

## Insurance and Reimbursement

Chronic care coverage:
- Most plans cover chronic disease management
- Automatic claims submission
- Track reimbursement status
- Integration with CNS and Assurance Maladie

## Emergency Support

In case of emergency:
- Quick access to emergency contacts
- One-tap emergency call
- Share your medical history instantly
- Location sharing for emergency services

## Tips for Success

- Set reminders at consistent times
- Log your health metrics regularly
- Keep your care team updated
- Attend all scheduled check-ups
- Use the app's educational resources

Need help getting started? Our care coordinators are available to guide you through the setup process.`,
      lastUpdated: '2024-11-03',
      helpful: 415,
      views: 2103,
      imageUrl: 'https://images.unsplash.com/photo-1700832082200-af7deeb63d9b?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxjaHJvbmljJTIwZGlzZWFzZSUyMGhlYWx0aCUyMG1vbml0b3Jpbmd8ZW58MXx8fHwxNzYyNTU5MzM5fDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral'
    },
    {
      id: 'loyalty-points-rewards-guide',
      title: 'How to use loyalty points and rewards',
      category: 'Rewards',
      readTime: '4 min',
      tags: ['loyalty', 'rewards', 'points'],
      excerpt: 'Everything you need to know about earning and redeeming loyalty points on Mediloop.',
      content: `# How to Use Loyalty Points and Rewards

Mediloop's comprehensive loyalty program rewards you for taking care of your health and staying engaged with our platform.

## Earning Points

### Consultation Points
- Book a teleconsultation: 50 points
- Complete a consultation: 100 points
- Write a review: 25 points

### Prescription and Pharmacy
- Fill a prescription: 30 points
- Use medication delivery: 20 points
- Set up auto-refill: 50 points (one-time)

### Health Management
- Log health metrics daily: 5 points per day
- Complete health assessments: 100 points
- Connect wearable device: 200 points (one-time)
- Achieve health goals: 150 points

### Referrals
- Refer a friend: 500 points
- Friend completes first consultation: Additional 250 points
- No limit on referrals!

### Engagement
- Read health articles: 10 points
- Complete surveys: 50 points
- Update health profile: 25 points

## Point Value

- 100 points = €1
- No expiration date
- Can be combined with insurance
- Transfer to wallet funds

## Redeeming Points

### Wallet Credit
Convert points to wallet funds:
- Use for consultations
- Apply to pharmacy orders
- Pay for premium features
- Instant conversion

### Discounts
Use points for:
- Consultation fee discounts
- Delivery fee waivers
- Premium membership
- Health services

### Donations
Give back:
- Donate points to health charities
- Support medical research
- Help those in need
- Receive special recognition

## Membership Tiers

### Bronze (0-999 points)
- Standard point earning
- Basic benefits
- Welcome bonus

### Silver (1,000-4,999 points)
- 1.2x point multiplier
- Priority support
- Exclusive offers
- Birthday bonus

### Gold (5,000-9,999 points)
- 1.5x point multiplier
- Premium support
- Free delivery
- Early access to features
- Quarterly bonuses

### Platinum (10,000+ points)
- 2x point multiplier
- Dedicated account manager
- VIP support
- Free express delivery
- Exclusive events
- Annual bonus

## Seniority Badges

Earn special recognition:
- 6 months: Established Member
- 1 year: Valued Member
- 2 years: Senior Member
- 5 years: Elite Member

Each badge comes with special perks!

## Role-Based Benefits

### Patients
- Health engagement rewards
- Referral bonuses
- Loyalty discounts

### Healthcare Providers
- Patient volume bonuses
- Quality care incentives
- Platform engagement rewards

### Pharmacists
- Order fulfillment bonuses
- Customer satisfaction rewards
- Partnership benefits

## Tracking Your Points

View your points:
- Dashboard overview
- Points history
- Pending points
- Tier progress
- Redemption history

## Special Promotions

Watch for:
- Double point days
- Seasonal bonuses
- Challenge events
- Limited-time offers

## FAQs

**Do points expire?**
No, your points never expire as long as your account is active.

**Can I transfer points?**
Points can be converted to wallet funds but cannot be transferred to other users.

**What happens if I return a product?**
Points earned from returned purchases will be deducted.

**Can I earn points on insurance-covered services?**
Yes, you earn points on all services regardless of payment method.

Start earning points today and enjoy the benefits of being a Mediloop member!`,
      lastUpdated: '2024-10-30',
      helpful: 521,
      views: 2847,
      imageUrl: 'https://images.unsplash.com/photo-1616963760142-e6c7829fa7e4?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxsb3lhbHR5JTIwcmV3YXJkcyUyMHByb2dyYW18ZW58MXx8fHwxNzYyNDkwMDg3fDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral'
    },
    {
      id: 'health-insurance-information',
      title: 'Managing your health insurance information',
      category: 'Account',
      readTime: '6 min',
      tags: ['insurance', 'account', 'billing'],
      excerpt: 'Guide to adding and managing your health insurance details for seamless reimbursement.',
      content: `# Managing Your Health Insurance Information

Properly configured health insurance information ensures smooth billing and reimbursement for your healthcare services on Mediloop.

## Supported Insurance Providers

### Luxembourg
- CNS (Caisse Nationale de Santé)
- Private insurance companies
- Complementary insurance

### France
- Assurance Maladie
- Mutuelle providers
- Private health insurance

## Adding Insurance Information

### Step 1: Access Settings
- Go to your account settings
- Click "Insurance & Billing"
- Select "Add Insurance"

### Step 2: Choose Your Provider
- Select your country
- Choose your insurance provider
- Select plan type

### Step 3: Enter Details
Required information:
- Insurance card number
- Policy holder name
- Policy number
- Group number (if applicable)
- Validity dates

### Step 4: Upload Documentation
- Take a clear photo of your insurance card (both sides)
- Upload recent insurance certificate
- Add any complementary insurance

### Step 5: Verify
- System validates your information
- Receive confirmation
- Insurance active for future claims

## CNS Integration (Luxembourg)

Special features for CNS members:
- Direct billing to CNS
- Automatic claim submission
- Real-time reimbursement status
- Digital attestation
- No upfront payment for covered services

### CNS Card Scanning
Use our smart scanner:
- Open CNS card scanner
- Position card in frame
- Auto-extract information
- Verify and save

## Assurance Maladie Integration (France)

Features for Assurance Maladie:
- Carte Vitale integration
- Automatic tiers payant
- Third-party payment
- Direct settlement
- Télétransmission of claims

## Multiple Insurance Policies

If you have multiple policies:
- Add primary insurance first
- Add secondary/complementary insurance
- Set coordination of benefits
- Automatic claim routing

## Pre-Authorization

For certain services:
- System checks if pre-authorization needed
- Automatic request submission
- Track authorization status
- Receive notifications

## Claims and Reimbursement

### Automatic Claims
- Claims submitted automatically after service
- Track status in real-time
- Receive EOB (Explanation of Benefits)
- View payment history

### Manual Claims
If needed:
- Download receipt/invoice
- Submit through insurance portal
- Upload proof of reimbursement
- Track separately

### Reimbursement Timeline
- CNS: Usually 2-5 business days
- Assurance Maladie: 5-10 business days
- Private insurance: Varies by provider

## Coverage Verification

Before booking:
- System shows coverage status
- Estimated out-of-pocket cost
- Coverage limitations
- Any exclusions

## Updating Insurance

When your insurance changes:
- Update immediately
- Upload new card
- Verify new coverage
- Old data archived for records

## Dependents

Add family members:
- Add dependent information
- Link to primary policy holder
- Individual coverage details
- Separate tracking

## Insurance Notifications

Stay informed:
- Claim submitted alerts
- Reimbursement notifications
- Coverage limit warnings
- Policy expiration reminders
- Pre-authorization updates

## Troubleshooting

### Claim Rejected
- Check policy details
- Verify coverage
- Contact insurance provider
- Submit appeal if needed
- Our team can assist

### Information Not Recognized
- Verify entered data
- Check card expiration
- Update provider portal
- Contact support

## Privacy and Security

Your insurance data is:
- Encrypted at rest and in transit
- GDPR compliant
- Access logged
- Never shared without permission
- Stored securely

## Tips for Success

- Keep insurance information current
- Upload clear card images
- Review coverage regularly
- Set up renewal reminders
- Keep digital copies

## Support

Insurance questions?
- Live chat support
- Call insurance specialists
- Email: insurance@mediloop.com
- Help center articles

We're here to make insurance simple and stress-free!`,
      lastUpdated: '2024-11-04',
      helpful: 387,
      views: 1923,
      imageUrl: 'https://images.unsplash.com/photo-1635231152740-dcfba853f33d?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxoZWFsdGglMjBpbnN1cmFuY2UlMjBjYXJkfGVufDF8fHx8MTc2MjU1OTMzOXww&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral'
    },
    {
      id: 'connecting-wearable-devices',
      title: 'Connecting wearable devices to Mediloop',
      category: 'Technology',
      readTime: '5 min',
      tags: ['wearables', 'devices', 'integration'],
      excerpt: 'Step-by-step guide to connecting fitness trackers and health devices to your Mediloop account.',
      content: `# Connecting Wearable Devices to Mediloop

Integrate your wearable devices with Mediloop to automatically track health metrics and share data with your healthcare providers.

## Supported Devices

### Fitness Trackers
- Fitbit (all models)
- Garmin watches
- Apple Watch
- Samsung Galaxy Watch
- Xiaomi Mi Band
- Huawei Watch

### Health Monitors
- Blood pressure monitors (Omron, Withings)
- Glucose meters (Freestyle Libre, Dexcom)
- Smart scales (Withings, Fitbit)
- Sleep trackers
- Heart rate monitors

### Apps
- Apple Health
- Google Fit
- Samsung Health
- Strava
- MyFitnessPal

## Connecting Your Device

### Via Native App

1. Open Mediloop app
2. Go to Settings > Connected Devices
3. Tap "Add Device"
4. Select your device brand
5. Follow authorization prompts
6. Grant permissions
7. Sync starts automatically

### Via Health Platform

#### Apple Health
1. Open Mediloop app
2. Tap "Connect to Apple Health"
3. Choose data types to share
4. Confirm permissions
5. Data syncs automatically

#### Google Fit
1. Open Settings > Connected Devices
2. Select "Google Fit"
3. Sign in to Google account
4. Authorize Mediloop
5. Select data categories
6. Save preferences

## Data Syncing

### Automatic Sync
- Real-time for most devices
- Background sync when app is closed
- Daily summary updates
- Battery-efficient

### Manual Sync
- Pull to refresh on dashboard
- Tap sync icon
- Force sync in settings

## Tracked Metrics

Depending on your device:
- Steps and activity
- Heart rate (resting and active)
- Sleep duration and quality
- Blood pressure
- Blood glucose
- Weight and BMI
- Calories burned
- Exercise sessions
- Stress levels
- Oxygen saturation (SpO2)

## Managing Permissions

Control what data is shared:
- Granular permission settings
- Enable/disable specific metrics
- Revoke access anytime
- View data sharing log

## Sharing with Healthcare Providers

Your doctors can access:
- Historical trends
- Recent readings
- Abnormal values highlighted
- Contextual health data

Configure sharing:
- Share with all providers
- Select specific doctors
- Set data retention period
- One-time sharing options

## Troubleshooting

### Device Not Syncing

**Check:**
- Bluetooth is enabled
- Device is charged
- App has permissions
- Latest app version installed
- Device firmware updated

**Solutions:**
- Disconnect and reconnect
- Restart both devices
- Reinstall device app
- Clear app cache
- Contact support

### Missing Data

**Common causes:**
- Sync delay (wait 15 minutes)
- Permission restrictions
- Device offline
- App not running

**Fix:**
- Manual sync
- Check permissions
- Verify device connection
- Update apps

### Duplicate Data

If seeing duplicates:
- Check for multiple connections
- Disconnect redundant sources
- Clear duplicate entries
- Contact support if persists

## Privacy and Security

Your wearable data is:
- End-to-end encrypted
- Stored securely
- Only shared with your permission
- GDPR and HIPAA compliant
- You maintain full control

## Health Insights

Based on wearable data:
- Personalized health tips
- Activity recommendations
- Sleep improvement suggestions
- Medication timing optimization
- Exercise plans

## Alerts and Notifications

Set up alerts for:
- Abnormal heart rate
- High/low blood pressure
- Blood glucose out of range
- Irregular sleep patterns
- Low activity warnings
- Goal achievements

## Disconnecting Devices

To remove a device:
1. Go to Settings > Connected Devices
2. Select device to remove
3. Tap "Disconnect"
4. Confirm action
5. Revoke permissions on device

Historical data is preserved.

## Earning Rewards

Connect devices to earn:
- 200 points (one-time bonus)
- Daily activity points
- Goal achievement bonuses
- Health milestone rewards

## Compatible Accessories

Also connect:
- Smart medication dispensers
- Air quality monitors
- UV exposure trackers
- Hydration trackers

## Coming Soon

Future integrations:
- More device brands
- CGM systems
- ECG devices
- Mental health wearables

## Support

Need help?
- Device setup guides
- Video tutorials
- Live chat support
- Email: devices@mediloop.com

Start connecting your devices today to unlock a more comprehensive health picture!`,
      lastUpdated: '2024-11-01',
      helpful: 445,
      views: 2156,
      imageUrl: 'https://images.unsplash.com/photo-1758348844355-2ef28345979d?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxmaXRuZXNzJTIwc21hcnR3YXRjaCUyMHdlYXJhYmxlfGVufDF8fHx8MTc2MjQ5MTY0Mnww&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral'
    },
    // GETTING STARTED - Additional articles
    {
      id: 'connecting-with-your-gp',
      title: 'Connecting with your real-life GP',
      category: 'Getting Started',
      readTime: '5 min',
      tags: ['gp', 'doctor', 'connection'],
      excerpt: 'Learn how to link your existing general practitioner to your Mediloop account for seamless care.',
      content: `# Connecting with Your Real-Life GP

Mediloop requires you to connect with your real-life general practitioner to ensure continuity of care and secure access to all platform features.

## Why Connect Your GP?

Continuity of care, regulatory compliance, and full feature access are ensured when you connect with your existing GP.

### How to Find Your GP

1. Go to Settings > My Healthcare Team
2. Search by name, practice, or location
3. Send connection request
4. Wait for GP approval (24-48 hours)

### What If My GP Isn't Listed?

- Invite them to join Mediloop
- We'll contact them on your behalf
- Temporary platform access while onboarding
- Or choose from our network GPs

## After Connection

Your GP can issue prescriptions, access your health data (with permission), and coordinate your care seamlessly.

Need help? Contact support@mediloop.com`,
      lastUpdated: '2024-11-07',
      helpful: 89,
      views: 445,
      imageUrl: 'https://images.unsplash.com/photo-1666214280557-f1b5022eb634?w=1080'
    },
    {
      id: 'understanding-mediloop-dashboard',
      title: 'Understanding the Mediloop dashboard',
      category: 'Getting Started',
      readTime: '4 min',
      tags: ['dashboard', 'navigation', 'interface'],
      excerpt: 'Navigate your Mediloop dashboard like a pro with this comprehensive guide to all features and sections.',
      content: `# Understanding the Mediloop Dashboard

Your Mediloop dashboard is your healthcare command center. Learn how to navigate and make the most of all available features.

## Dashboard Overview

### Main Sections
- **Home**: Quick access to upcoming appointments and health summaries
- **Consultations**: Book and manage all doctor visits
- **Prescriptions**: View and renew medications
- **Health Profile**: Manage your medical information
- **Pharmacy**: Order medications and track deliveries  
- **Chronic Care**: Monitor ongoing conditions
- **Rewards**: Track loyalty points and benefits

## Home Screen

Your personalized health hub showing:
- Next appointment countdown
- Recent consultation notes
- Medication reminders
- Health metric trends
- Quick action buttons
- Notifications and alerts

## Navigation Menu

Access everything via:
- **Top navigation bar**: Main sections
- **Sidebar menu**: Detailed sub-sections (desktop)
- **Bottom tab bar**: Quick access (mobile)
- **Search**: Find anything instantly
- **Profile icon**: Account settings

## Quick Actions

One-click access to:
- Book consultation
- Renew prescription  
- Message your doctor
- View test results
- Track medication delivery

## Notifications Center

Stay updated with:
- Appointment reminders
- Prescription status
- Lab results ready  
- Insurance updates
- Health tips

## Customization

Personalize your dashboard:
- Rearrange widgets
- Set preferred view (card/list)
- Choose default landing page  
- Customize notification preferences

## Mobile vs Desktop

The dashboard adapts automatically with responsive design for seamless experience across all devices.

## Tips for Efficiency

- Pin frequently used features
- Enable browser notifications
- Use keyboard shortcuts (desktop)
- Set up quick bookmarks
- Explore the search function

Need help? Our support team is available 24/7.`,
      lastUpdated: '2024-11-07',
      helpful: 122,
      views: 678,
      imageUrl: 'https://images.unsplash.com/photo-1747224317356-6dd1a4a078fd?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxoZWFsdGglMjBkYXNoYm9hcmQlMjBkaWdpdGFsfGVufDF8fHx8MTc2MjU2Mzc0MXww&ixlib=rb-4.1.0&q=80&w=1080'
    },
    {
      id: 'setting-up-health-profile',
      title: 'Setting up your health profile',
      category: 'Getting Started',
      readTime: '5 min',
      tags: ['profile', 'health', 'medical history'],
      excerpt: 'Complete your health profile for personalized care and faster consultations.',
      content: `# Setting Up Your Health Profile

A complete health profile ensures better care, faster consultations, and personalized health insights.

## Why Complete Your Profile?

- Doctors have your full medical history
- Faster consultation check-ins
- Accurate medication tracking
- Personalized health recommendations
- Emergency access to vital information

## Basic Information

Add essential details:
- Full legal name
- Date of birth
- Gender
- Blood type
- Height and weight
- Contact information
- Emergency contacts

## Medical History

Document your health background:
- Previous diagnoses
- Past surgeries and procedures
- Hospital admissions
- Family medical history
- Genetic conditions

## Current Medications

List all medications you're taking:
- Prescription medications
- Over-the-counter drugs
- Supplements and vitamins
- Dosage and frequency
- Prescribing doctor

## Allergies and Sensitivities

Critical safety information:
- Medication allergies
- Food allergies
- Environmental allergies
- Severity of reactions
- Alternative medications

## Chronic Conditions

Ongoing health conditions:
- Diagnosis date
- Current treatment plan
- Monitoring requirements
- Specialist information

## Lifestyle Information

Help doctors understand your health:
- Smoking status
- Alcohol consumption  
- Exercise habits
- Diet preferences
- Sleep patterns
- Stress levels

## Immunization Records

Track your vaccinations:
- Vaccine name and date
- Booster schedules
- Travel vaccinations
- Upload vaccine cards

## Privacy Controls

You decide what to share:
- Mark information as private
- Share with specific doctors only
- Temporary sharing options
- Emergency override settings

## Keeping It Updated

Best practices:
- Update after each diagnosis
- Add new medications immediately
- Record allergy reactions
- Annual health profile review
- Enable automatic reminders

## Importing Records

Transfer existing medical records:
- Upload PDF documents
- Scan paper records
- Import from other systems
- Request from previous providers

Your health profile is encrypted and GDPR compliant. Only you and authorized healthcare providers can access it.`,
      lastUpdated: '2024-11-07',
      helpful: 165,
      views: 812,
      imageUrl: 'https://images.unsplash.com/photo-1758691462814-485c3672e447?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxtZWRpY2FsJTIwcmVjb3JkcyUyMGRvY3VtZW50c3xlbnwxfHx8fDE3NjI1NjM3NDF8MA&ixlib=rb-4.1.0&q=80&w=1080'
    },
    {
      id: 'downloading-medical-documents',
      title: 'Downloading medical documents',
      category: 'Getting Started',
      readTime: '3 min',
      tags: ['documents', 'records', 'download'],
      excerpt: 'Learn how to access, download, and share your medical documents from Mediloop.',
      content: `# Downloading Medical Documents

All your medical documents are stored securely in Mediloop and available for download anytime.

## Available Documents

### Consultation Notes
- Doctor's observations
- Diagnosis and treatment plan
- Follow-up recommendations
- Session recordings (with consent)

### Prescriptions
- Active prescriptions
- Prescription history
- Secured prescriptions with QR codes
- Renewal confirmations

### Lab Results
- Blood tests
- Imaging reports (X-ray, MRI, CT)
- Pathology reports
- Diagnostic test results

### Insurance Documents
- Invoices and receipts
- Reimbursement confirmations
- Coverage certificates
- Claims history

### Health Reports
- Chronic care progress reports
- Vaccination certificates
- Fit-to-work certificates
- Travel health documents

## How to Download

### Individual Documents
1. Go to "Documents" section
2. Browse by category or date
3. Click document to preview
4. Click "Download" button
5. Choose format (PDF recommended)
6. Save to device

### Bulk Download
- Select multiple documents
- Click "Download Selected"
- Documents zipped automatically
- Save archive to device

## Sharing Documents

### With Healthcare Providers
- Share via secure link
- Set expiration time
- Track who accessed
- Revoke access anytime

### With Insurance
- Generate insurance package
- Includes all relevant documents
- Direct submit option available
- Automatic formatting

### With Family
- Add authorized family members
- Grant specific document access
- Time-limited sharing
- Audit trail maintained

## Document Organization

Keep everything organized:
- Create custom folders
- Tag important documents
- Star frequently accessed files
- Search by keyword or date
- Filter by document type

## Printing Documents

Print when needed:
- Optimized print layouts
- Include QR codes for verification
- Official letterhead included
- Multiple copies option

## Mobile Access

Documents available on mobile:
- Offline access to recent documents
- Cloud sync across devices
- Quick share from phone
- Mobile-optimized viewing

## Document Retention

We keep your documents:
- Active documents: Indefinitely
- Archived documents: 10 years
- Deleted documents: 90-day recovery
- Export all before account closure

## Security Features

Your documents are protected:
- End-to-end encryption
- Secure download links
- Watermarking for shared files
- Access logging
- Multi-factor authentication option

## Troubleshooting

### Can't Download?
- Check internet connection
- Try different browser
- Clear browser cache
- Contact support if persists

### Document Not Showing?
- Refresh the page
- Check filter settings
- Verify document was created
- Contact provider if missing

All documents comply with medical record regulations and are legally valid for insurance, legal, and medical purposes.`,
      lastUpdated: '2024-11-07',
      helpful: 98,
      views: 534,
      imageUrl: 'https://images.unsplash.com/photo-1758691462814-485c3672e447?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxtZWRpY2FsJTIwcmVjb3JkcyUyMGRvY3VtZW50c3xlbnwxfHx8fDE3NjI1NjM3NDF8MA&ixlib=rb-4.1.0&q=80&w=1080'
    },
    // ACCOUNT & BILLING - Additional articles
    {
      id: 'understanding-tiers-payant-reimbursement',
      title: 'Understanding tiers payant and reimbursement',
      category: 'Account',
      readTime: '6 min',
      tags: ['tiers payant', 'reimbursement', 'billing'],
      excerpt: 'Learn how tiers payant works and how you get reimbursed for healthcare services on Mediloop.',
      content: `# Understanding Tiers Payant and Reimbursement

Mediloop's integration with CNS and Assurance Maladie enables seamless third-party payment (tiers payant) and fast reimbursement.

## What is Tiers Payant?

Tiers payant (third-party payment) means:
- Your insurance pays the healthcare provider directly
- You only pay your co-payment (ticket modérateur)
- No upfront payment for covered services
- Instant reimbursement processing

## How It Works on Mediloop

### During Consultation
1. Doctor scans your CNS card/Carte Vitale
2. System verifies your coverage percentage
3. Insurance covers their portion automatically
4. You pay only your co-payment portion

### For Prescriptions
1. Prescription sent to your pharmacy
2. Pharmacy bills insurance directly
3. Tiers payant applied automatically
4. You pay reduced amount at delivery

## Coverage Percentages

### Luxembourg (CNS)
Standard coverage rates:
- Consultations: 80-100%
- Medications: 80-100% (depending on category)
- Chronic disease care: 100%
- Preventive care: 100%

### France (Assurance Maladie)
Base coverage (Sécurité sociale):
- GP consultation: 70%
- Specialist: 70%
- Medications: 15-100% (vignette system)
- Complementary insurance covers remainder

## Your Co-Payment

What you pay:
- **Luxembourg**: Typically 0-20% of consultation fee
- **France**: 30% of consultation + €1 participation
- Varies based on your insurance plan
- Chronic conditions often 100% covered

## Reimbursement Process

### Automatic Reimbursement
For covered services:
1. Claim submitted automatically after consultation
2. Insurance processes within 2-5 business days
3. Reimbursement sent to your bank account
4. Notification when funds transferred
5. View status in your dashboard

### Manual Claims
If automatic fails:
1. Download invoice from Mediloop
2. Submit to your insurance portal
3. Track claim manually
4. Upload proof of payment
5. Receive reimbursement per insurance timeline

## Reimbursement Timeline

**CNS (Luxembourg)**:
- Standard claims: 2-5 business days
- Complex cases: Up to 10 days
- Direct bank deposit

**Assurance Maladie (France)**:
- Standard claims: 5-10 business days
- With mutuelle: Additional 3-5 days
- Direct bank deposit or check

## Complementary Insurance

### How It Works
1. Base insurance (CNS/AM) pays first
2. Complementary insurance pays remainder
3. Both processed automatically
4. You receive full reimbursement

### Adding Complementary Insurance
- Upload policy information
- Link to primary insurance
- Set coordination of benefits
- Automatic dual claims

## Tracking Reimbursements

Monitor all claims:
- Dashboard shows claim status
- Real-time processing updates
- Estimated reimbursement amount
- Payment history
- Download statements

## Common Scenarios

### Scenario 1: Standard Consultation
- Consultation fee: €50
- CNS coverage (80%): €40
- Your payment: €10
- Reimbursement: None needed (tiers payant applied)

### Scenario 2: Medication Purchase
- Medication cost: €30
- Insurance coverage (80%): €24
- Your payment: €6
- Process: Automatic at pharmacy

### Scenario 3: Non-Covered Service
- Service cost: €100
- Insurance coverage: €0
- Your payment: €100
- Option: Use loyalty points or wallet credit

## Out-of-Pocket Maximum

### Luxembourg
- Annual cap applies
- Chronic conditions may have special limits
- Once reached, 100% coverage
- Resets annually

### France
- Affection longue durée (ALD) = 100% coverage
- Standard care has participation fees
- Mutuelle often covers gaps

## Non-Covered Services

Some services require full payment:
- Cosmetic procedures
- Non-essential wellness services
- Alternative medicine (unless covered)
- Premium services

Payment options:
- Credit/debit card
- Wallet funds
- Loyalty points conversion
- Payment plans available

## International Patients

**European Health Insurance Card (EHIC)**:
- Accepted for EU citizens
- Emergency care covered
- Upload EHIC to profile
- Same tiers payant process

## Troubleshooting

### Claim Rejected
Common reasons:
- Card not scanned properly
- Coverage lapsed
- Service not covered
- Pre-authorization missing

**Solution**: Contact insurance or Mediloop support

### Delayed Reimbursement
- Check claim status
- Verify bank details
- Contact insurance provider
- Escalate if overdue

## Tax Deductions

Keep records for:
- Health expense deductions
- Annual tax filing
- Export yearly summary from Mediloop
- Includes all out-of-pocket costs

## Tips for Smooth Reimbursement

✅ Keep insurance information current  
✅ Scan card at every consultation  
✅ Verify coverage before appointment  
✅ Check claim status regularly  
✅ Update bank details promptly  
✅ Save all receipts as backup  

Need help with reimbursement? Contact our insurance specialists at insurance@mediloop.com.`,
      lastUpdated: '2024-11-07',
      helpful: 203,
      views: 1124,
      imageUrl: 'https://images.unsplash.com/photo-1635231152740-dcfba853f33d?w=1080'
    },
    // ACCOUNT - Additional articles
    {
      id: 'scanning-cns-carte-vitale',
      title: 'Scanning your CNS card or Carte Vitale',
      category: 'Account',
      readTime: '3 min',
      tags: ['CNS', 'carte vitale', 'scanning'],
      excerpt: 'Quick guide to scanning and linking your health insurance card to Mediloop.',
      content: `# Scanning Your CNS Card or Carte Vitale

Quickly link your insurance by scanning your health card for instant verification.

## How to Scan
1. Go to Settings > Insurance
2. Tap "Scan Card"
3. Position card in frame
4. Verify extracted information

Your card information is encrypted and secure!`,
      lastUpdated: '2024-11-07',
      helpful: 145,
      views: 678,
      imageUrl: 'https://images.unsplash.com/photo-1635231152740-dcfba853f33d?w=1080'
    },
    {
      id: 'updating-payment-methods',
      title: 'Updating payment methods',
      category: 'Account',
      readTime: '4 min',
      tags: ['payment', 'billing', 'credit card'],
      excerpt: 'Learn how to add, update, or remove payment methods for consultations and pharmacy purchases.',
      content: `# Updating Payment Methods

Manage your payment options for seamless checkout and automatic billing.

## Adding a Payment Method
1. Go to Settings > Payment Methods
2. Click "Add Card"
3. Enter card details
4. Save securely

## Payment Security
- PCI DSS compliant
- 3D Secure authentication
- Encrypted transactions

Auto-billing only with your consent!`,
      lastUpdated: '2024-11-07',
      helpful: 112,
      views: 598,
      imageUrl: 'https://images.unsplash.com/photo-1735825764445-af30f44dc49f?w=1080'
    },
    {
      id: 'viewing-consultation-history',
      title: 'Viewing your consultation history',
      category: 'Account',
      readTime: '3 min',
      tags: ['consultations', 'history', 'records'],
      excerpt: 'Access all your past consultations, doctor notes, and prescriptions in one place.',
      content: `# Viewing Your Consultation History

Access your complete medical consultation history anytime, anywhere.

## Accessing Your History
1. Go to Dashboard
2. Click "Consultations" tab
3. View chronological list
4. Filter by date, doctor, or type

## What's Included?
- Date and time
- Doctor's name
- Consultation type
- Diagnosis and notes
- Prescriptions issued
- Attached documents

Your complete medical journey in one place!`,
      lastUpdated: '2024-11-07',
      helpful: 98,
      views: 512,
      imageUrl: 'https://images.unsplash.com/photo-1758691462814-485c3672e447?w=1080'
    },
    {
      id: 'understanding-invoice-breakdown',
      title: 'Understanding your invoice breakdown',
      category: 'Account',
      readTime: '5 min',
      tags: ['invoice', 'billing', 'charges'],
      excerpt: 'Detailed explanation of charges, insurance coverage, and what you pay on Mediloop.',
      content: `# Understanding Your Invoice Breakdown

Every Mediloop invoice is transparent and detailed.

## Cost Breakdown Example
**Total Fee:** €50
- Base consultation: €45
- Video fee: €5

**Insurance Coverage (80%):** -€40  
**Your Co-payment:** €10

## What's Included
- Service codes
- Insurance portion
- Your portion
- VAT and taxes
- Payment method used

Keep invoices for health expense deductions!`,
      lastUpdated: '2024-11-07',
      helpful: 134,
      views: 892,
      imageUrl: 'https://images.unsplash.com/photo-1735825764445-af30f44dc49f?w=1080'
    },
    // CONSULTATIONS - New category articles
    {
      id: 'booking-gp-consultation',
      title: 'Booking a GP consultation',
      category: 'Consultations',
      readTime: '4 min',
      tags: ['booking', 'GP', 'appointment'],
      excerpt: 'Step-by-step guide to booking consultations with your general practitioner on Mediloop.',
      content: `# Booking a GP Consultation

Book video, phone, or in-person appointments with your GP in just a few clicks.

## Booking Steps
1. Dashboard > "Book Consultation"
2. Choose type (video/phone/in-person)
3. Select date & time
4. Provide reason for visit
5. Confirm booking

## After Booking
- Email confirmation
- Calendar invite
- SMS reminder (24h before)
- App notification (1h before)

## Preparation Tips
- Test camera/microphone
- Find quiet space
- List current medications
- Write down questions

Book your appointment today!`,
      lastUpdated: '2024-11-07',
      helpful: 223,
      views: 1456,
      imageUrl: 'https://images.unsplash.com/photo-1758691463606-1493d79cc577?w=1080'
    },
    {
      id: 'scheduling-specialist-appointments',
      title: 'Scheduling specialist appointments',
      category: 'Consultations',
      readTime: '5 min',
      tags: ['specialist', 'referral', 'appointment'],
      excerpt: 'How to find specialists, get referrals, and book specialized care on Mediloop.',
      content: `# Scheduling Specialist Appointments

Access specialized healthcare providers for specific medical conditions.

## Types of Specialists
- Cardiologists
- Dermatologists
- Endocrinologists
- Gynecologists
- Neurologists
- And many more!

## Getting a Referral
1. Consult with your GP
2. GP creates digital referral
3. Sent directly to specialist
4. You receive notification
5. Book appointment

## Finding Specialists
Search by:
- Specialty type
- Location
- Languages spoken
- Patient ratings
- Availability

Get expert care when you need it!`,
      lastUpdated: '2024-11-07',
      helpful: 189,
      views: 1123,
      imageUrl: 'https://images.unsplash.com/photo-1758691463606-1493d79cc577?w=1080'
    },
    {
      id: 'follow-up-consultations',
      title: 'Booking follow-up consultations',
      category: 'Consultations',
      readTime: '3 min',
      tags: ['follow-up', 'appointment', 'recurring'],
      excerpt: 'Schedule follow-up appointments and recurring check-ins with your healthcare provider.',
      content: `# Booking Follow-Up Consultations

Easily schedule follow-up visits to track your treatment progress.

## Why Follow-Ups Matter
- Monitor treatment effectiveness
- Adjust medications if needed
- Track chronic conditions
- Ensure full recovery

## How to Book
1. From previous consultation notes
2. Click "Schedule Follow-Up"
3. Select date/time
4. Consultation type auto-fills
5. Confirm booking

## Recurring Appointments
For chronic care:
- Set weekly/monthly schedule
- Automatic reminders
- Easy rescheduling
- Same doctor each time

Your health journey, simplified!`,
      lastUpdated: '2024-11-07',
      helpful: 156,
      views: 892,
      imageUrl: 'https://images.unsplash.com/photo-1758691463606-1493d79cc577?w=1080'
    },
    {
      id: 'doctor-availability-time-slots',
      title: 'Understanding doctor availability',
      category: 'Consultations',
      readTime: '4 min',
      tags: ['availability', 'scheduling', 'time slots'],
      excerpt: 'Learn how doctor schedules work and how to find the best appointment times.',
      content: `# Understanding Doctor Availability

Find the perfect appointment time that fits your schedule.

## Viewing Availability
- Calendar view shows open slots
- Green = Available
- Gray = Booked
- Red = Doctor unavailable

## Time Zones
Your local timezone displayed automatically.

## Peak vs Off-Peak
**Peak times (harder to book):**
- Monday mornings
- Lunch hours
- After work (5-7 PM)

**Easier booking:**
- Mid-morning (10-11 AM)
- Early afternoon (2-3 PM)
- Weekend mornings

## Same-Day Booking
Check "Available Now" for urgent consultations within 2 hours.

## Booking in Advance
Schedule up to 3 months ahead for routine care.

Plan ahead for better availability!`,
      lastUpdated: '2024-11-07',
      helpful: 134,
      views: 723,
      imageUrl: 'https://images.unsplash.com/photo-1758691463606-1493d79cc577?w=1080'
    },
    {
      id: 'video-consultation-expectations',
      title: 'What to expect during a video consultation',
      category: 'Consultations',
      readTime: '5 min',
      tags: ['video', 'teleconsultation', 'virtual'],
      excerpt: 'Everything you need to know about your video consultation experience.',
      content: `# What to Expect During a Video Consultation

Your virtual doctor visit is as effective as in-person care.

## Before the Call
- Test your camera and microphone
- Find a quiet, well-lit space
- Have your health card ready
- Prepare questions

## Joining the Call
1. Click "Join Consultation" in dashboard
2. Browser requests camera/microphone permission
3. Grant access
4. Wait in virtual waiting room
5. Doctor joins within 2-3 minutes

## During the Consultation
- Face-to-face conversation
- Doctor asks about symptoms
- Visual examination (show affected areas)
- Discuss treatment options
- Prescriptions issued digitally

## Technical Features
- Screen sharing for documents
- Chat for sharing links/info
- Recording (with consent)
- Real-time notes

## What Doctors Can Diagnose
- Common illnesses (cold, flu)
- Skin conditions
- Mental health concerns
- Chronic disease management
- Prescription renewals
- Lab result reviews

## What Requires In-Person
- Physical examinations
- Procedures
- Certain diagnostics
- Emergency care

## After the Call
- Consultation notes emailed
- Prescriptions sent to pharmacy
- Follow-up scheduled if needed
- Feedback survey

Virtual care, real results!`,
      lastUpdated: '2024-11-07',
      helpful: 267,
      views: 1678,
      imageUrl: 'https://images.unsplash.com/photo-1758691463606-1493d79cc577?w=1080'
    },
    // PRESCRIPTIONS - New category articles
    {
      id: 'receiving-prescriptions-teleconsultation',
      title: 'Receiving prescriptions after teleconsultation',
      category: 'Prescriptions',
      readTime: '4 min',
      tags: ['prescription', 'teleconsultation', 'medication'],
      excerpt: 'How digital prescriptions work and how to receive medications after virtual consultations.',
      content: `# Receiving Prescriptions After Teleconsultation

Get your medications delivered after virtual doctor visits.

## Digital Prescriptions
- Issued during consultation
- Sent directly to your pharmacy
- Legally valid
- QR code secured

## How It Works
1. Doctor prescribes medication
2. Digital prescription created
3. Sent to your default pharmacy
4. Pharmacy prepares order
5. You receive notification
6. Medication delivered or pickup

## Viewing Your Prescription
- Available in app immediately
- Shows medication name
- Dosage instructions
- Duration of treatment
- Refills allowed
- Special instructions

## Choosing Pharmacy
During consultation, select:
- Your default pharmacy
- Or choose different one
- Delivery or pickup option

## Prescription Types

**Standard Medications:**
- Sent immediately
- Ready in 2-4 hours
- Home delivery available

**Controlled Substances:**
- May require additional verification
- Signature at delivery
- ID check required

## What if Pharmacy Doesn't Have It?
- Pharmacy contacts you
- Suggests alternative pharmacy
- Or orders from supplier
- You're notified of delays

Your prescription, delivered!`,
      lastUpdated: '2024-11-07',
      helpful: 198,
      views: 1234,
      imageUrl: 'https://images.unsplash.com/photo-1550572017-54b7f54d1f75?w=1080'
    },
    {
      id: 'setting-default-pharmacy',
      title: 'Setting your default pharmacy',
      category: 'Prescriptions',
      readTime: '3 min',
      tags: ['pharmacy', 'default', 'preferences'],
      excerpt: 'Choose your preferred pharmacy for prescription fulfillment and delivery.',
      content: `# Setting Your Default Pharmacy

Choose where your prescriptions are filled for faster service.

## Why Set a Default?
- Faster prescription processing
- Consistent service
- Build relationship with pharmacist
- Automatic routing

## How to Set Default
1. Settings > Pharmacy Preferences
2. Search for pharmacy by:
   - Name
   - Location/address
   - Postal code
3. Select from results
4. Click "Set as Default"

## Choosing the Right Pharmacy
Consider:
- Location/distance
- Delivery options
- Operating hours
- Services offered
- Customer ratings
- Insurance accepted

## Partner Pharmacies
All partner pharmacies offer:
- Mediloop integration
- Home delivery
- Digital prescription processing
- Insurance direct billing
- Professional consultation

## Changing Your Default
- Update anytime
- Takes effect immediately
- Previous pharmacy notified
- Records transferred if needed

## Multiple Pharmacies
Can use different pharmacies for:
- Different medications
- Specific services
- Travel/temporary location

Your preferred pharmacy, ready when you need it!`,
      lastUpdated: '2024-11-07',
      helpful: 145,
      views: 876,
      imageUrl: 'https://images.unsplash.com/photo-1631367771698-606007aecd52?w=1080'
    },
    {
      id: 'understanding-secured-prescriptions',
      title: 'Understanding secured prescriptions',
      category: 'Prescriptions',
      readTime: '4 min',
      tags: ['security', 'prescription', 'verification'],
      excerpt: 'Learn about prescription security features and how Mediloop prevents fraud.',
      content: `# Understanding Secured Prescriptions

Mediloop prescriptions are protected with advanced security features.

## Security Features

**QR Code:**
- Unique for each prescription
- Encrypted information
- Scanned by pharmacy
- Prevents counterfeiting

**Digital Signature:**
- Doctor's certified signature
- Legally binding
- Timestamp verified
- Tamper-proof

**Blockchain Verification:**
- Prescription recorded
- Immutable record
- Audit trail maintained

## Why Security Matters
- Prevents prescription fraud
- Stops medication abuse
- Protects your identity
- Ensures authenticity

## Pharmacy Verification
When you pickup/receive:
1. Pharmacy scans QR code
2. Verifies with Mediloop system
3. Confirms patient identity
4. Dispenses medication
5. Updates prescription status

## Controlled Substances
Extra security for:
- Opioids
- Benzodiazepines
- Stimulants
- Other controlled drugs

Requires:
- ID verification
- Signature
- Photo documentation

## Your Safety First
All prescriptions tracked to prevent:
- Double filling
- Medication interactions
- Abuse potential
- Insurance fraud

Secure prescriptions, safe medication!`,
      lastUpdated: '2024-11-07',
      helpful: 112,
      views: 645,
      imageUrl: 'https://images.unsplash.com/photo-1550572017-54b7f54d1f75?w=1080'
    },
    {
      id: 'tracking-prescription-status',
      title: 'Tracking prescription status',
      category: 'Prescriptions',
      readTime: '3 min',
      tags: ['tracking', 'status', 'prescription'],
      excerpt: 'Monitor your prescription from doctor to delivery in real-time.',
      content: `# Tracking Prescription Status

Know exactly where your medication is at all times.

## Prescription Stages

**1. Prescribed**
- Doctor issues prescription
- Sent to pharmacy
- Status: Pending

**2. Received by Pharmacy**
- Pharmacy confirms receipt
- Begins preparation
- Status: Processing

**3. Being Prepared**
- Pharmacist fills prescription
- Quality check performed
- Status: In Preparation

**4. Ready**
- Pickup: Ready for collection
- Delivery: Packed for shipping
- Status: Ready

**5. Out for Delivery**
- Courier assigned
- GPS tracking active
- Status: In Transit

**6. Delivered**
- Received by you
- Signature confirmed
- Status: Complete

## How to Track
1. Go to Prescriptions
2. Select active prescription
3. View status timeline
4. See estimated times
5. Track delivery location

## Notifications
You receive alerts for:
- Prescription sent
- Pharmacy received
- Ready for pickup/delivery
- Out for delivery
- Delivered

## Delivery Tracking
Real-time GPS showing:
- Courier location
- Estimated arrival
- Number of stops before you

Stay informed every step!`,
      lastUpdated: '2024-11-07',
      helpful: 167,
      views: 934,
      imageUrl: 'https://images.unsplash.com/photo-1646392206581-2527b1cae5cb?w=1080'
    },
    {
      id: 'requesting-prescription-renewals',
      title: 'Requesting prescription renewals',
      category: 'Prescriptions',
      readTime: '4 min',
      tags: ['renewal', 'refill', 'prescription'],
      excerpt: 'How to renew your medications without booking a full consultation.',
      content: `# Requesting Prescription Renewals

Renew your regular medications quickly and easily.

## Eligible for Renewal?
Prescriptions that can be renewed:
- Chronic condition medications
- Previously prescribed
- No dosage changes needed
- Doctor allows refills

Cannot be renewed online:
- Controlled substances
- First-time prescriptions
- Changed symptoms
- Expired prescriptions (>1 year)

## How to Request Renewal
1. Go to Prescriptions
2. Select medication to renew
3. Click "Request Renewal"
4. Confirm current information:
   - Still taking medication?
   - Any side effects?
   - Dosage still appropriate?
5. Submit request

## Review Process
- Doctor reviews within 24 hours
- May request consultation if needed
- Approves or modifies
- New prescription sent to pharmacy

## Auto-Renewal Programs
For chronic medications:
- Set up automatic renewals
- Delivered on schedule
- Doctor reviews quarterly
- Never run out

## Renewal Fees
- Often lower than full consultation
- Insurance typically covers
- Check your plan details

## When to Consult Instead
Book consultation if:
- Medication not working
- Experiencing side effects
- Dosage feels wrong
- New symptoms appeared
- Questions about treatment

Quick renewals for ongoing care!`,
      lastUpdated: '2024-11-07',
      helpful: 201,
      views: 1345,
      imageUrl: 'https://images.unsplash.com/photo-1646392206581-2527b1cae5cb?w=1080'
    },
    // PHARMACY - Additional articles
    {
      id: 'choosing-pharmacy-partner',
      title: 'Choosing the right pharmacy partner',
      category: 'Pharmacy',
      readTime: '4 min',
      tags: ['pharmacy', 'selection', 'partner'],
      excerpt: 'Tips for selecting the best pharmacy for your needs on Mediloop.',
      content: `# Choosing the Right Pharmacy Partner

Find the perfect pharmacy for your medication needs.

## What to Consider

**Location:**
- Proximity to home/work
- Delivery range
- Multiple locations

**Services:**
- Home delivery
- Express delivery
- Medication counseling
- Vaccine administration
- Health screenings

**Operating Hours:**
- Late night options
- Weekend availability
- 24/7 pharmacies

**Specializations:**
- Compound medications
- Diabetic supplies
- Medical equipment
- Rare medications

## Pharmacy Ratings
Check reviews for:
- Service quality
- Delivery speed
- Pharmacist knowledge
- Problem resolution
- Overall satisfaction

## Insurance Compatibility
Ensure pharmacy accepts:
- Your CNS/Assurance Maladie
- Complementary insurance
- Direct billing

## Services Comparison
Compare pharmacies by:
- Delivery fees
- Delivery times
- Product range
- Additional services
- Customer support

Choose the pharmacy that fits your lifestyle!`,
      lastUpdated: '2024-11-07',
      helpful: 123,
      views: 678,
      imageUrl: 'https://images.unsplash.com/photo-1631367771698-606007aecd52?w=1080'
    },
    {
      id: 'tracking-medication-delivery',
      title: 'Tracking your medication delivery',
      category: 'Pharmacy',
      readTime: '3 min',
      tags: ['delivery', 'tracking', 'medication'],
      excerpt: 'Real-time tracking of your medication from pharmacy to your doorstep.',
      content: `# Tracking Your Medication Delivery

Know exactly when your medications will arrive.

## Tracking Features

**Real-Time GPS:**
- See courier location
- Estimated arrival time
- Number of stops before you

**Status Updates:**
1. Order Received
2. Being Prepared
3. Out for Delivery
4. Delivered

## Notifications
Receive alerts via:
- Push notifications
- SMS messages
- Email updates

## Delivery Window
- 2-hour delivery window
- Update if delays occur
- Contact courier directly

## Delivery Instructions
Customize:
- Safe place instructions
- Buzzer code
- Contact preferences
- Special requests

## Contactless Delivery
- Photo confirmation
- Signature not required (standard items)
- Controlled substances need signature

Track your medication in real-time!`,
      lastUpdated: '2024-11-07',
      helpful: 178,
      views: 1023,
      imageUrl: 'https://images.unsplash.com/photo-1705831116680-caa2197a3429?w=1080'
    },
    {
      id: 'medication-substitutions',
      title: 'Understanding medication substitutions',
      category: 'Pharmacy',
      readTime: '4 min',
      tags: ['substitution', 'generic', 'medication'],
      excerpt: 'Learn about generic substitutions and when pharmacies can change your medication.',
      content: `# Understanding Medication Substitutions

Why pharmacies sometimes substitute medications and how it works.

## What is Substitution?

Replacing prescribed brand medication with:
- Generic equivalent
- Different brand (same active ingredient)
- Different dosage form

## When Substitution Happens

**Stock Issues:**
- Prescribed medication unavailable
- Temporary shortage
- Discontinued product

**Insurance Preference:**
- Generic preferred
- Cost savings
- Formulary requirements

**Pharmaceutical Equivalence:**
- Same active ingredient
- Same strength
- Same dosage form
- Bioequivalent

## Generic vs Brand
- Same active ingredient
- Same therapeutic effect
- Lower cost
- Different inactive ingredients

## Your Rights
- Be informed of substitutions
- Approve or reject change
- Doctor can specify "no substitution"
- Choose brand if preferred (may cost more)

## Notification Process
1. Pharmacy identifies substitution need
2. You're notified via app
3. Pharmacist explains difference
4. You approve or decline
5. Doctor consulted if needed

## Cost Implications
- Generics often cheaper
- Insurance may not cover brand
- Co-pay differences
- Savings passed to you

Same medication, better price!`,
      lastUpdated: '2024-11-07',
      helpful: 145,
      views: 789,
      imageUrl: 'https://images.unsplash.com/photo-1646392206581-2527b1cae5cb?w=1080'
    },
    {
      id: 'recurring-medication-orders',
      title: 'Setting up recurring medication orders',
      category: 'Pharmacy',
      readTime: '4 min',
      tags: ['recurring', 'subscription', 'auto-refill'],
      excerpt: 'Automate your regular medication deliveries and never run out.',
      content: `# Setting Up Recurring Medication Orders

Never run out of your regular medications with auto-refill.

## What is Auto-Refill?

Automatic prescription renewal and delivery:
- Schedule based on your needs
- Delivered before you run out
- Doctor approval automatic (for ongoing prescriptions)
- Cancel or skip anytime

## Setting It Up
1. Go to medication profile
2. Enable "Auto-Refill"
3. Set delivery frequency:
   - Every 30 days
   - Every 60 days
   - Every 90 days
   - Custom schedule
4. Choose delivery day
5. Confirm

## How It Works
- System calculates when you'll run out
- Automatically sends renewal to doctor
- Doctor approves (or schedules check-in)
- Pharmacy prepares order
- Delivered on schedule

## Managing Subscriptions
**Pause Delivery:**
- Going on vacation
- Have extra supply
- Temporary hold

**Skip a Delivery:**
- One-time skip
- Doesn't affect future schedule

**Change Frequency:**
- Update anytime
- Takes effect next order

**Cancel:**
- Stop at any time
- No fees or penalties

## Benefits
✅ Never run out  
✅ Save time  
✅ Consistent pricing  
✅ Loyalty points on each order  
✅ Pharmacist monitors for interactions  

## Costs
- Same price as one-time orders
- Insurance coverage applies
- Delivery fee waived (Gold members)

## Ideal For
- Chronic condition medications
- Daily vitamins
- Birth control
- Blood pressure medications
- Diabetes supplies

Set it and forget it!`,
      lastUpdated: '2024-11-07',
      helpful: 234,
      views: 1456,
      imageUrl: 'https://images.unsplash.com/photo-1705831116680-caa2197a3429?w=1080'
    },
    // CHRONIC CARE - Additional articles
    {
      id: 'working-with-care-plans',
      title: 'Working with doctor care plans',
      category: 'Chronic Care',
      readTime: '5 min',
      tags: ['care plan', 'chronic', 'management'],
      excerpt: 'How personalized care plans help you manage chronic conditions effectively.',
      content: `# Working with Doctor Care Plans

Personalized plans to help you manage chronic conditions.

## What is a Care Plan?

A customized roadmap for managing your condition:
- Treatment goals
- Medication schedule
- Lifestyle modifications
- Monitoring requirements
- Follow-up schedule

## Creating Your Plan
1. Doctor assesses your condition
2. Sets specific health goals
3. Outlines treatment approach
4. Schedules regular check-ins
5. You review and agree

## Components

**Medications:**
- List of all prescribed medications
- Dosing schedule
- How to take each
- Side effects to watch for

**Monitoring:**
- Vital signs to track
- How often to measure
- Target ranges
- When to alert doctor

**Lifestyle:**
- Diet recommendations
- Exercise goals
- Sleep targets
- Stress management

**Appointments:**
- Regular check-in frequency
- Lab tests schedule
- Specialist visits
- Emergency contacts

## Tracking Progress
- Log symptoms daily
- Record measurements
- Track medication adherence
- Note side effects
- Document lifestyle changes

## Care Plan Benefits
- Clear treatment roadmap
- Better health outcomes
- Early problem detection
- Coordinated team approach
- Your active participation

## Adjusting Your Plan
Plans evolve based on:
- Your progress
- New symptoms
- Test results
- Lifestyle changes
- Treatment effectiveness

## Care Team Coordination
Your plan shared with:
- Primary GP
- Specialists
- Pharmacist
- Care coordinators
- Family (with your permission)

Personalized care for better health!`,
      lastUpdated: '2024-11-07',
      helpful: 189,
      views: 1123,
      imageUrl: 'https://images.unsplash.com/photo-1700832082200-af7deeb63d9b?w=1080'
    },
    {
      id: 'understanding-automated-reminders',
      title: 'Understanding automated health reminders',
      category: 'Chronic Care',
      readTime: '4 min',
      tags: ['reminders', 'automation', 'chronic'],
      excerpt: 'How Mediloop helps you stay on track with automated medication and health reminders.',
      content: `# Understanding Automated Health Reminders

Never miss a dose or check-up with smart reminders.

## Types of Reminders

**Medication Reminders:**
- Time to take medication
- Refill needed
- Running low
- Missed dose alert

**Health Monitoring:**
- Check blood pressure
- Test blood glucose
- Weigh yourself
- Log symptoms

**Appointments:**
- Upcoming consultation
- Lab test due
- Specialist visit
- Annual check-up

**Lifestyle:**
- Exercise goal
- Meal planning
- Sleep schedule
- Medication pickup

## Setting Up Reminders
1. Go to Chronic Care > Reminders
2. Select reminder type
3. Set frequency and time
4. Choose notification method
5. Customize message

## Notification Options
- Push notifications
- SMS text
- Email
- Phone call (for critical reminders)

## Smart Features

**Snooze:**
- Remind me in 10/30/60 minutes
- Escalates if repeatedly ignored

**Confirm:**
- Mark as completed
- System tracks adherence
- Generates reports

**Skip:**
- One-time skip (with reason)
- Doesn't affect future reminders

## Adherence Tracking
- View completion rates
- Identify patterns
- Share with doctor
- Earn loyalty points for consistency

## Family Caregiver Access
- Add family members
- They receive reminders too
- Coordinate care together
- Emergency contacts notified

Stay on track with smart reminders!`,
      lastUpdated: '2024-11-07',
      helpful: 212,
      views: 1289,
      imageUrl: 'https://images.unsplash.com/photo-1758691462413-b07dee2933fe?w=1080'
    },
    {
      id: 'managing-multiple-conditions',
      title: 'Managing multiple chronic conditions',
      category: 'Chronic Care',
      readTime: '5 min',
      tags: ['multiple conditions', 'complex care'],
      excerpt: 'Coordinating care when you have more than one chronic condition.',
      content: `# Managing Multiple Chronic Conditions

Comprehensive care coordination for complex health needs.

## Common Combinations
- Diabetes + Hypertension
- Heart disease + Diabetes
- Asthma + Allergies
- Arthritis + Heart disease

## Challenges

**Multiple Medications:**
- Drug interactions
- Complex schedules
- High costs
- Side effects

**Multiple Doctors:**
- Coordinating care
- Conflicting advice
- Duplicate tests
- Communication gaps

**Overlapping Symptoms:**
- Hard to identify cause
- Treatment conflicts
- Medication overlap

## Mediloop Solutions

**Unified Care Plan:**
- All conditions in one plan
- Integrated treatment approach
- Prioritized goals
- Coordinated scheduling

**Medication Management:**
- Interaction checking
- Combined schedules
- Single pharmacy
- Cost optimization

**Care Team Coordination:**
- All providers access same info
- Shared treatment goals
- Integrated notes
- Team consultations

## Tracking Multiple Conditions
- Separate tracking for each
- Combined health dashboard
- Trend analysis
- Alert thresholds

## Simplifying Your Routine
- Combined medication times
- Batch appointments
- Shared lifestyle modifications
- Integrated reminders

## Cost Management
- Insurance coordination
- Generic options
- Combination therapies
- Preventive care emphasis

Integrated care, better outcomes!`,
      lastUpdated: '2024-11-07',
      helpful: 167,
      views: 934,
      imageUrl: 'https://images.unsplash.com/photo-1758691462123-8a17ae95d203?w=1080'
    },
    {
      id: 'tracking-chronic-care-progress',
      title: 'Tracking your chronic care progress',
      category: 'Chronic Care',
      readTime: '4 min',
      tags: ['tracking', 'progress', 'metrics'],
      excerpt: 'Monitor your health journey and see improvements over time.',
      content: `# Tracking Your Chronic Care Progress

Visualize your health improvements and stay motivated.

## What to Track

**Health Metrics:**
- Blood pressure
- Blood glucose
- Weight
- Heart rate
- Oxygen saturation

**Symptoms:**
- Frequency
- Severity
- Triggers
- Duration

**Medications:**
- Adherence rate
- Side effects
- Effectiveness

**Lifestyle:**
- Exercise minutes
- Diet compliance
- Sleep quality
- Stress levels

## Progress Dashboard
View all your data:
- Charts and graphs
- Trend lines
- Comparison to goals
- Historical data

## Reports
Generate reports for:
- Doctor visits
- Insurance claims
- Personal records
- Sharing with family

## Goal Setting
- Set SMART goals
- Track progress
- Celebrate milestones
- Adjust targets

## Insights
AI-powered analysis shows:
- Patterns and trends
- Risk factors
- Improvement areas
- Success factors

## Sharing Progress
- With your care team
- With family
- With insurance (if needed)
- Export for records

See your health journey!`,
      lastUpdated: '2024-11-07',
      helpful: 198,
      views: 1167,
      imageUrl: 'https://images.unsplash.com/photo-1700832082200-af7deeb63d9b?w=1080'
    },
    // REWARDS - Additional articles
    {
      id: 'earning-points-referrals',
      title: 'Earning points through referrals',
      category: 'Rewards',
      readTime: '4 min',
      tags: ['referrals', 'points', 'rewards'],
      excerpt: 'Maximize your loyalty points by referring friends and family to Mediloop.',
      content: `# Earning Points Through Referrals

Share Mediloop with friends and family, earn rewards together!

## Referral Rewards

**You Earn:**
- 500 points per referred friend
- 250 bonus points when they book first consultation
- No limit on referrals!

**Your Friend Gets:**
- 200 welcome points
- €10 off first consultation
- Special onboarding perks

## How to Refer

### Share Your Code
1. Go to Rewards > Referrals
2. Find your unique referral code
3. Share via:
   - Email
   - SMS
   - WhatsApp
   - Social media
   - Copy link

### Track Referrals
See who:
- Clicked your link
- Signed up
- Completed first consultation
- Points you earned

## Bonus Opportunities

**Referral Milestones:**
- 5 referrals: 1,000 bonus points
- 10 referrals: 2,500 bonus points
- 25 referrals: 10,000 bonus points + Gold status

**Family Plan:**
- Refer 3+ family members
- Get Family Care package discount
- Shared loyalty benefits

## Best Practices

**Who to Refer:**
- Friends and family
- Coworkers
- Social media followers
- Community groups

**How to Share:**
- Personal message explaining benefits
- Share your positive experience
- Highlight specific features
- Mention welcome bonus

## Referral Leaderboard
- Monthly top referrers
- Special recognition
- Exclusive rewards
- Feature in newsletter

Sharing is caring (and rewarding)!`,
      lastUpdated: '2024-11-07',
      helpful: 234,
      views: 1456,
      imageUrl: 'https://images.unsplash.com/photo-1616963760142-e6c7829fa7e4?w=1080'
    },
    {
      id: 'converting-points-wallet-funds',
      title: 'Converting points to wallet funds',
      category: 'Rewards',
      readTime: '3 min',
      tags: ['conversion', 'wallet', 'points'],
      excerpt: 'Turn your loyalty points into wallet credit for consultations and purchases.',
      content: `# Converting Points to Wallet Funds

Use your loyalty points to pay for healthcare services.

## Conversion Rate
**100 points = €1**

## How to Convert
1. Go to Rewards > My Points
2. Click "Convert to Wallet"
3. Enter points amount
4. Confirm conversion
5. Credit added instantly

## Minimum Conversion
- Minimum: 500 points (€5)
- No maximum limit
- Convert anytime

## Using Wallet Funds

**Accepted For:**
- Consultation co-payments
- Prescription costs
- Pharmacy purchases
- Delivery fees
- Premium services

**Not Accepted For:**
- Insurance-covered portions
- Third-party services
- Refundable deposits

## Wallet Balance
View in dashboard:
- Current balance
- Transaction history
- Expiration dates
- Pending credits

## Strategic Conversion

**When to Convert:**
- Before expensive procedures
- When close to expiration
- For large pharmacy orders
- To reach tier benefits

**When to Save:**
- Building for bigger redemption
- Earning tier bonuses
- Special promotions coming
- No immediate needs

## Combined Payments
Pay with:
- Wallet funds (points converted)
- Credit card (remaining balance)
- Insurance (covered portion)

All in one transaction!

Turn rewards into savings!`,
      lastUpdated: '2024-11-07',
      helpful: 198,
      views: 1234,
      imageUrl: 'https://images.unsplash.com/photo-1566592802393-3890b711bc07?w=1080'
    },
    {
      id: 'understanding-seniority-benefits',
      title: 'Understanding seniority benefits',
      category: 'Rewards',
      readTime: '4 min',
      tags: ['seniority', 'badges', 'tenure'],
      excerpt: 'Exclusive perks for long-term Mediloop members.',
      content: `# Understanding Seniority Benefits

Loyalty pays off with exclusive seniority rewards.

## Seniority Badges

**6 Months - Established Member:**
- 10% bonus on points earned
- Priority email support
- Early access to new features
- Birthday bonus (100 points)

**1 Year - Valued Member:**
- 15% bonus on points earned
- Priority phone support
- Exclusive promotions
- Anniversary bonus (500 points)
- Free delivery (1x per month)

**2 Years - Senior Member:**
- 20% bonus on points earned
- Dedicated support line
- VIP event invitations
- Anniversary bonus (1,000 points)
- Free delivery (unlimited)
- Family member discounts

**5 Years - Elite Member:**
- 25% bonus on points earned
- Personal account manager
- Concierge health services
- Anniversary bonus (5,000 points)
- Lifetime benefits lock-in
- Legacy family benefits

## How Seniority Works
- Based on account age
- Continuous membership required
- Badges displayed on profile
- Benefits activate automatically

## Keeping Your Status
- Maintain active account
- Annual check-in required
- Update profile yearly
- Engage with platform

## Combining Benefits
Seniority + Tier = Maximum rewards!
- Platinum + Elite = 4x points on everything
- Special exclusive offers
- Concierge healthcare

Long-term loyalty, lifetime benefits!`,
      lastUpdated: '2024-11-07',
      helpful: 167,
      views: 923,
      imageUrl: 'https://images.unsplash.com/photo-1616963760142-e6c7829fa7e4?w=1080'
    },
    {
      id: 'maximizing-mediloop-rewards',
      title: 'Maximizing your Mediloop rewards',
      category: 'Rewards',
      readTime: '5 min',
      tags: ['strategy', 'maximize', 'points'],
      excerpt: 'Pro tips for earning the most loyalty points and rewards.',
      content: `# Maximizing Your Mediloop Rewards

Expert strategies to boost your loyalty earnings.

## Daily Actions (5-10 points each)
- Log health metrics
- Read health articles
- Complete daily check-in
- Review medications
- Update symptoms

## Weekly Actions (25-50 points)
- Complete health survey
- Write medication review
- Update health goals
- Engage in community
- Share health tips

## Monthly Actions (100-200 points)
- Complete health assessment
- Attend virtual health workshop
- Refer a friend
- Write doctor review
- Achieve monthly goals

## High-Value Activities

**Consultation & Care:**
- Book consultation: 50 points
- Complete consultation: 100 points
- Follow-up visit: 75 points
- Specialist referral: 150 points

**Prescriptions:**
- Fill prescription: 30 points
- Set up auto-refill: 50 points (one-time)
- Complete medication course: 100 points

**Chronic Care:**
- Connect wearable: 200 points (one-time)
- 30-day perfect adherence: 500 points
- Achieve health milestone: 250 points

## Multiplier Strategies

**Tier Bonuses:**
- Silver: 1.2x multiplier
- Gold: 1.5x multiplier
- Platinum: 2x multiplier

**Seniority Bonuses:**
- 1 year: +15%
- 2 years: +20%
- 5 years: +25%

**Combo Example:**
Platinum (2x) + Elite (25%) = 2.5x total!

## Special Promotions
Watch for:
- Double point days
- Category bonuses
- Challenge events
- Seasonal promotions
- Anniversary specials

## Point Stacking
Combine offers:
- Promotion + Tier + Seniority
- Can earn 3-5x points!

## Pro Tips
✅ Time consultations during promos  
✅ Batch activities for streak bonuses  
✅ Refer friends during multiplier events  
✅ Complete all daily tasks  
✅ Maintain perfect medication adherence  
✅ Engage with platform regularly  

Become a rewards expert!`,
      lastUpdated: '2024-11-07',
      helpful: 289,
      views: 1789,
      imageUrl: 'https://images.unsplash.com/photo-1566592802393-3890b711bc07?w=1080'
    },
    // TECHNOLOGY - Additional articles
    {
      id: 'syncing-health-data-smartwatches',
      title: 'Syncing health data from smartwatches',
      category: 'Technology',
      readTime: '4 min',
      tags: ['smartwatch', 'sync', 'wearables'],
      excerpt: 'Connect your Apple Watch, Samsung Galaxy Watch, or Fitbit to Mediloop.',
      content: `# Syncing Health Data from Smartwatches

Automatically track your health with smartwatch integration.

## Supported Smartwatches
- Apple Watch (all models)
- Samsung Galaxy Watch
- Fitbit Sense & Versa
- Garmin smartwatches
- Huawei Watch
- Amazfit watches

## What Data Syncs
- Heart rate (24/7)
- Steps and activity
- Sleep tracking
- Calories burned
- Exercise sessions
- Blood oxygen (SpO2)
- ECG readings (if available)
- Stress levels

## Connecting Your Watch

### Apple Watch
1. Open Mediloop app
2. Settings > Connected Devices
3. Select "Apple Watch"
4. Tap "Connect to Apple Health"
5. Grant permissions
6. Select data to share
7. Enable background sync

### Samsung Galaxy Watch
1. Settings > Connected Devices
2. Select "Samsung Health"
3. Sign in to Samsung account
4. Authorize Mediloop
5. Choose data categories
6. Enable continuous sync

### Fitbit
1. Settings > Connected Devices
2. Select "Fitbit"
3. Sign in to Fitbit account
4. Approve data sharing
5. Select metrics
6. Confirm connection

## Data Synchronization
- Automatic throughout the day
- Real-time for critical metrics
- Background sync (battery efficient)
- Manual sync option available

## Sharing with Doctors
Your doctor can view:
- Heart rate trends
- Activity levels
- Sleep patterns
- Exercise logs
- Vital sign alerts

## Privacy Controls
You decide what to share:
- Enable/disable any metric
- Temporary sharing options
- Emergency override settings

Never worry about manual logging again!`,
      lastUpdated: '2024-11-07',
      helpful: 234,
      views: 1456,
      imageUrl: 'https://images.unsplash.com/photo-1758348844355-2ef28345979d?w=1080'
    },
    {
      id: 'understanding-data-privacy-security',
      title: 'Understanding data privacy and security',
      category: 'Technology',
      readTime: '5 min',
      tags: ['privacy', 'security', 'GDPR'],
      excerpt: 'How Mediloop protects your sensitive health information.',
      content: `# Understanding Data Privacy and Security

Your health data is protected by industry-leading security.

## Security Measures

**Encryption:**
- End-to-end encryption
- Data encrypted at rest
- Secure transmission (TLS 1.3)
- Encrypted backups

**Access Control:**
- Multi-factor authentication
- Role-based permissions
- Audit logs for all access
- Automatic timeout

**Infrastructure:**
- EU-based servers
- Regular security audits
- 99.9% uptime SLA
- Disaster recovery plan

## GDPR Compliance
Full compliance with EU data protection:
- Right to access your data
- Right to correction
- Right to erasure
- Right to data portability
- Right to object
- Transparent processing

## Your Privacy Rights

**Access Your Data:**
- Download complete data export
- View all stored information
- See access logs

**Control Sharing:**
- Choose what doctors see
- Revoke access anytime
- Temporary sharing options
- Emergency access settings

**Delete Your Data:**
- Request account deletion
- Data removed within 30 days
- Legal retention complied with

## Who Can See Your Data?

**With Your Permission:**
- Your connected GP
- Specialists you consult
- Pharmacists filling prescriptions
- Family members you authorize

**Never Shared Without Permission:**
- Employers
- Insurance companies (except claims)
- Third parties
- Marketing companies

## Medical Professional Access
Doctors only see what you share:
- Consultation-specific information
- Shared medical history
- Current medications
- Test results you upload

## Data Usage
We use aggregated, anonymized data for:
- Platform improvements
- Research (with consent)
- Public health insights
- Service optimization

Never your personal data!

## Reporting Concerns
Suspected security issue?
- Email: security@mediloop.com
- 24/7 security hotline
- Bug bounty program

Your privacy, our priority!`,
      lastUpdated: '2024-11-07',
      helpful: 267,
      views: 1589,
      imageUrl: 'https://images.unsplash.com/photo-1633613287441-3f72304088ad?w=1080'
    },
    {
      id: 'troubleshooting-connection-issues',
      title: 'Troubleshooting connection issues',
      category: 'Technology',
      readTime: '4 min',
      tags: ['troubleshooting', 'technical', 'connection'],
      excerpt: 'Common technical issues and how to fix them quickly.',
      content: `# Troubleshooting Connection Issues

Quick fixes for common technical problems.

## Video Consultation Issues

**Camera Not Working:**
- Check browser permissions
- Try different browser
- Restart device
- Update browser
- Check other apps using camera

**Microphone Not Working:**
- Check system permissions
- Test in other apps
- Check volume levels
- Try external microphone
- Restart browser

**Poor Video Quality:**
- Check internet speed (min 2 Mbps)
- Close other applications
- Move closer to WiFi
- Disconnect other devices
- Use ethernet cable

**Can't Hear Doctor:**
- Check volume settings
- Test speakers/headphones
- Check browser permissions
- Restart browser

## App Connection Issues

**Can't Log In:**
- Check email/password
- Reset password
- Clear browser cache
- Try different browser
- Check internet connection

**Page Won't Load:**
- Refresh page (F5)
- Clear cache and cookies
- Try incognito mode
- Check internet connection
- Try different device

**Data Not Syncing:**
- Check internet connection
- Force manual sync
- Log out and back in
- Check device permissions
- Contact support

## Wearable Sync Issues

**Device Not Connecting:**
- Check Bluetooth enabled
- Device charged
- Restart both devices
- Reinstall app
- Re-pair device

**Data Not Updating:**
- Manual sync
- Check app permissions
- Update device firmware
- Reinstall app

## Quick Fixes

**Step 1: Refresh**
- Reload the page
- Often solves 80% of issues

**Step 2: Clear Cache**
- Browser settings > Clear data
- Close and reopen

**Step 3: Different Browser**
- Try Chrome, Firefox, or Safari
- Ensure up-to-date

**Step 4: Restart Device**
- Turn off completely
- Wait 30 seconds
- Turn back on

**Step 5: Check Internet**
- Run speed test
- Restart router
- Try mobile data

## Still Having Issues?
- Live chat support
- Email: support@mediloop.com
- Phone: Available in app
- Include error screenshots

We're here to help!`,
      lastUpdated: '2024-11-07',
      helpful: 189,
      views: 1034,
      imageUrl: 'https://images.unsplash.com/photo-1633613287441-3f72304088ad?w=1080'
    },
    {
      id: 'mobile-app-features-launch',
      title: 'Mobile app features and launch',
      category: 'Technology',
      readTime: '4 min',
      tags: ['mobile app', 'features', 'launch'],
      excerpt: 'What to expect from the upcoming Mediloop mobile app launching Q1 2026.',
      content: `# Mobile App Features and Launch

The Mediloop mobile app is coming Q1 2026!

## Why Mobile App?

**Enhanced Features:**
- Push notifications
- Offline access
- Better performance
- Native device integration
- Smoother experience

**Mobile-First Features:**
- Biometric login
- NFC prescription scanning
- Camera prescription upload
- Health data auto-sync
- Location-based pharmacy finder

## Planned Features

**Core Functionality:**
- All web features available
- Video consultations
- Prescription management
- Appointment booking
- Health tracking

**Mobile-Exclusive:**
- Offline prescription access
- Emergency QR health card
- Quick-action widgets
- Siri/Google Assistant integration
- Apple Health/Google Fit deep integration

## Current Web App

Until mobile launch:
- Full-featured web app
- Works on mobile browsers
- Responsive design
- Add to home screen (PWA)
- Nearly native experience

**How to Use on Mobile:**
1. Visit mediloop.com on phone
2. Tap share button
3. "Add to Home Screen"
4. App-like icon appears
5. Full-screen experience

## Beta Testing

Want early access?
- Join beta program
- Test new features first
- Provide feedback
- Shape the final product
- Get beta tester badge + points

Sign up: Settings > Beta Program

## Launch Timeline
- Q4 2025: Beta testing begins
- Q1 2026: Public launch
- iOS and Android simultaneously
- Free for all users

## Stay Updated
- Email notifications
- In-app announcements
- Blog updates
- Social media

The future of mobile healthcare is coming!`,
      lastUpdated: '2024-11-07',
      helpful: 198,
      views: 1267,
      imageUrl: 'https://images.unsplash.com/photo-1633613287441-3f72304088ad?w=1080'
    }
  ];

  return helpArticles.map(article => ({
    ...article,
    helpful: article.helpful || 0,
    views: article.views || 0
  }));
}

// Get all help articles
export async function getAllHelpArticles(): Promise<HelpArticle[]> {
  try {
    console.log('getAllHelpArticles: Fetching help_article_ids from KV store...');
    const ids = await kv.get('help_article_ids');
    console.log('getAllHelpArticles: IDs retrieved:', ids);
    
    if (!ids || !Array.isArray(ids)) {
      console.log('getAllHelpArticles: No IDs found, returning empty array');
      return [];
    }
    
    console.log('getAllHelpArticles: Fetching articles for IDs:', ids);
    const articles = await Promise.all(
      ids.map(async (id) => {
        const article = await kv.get(`help_article_${id}`);
        console.log(`getAllHelpArticles: Fetched article ${id}:`, article ? 'found' : 'not found');
        return article;
      })
    );
    
    const filtered = articles.filter(a => a !== null) as HelpArticle[];
    console.log('getAllHelpArticles: Returning', filtered.length, 'articles');
    return filtered;
  } catch (error) {
    console.error('getAllHelpArticles: Error:', error);
    throw error;
  }
}

// Get help article by ID
export async function getHelpArticleById(id: string): Promise<HelpArticle | null> {
  try {
    console.log('getHelpArticleById: Fetching article:', id);
    const article = await kv.get(`help_article_${id}`);
    console.log('getHelpArticleById: Result:', article ? 'found' : 'not found');
    return article;
  } catch (error) {
    console.error('getHelpArticleById: Error:', error);
    throw error;
  }
}

// Get help articles by category
export async function getHelpArticlesByCategory(category: string): Promise<HelpArticle[]> {
  try {
    console.log('getHelpArticlesByCategory: Fetching for category:', category);
    const allArticles = await getAllHelpArticles();
    const filtered = allArticles.filter(a => a.category === category);
    console.log('getHelpArticlesByCategory: Found', filtered.length, 'articles');
    return filtered;
  } catch (error) {
    console.error('getHelpArticlesByCategory: Error:', error);
    throw error;
  }
}

// Get popular help articles (sorted by helpful count)
export async function getPopularHelpArticles(): Promise<HelpArticle[]> {
  try {
    console.log('getPopularHelpArticles: Fetching all articles...');
    const allArticles = await getAllHelpArticles();
    console.log('getPopularHelpArticles: Got', allArticles.length, 'articles');
    const sorted = allArticles
      .sort((a, b) => (b.helpful || 0) - (a.helpful || 0))
      .slice(0, 6);
    console.log('getPopularHelpArticles: Returning', sorted.length, 'popular articles');
    return sorted;
  } catch (error) {
    console.error('getPopularHelpArticles: Error:', error);
    throw error;
  }
}

// Increment helpful count
export async function markHelpful(id: string): Promise<void> {
  const article = await getHelpArticleById(id);
  if (article) {
    article.helpful = (article.helpful || 0) + 1;
    await kv.set(`help_article_${id}`, article);
  }
}

// Increment views
export async function incrementViews(id: string): Promise<void> {
  const article = await getHelpArticleById(id);
  if (article) {
    article.views = (article.views || 0) + 1;
    await kv.set(`help_article_${id}`, article);
  }
}