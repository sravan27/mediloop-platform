# Mediloop Mobile App - Complete Component Export

This document contains all the code for the mobile app components, organized for easy conversion to React Native Expo.

## Table of Contents

1. [Main Components](#main-components)
2. [Doctor Screens](#doctor-screens)
3. [Pharmacist & Patient Screens](#pharmacist--patient-screens)
4. [Shared Components](#shared-components)
5. [Navigation & Layout](#navigation--layout)
6. [Feature Screens](#feature-screens)
7. [UI Components Used](#ui-components-used)

---

## Main Components

### 1. MobileAppScreens.tsx (Entry Point)
**Location:** `/components/mobile/MobileAppScreens.tsx`

**Purpose:** Main component that handles screen navigation, role switching, and the phone frame UI

**Key Features:**
- Phone frame with realistic shadows and notch
- Role switcher (Patient, Doctor, Pharmacist)
- Dark mode toggle
- Screen navigation system
- Notification overlay
- Side menu overlay

**Dependencies:**
- All other mobile screen components
- UI components (Card, Button, Badge, Avatar, etc.)
- Lucide React icons
- Sonner for toasts
- LanguageContext for translations

**Size:** ~800+ lines

**Note:** This is the entry point. All other screens are rendered within the phone frame in this component.

---

## Doctor Screens

### 2. DoctorScreens.tsx
**Location:** `/components/mobile/DoctorScreens.tsx`

**Purpose:** Core doctor-specific screens including appointments, patients list, and prescriptions

**Screens Included:**
- `DoctorAppointmentsScreen` - View and manage appointments
- `DoctorPatientsScreen` - Patient list with search
- `DoctorPrescriptionsListScreen` - Prescription history

**Features:**
- Search functionality
- Patient cards with risk badges
- Appointment cards with video call buttons
- Time slot management

---

### 3. AllRoleScreens.tsx
**Location:** `/components/mobile/AllRoleScreens.tsx`

**Purpose:** Complete set of screens for all roles with detailed functionality

**Doctor Screens:**
- `DoctorProfileSettingsScreen` - Settings with reusable components
- `DoctorPatientDetailScreen` - Patient details with medical history
- `DoctorWritePrescriptionScreen` - Prescription creation with drug search/autocomplete
- `DoctorConsultationNotesScreen` - Clinical notes editor
- `DoctorVideoCallScreen` - Video consultation UI
- `DoctorAnalyticsScreen` - Performance metrics
- `DoctorSignatureScreen` - Digital signature management

**Pharmacist Screens:**
- `PharmacistOrdersScreen` - Order management
- `PharmacistPrescriptionsScreen` - Prescription validation
- `PharmacistInventoryScreen` - Stock management
- `PharmacistProfileSettingsScreen` - Settings
- `PharmacistOrderDetailScreen` - Order details
- `PharmacistPrepareOrderScreen` - Order preparation
- `PharmacistScanQRScreen` - QR code scanner
- `PharmacistDeliveryScreen` - Delivery tracking
- `PharmacistHistoryScreen` - Order history

**Patient Screens:**
- `PatientSelectGPScreen` - Doctor selection
- `PatientSelectPharmacyScreen` - Pharmacy selection

**Common Components:**
- `ScreenHeader` - Reusable back button header

**Size:** ~1000+ lines

---

### 4. AdditionalRoleScreens.tsx
**Location:** `/components/mobile/AdditionalRoleScreens.tsx`

**Purpose:** Additional screens for role-specific settings (Edit Profile, Change Password, Close Account)

**Screens Included:**

**Doctor:**
- `DoctorEditProfileScreen` - Profile editor with photo upload
- `DoctorChangePasswordScreen` - Password change with validation
- `DoctorCloseAccountScreen` - Account deletion with confirmation

**Pharmacist:**
- `PharmacistEditProfileScreen` - Profile editor with photo upload
- `PharmacistChangePasswordScreen` - Password change
- `PharmacistCloseAccountScreen` - Account deletion

**Features:**
- Camera/photo upload for profile picture
- Dropdown menus for photo options
- Form validation
- Confirmation dialogs

---

### 5. DoctorReferralLetterScreen.tsx
**Location:** `/components/mobile/DoctorReferralLetterScreen.tsx`

**Purpose:** Create and send referral letters

**Features:**
- 3-step wizard (Select Patient → Fill Details → Preview)
- Patient search
- Letter type selection (Specialist, Cardiology, Radiology, Blood Test)
- Clinical notes editor
- Preview with letterhead
- Download and email options

---

### 6. DigitalSignatureStampScreen.tsx
**Location:** `/components/mobile/DigitalSignatureStampScreen.tsx`

**Purpose:** Manage digital signatures and professional stamps for prescriptions

**Features:**
- Dual tab interface (Signature | Stamp)
- **Signature Tab:**
  - Canvas-based signature drawing
  - Touch support
  - Clear and save functions
  - Download signature
- **Stamp Tab:**
  - Shape selector (Circular/Rectangular)
  - Doctor info form (Name, ID, Address)
  - Live preview
  - Professional stamp design

**Size:** ~460 lines

---

## Pharmacist & Patient Screens

### 7. CalendarScreens.tsx
**Location:** `/components/mobile/CalendarScreens.tsx`

**Purpose:** Advanced calendar and availability management

**Screens Included:**

**For Doctors:**
- `DoctorAvailabilityEnhancedScreen`
  - Dual view mode (Time Slots | Calendar)
  - Multiple time slots per day
  - Visual calendar with appointment indicators
  - Appointments list with patient names

**For Patients:**
- `PatientBookingCalendarScreen`
  - View doctor availability
  - Visual calendar (NO patient names for privacy)
  - Booked vs available slots
  - Legend and info

**Features:**
- Month navigation
- Dynamic calendar generation
- Time slot management (add/remove)
- Appointment tracking
- HIPAA-compliant (patients don't see other patients' names)

**Size:** ~575 lines

---

## Shared Components

### 8. ProfileComponents.tsx
**Location:** `/components/mobile/ProfileComponents.tsx`

**Purpose:** Reusable profile UI components for all roles

**Components:**

1. **ProfileHeader**
   - Avatar with ring
   - Name and subtitle
   - User ID display
   - Edit profile button

2. **CNSCard**
   - Gradient card design
   - CNS number display
   - Validity information
   - Healthcare ID card style

3. **ProfileMenuGroup**
   - Grouped menu items
   - Icon + label layout
   - Separator between items
   - Hover effects

4. **RewardCard**
   - Quick access to loyalty/referral programs
   - Gradient design
   - Arrow indicator

**Benefits:** Consistent UX across all user roles, faster development

---

### 9. LoyaltyReferralComponents.tsx
**Location:** `/components/mobile/LoyaltyReferralComponents.tsx`

**Purpose:** Loyalty and referral program cards for profile screens

**Components:**

1. **LoyaltyProgramCard**
   - Points display (available, earned, redeemed)
   - Conversion rate (points → €)
   - Redemption information
   - Link to full program

2. **ReferralProgramCard**
   - Referral code generation based on role
   - Copy code button
   - Share link functionality
   - Referral stats (total, subscribed, pending)
   - Reward information

3. **LoyaltyReferralSection**
   - Combined component with both cards

**Features:**
- Toast notifications (using Sonner)
- Clipboard API integration
- Native share API support
- Role-specific referral codes

---

### 10. NavigationFixes.tsx
**Location:** `/components/mobile/NavigationFixes.tsx`

**Purpose:** Navigation menu and notification system

**Components:**

1. **NotificationBadge**
   - Red dot with count
   - Positioned absolutely
   - Shows "9+" for counts > 9

2. **RoleBasedNavigationMenu**
   - Side drawer menu
   - Role-specific menu items
   - User profile display
   - Grouped sections (Main, Secondary, Settings)
   - Logout button

**Features:**
- Different menus for each role
- Avatar with user info
- Gradient header
- Smooth animations

---

## Feature Screens

### 11. MessagingScreen.tsx
**Location:** `/components/mobile/MessagingScreen.tsx`

**Purpose:** Comprehensive messaging system with time-limited conversations

**Key Features:**
- **3 Views:**
  1. Conversation List (Active chats)
  2. Archived/Expired conversations
  3. Active conversation detail

- **Time-Limited:**
  - Doctor-Patient: 24h after consultation
  - Pharmacist-Patient: Until delivery
  - Auto-expiry logic
  - Time remaining indicator

- **Conversation Features:**
  - Role badges (Doctor/Pharmacist icons)
  - Unread count badges
  - Search functionality
  - File attachments
  - Read receipts
  - Message bubbles
  - Time-based expiry warnings

- **Privacy:**
  - Only relevant participants see messages
  - Expired conversations are read-only
  - Archive feature

**Size:** ~700+ lines

---

### 12. LoyaltyProgramScreen.tsx
**Location:** `/components/mobile/LoyaltyProgramScreen.tsx`

**Purpose:** Full loyalty program with point redemption

**Features:**
- Points summary card (available, earned, redeemed)
- Progress to next tier
- Rewards catalog with redemption
- Points history timeline
- "Earn more points" guide

**Rewards:**
- Subscription discounts
- Free delivery
- Priority support
- Premium features

---

### 13. ReferralProgramScreen.tsx
**Location:** `/components/mobile/ReferralProgramScreen.tsx`

**Purpose:** Detailed referral program with tracking

**Features:**
- Referral stats (referred, subscribed, pending)
- Total earnings display
- Referral code with copy button
- Share options (Email, Message, Social)
- Referral activity history
- Status tracking (pending vs subscribed)
- "How it works" guide

---

### 14. RewardsScreen.tsx
**Location:** `/components/mobile/RewardsScreen.tsx`

**Purpose:** Unified rewards screen combining loyalty + referral

**Features:**
- Loyalty section with tier display
- Quick redeem buttons
- Referral section with stats
- Share buttons (WhatsApp, Email, SMS)
- Role-specific data

---

### 15. MedicalImageryScreen.tsx & MedicalImageryViewer.tsx
**Location:** `/components/mobile/MedicalImageryScreen.tsx` & `/components/mobile/MedicalImageryViewer.tsx`

**Purpose:** View and analyze medical images (X-rays, CT, MRI)

**Features:**
- **Image Gallery:**
  - Thumbnail grid
  - Image type badges
  - Date information

- **Viewer Controls:**
  - Pan/Move tool
  - Measure tool (distance calculation)
  - Rotate (90° increments)
  - Fullscreen mode
  - Zoom slider (50% - 200%)
  - Brightness slider
  - Contrast slider
  - Reset all controls

- **Advanced:**
  - Canvas overlays for measurements
  - Measurement points display
  - Distance calculation in pixels
  - Touch/mouse support
  - Tooltips on tools

- **File Support:**
  - DICOM (.dcm) ready
  - PNG, JPG, JPEG
  - Upload functionality
  - Download processed images

**Size:** ~540 lines (viewer)

---

## UI Components Used

The mobile app uses these UI components from `/components/ui/`:

1. **card.tsx** - Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter
2. **button.tsx** - Button with variants
3. **badge.tsx** - Badge for status indicators
4. **avatar.tsx** - Avatar, AvatarFallback, AvatarImage
5. **progress.tsx** - Progress bars
6. **separator.tsx** - Horizontal separators
7. **input.tsx** - Text input fields
8. **label.tsx** - Form labels
9. **switch.tsx** - Toggle switches
10. **textarea.tsx** - Multi-line text input
11. **slider.tsx** - Range sliders
12. **dialog.tsx** - Modal dialogs

### External Libraries

- **Lucide React** - All icons
- **Sonner** (`sonner@2.0.3`) - Toast notifications
- **Figma Asset Import** - Logo image

### Context Dependencies

- **LanguageContext** - `useLanguage()` hook for i18next translations

---

## File Structure Summary

```
/components/mobile/
├── MobileAppScreens.tsx          (Entry point, 800+ lines)
├── DoctorScreens.tsx              (Basic doctor screens)
├── AllRoleScreens.tsx             (All role screens, 1000+ lines)
├── AdditionalRoleScreens.tsx      (Settings screens)
├── CalendarScreens.tsx            (Calendar & availability, 575 lines)
├── DoctorReferralLetterScreen.tsx (Referral letters)
├── DigitalSignatureStampScreen.tsx (Signatures & stamps, 460 lines)
├── ProfileComponents.tsx          (Reusable profile UI)
├── LoyaltyReferralComponents.tsx  (Loyalty/referral cards)
├── NavigationFixes.tsx            (Menu & notifications)
├── MessagingScreen.tsx            (Messaging system, 700+ lines)
├── LoyaltyProgramScreen.tsx       (Loyalty program)
├── ReferralProgramScreen.tsx      (Referral program)
├── RewardsScreen.tsx              (Combined rewards)
├── MedicalImageryScreen.tsx       (Wrapper)
└── MedicalImageryViewer.tsx       (Image viewer, 540 lines)
```

**Total Lines:** ~7,000+ lines of React code

---

## Key Patterns for React Native Conversion

### 1. **Inline Styles**
All components use inline styles for dark mode compatibility:
```typescript
style={{
  background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
  color: darkMode ? 'white' : 'inherit'
}}
```

**For React Native:** Replace with `StyleSheet.create()` and use `backgroundColor` instead of `background`

### 2. **Gradients**
Linear gradients are used extensively:
```typescript
background: 'linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212))'
```

**For React Native:** Use `react-native-linear-gradient` or Expo's `expo-linear-gradient`

### 3. **Icons**
All icons from Lucide React:
```typescript
import { Calendar, User, Settings } from 'lucide-react';
```

**For React Native:** Use `lucide-react-native` or replace with React Native Vector Icons

### 4. **Shadows**
CSS box-shadow is used:
```typescript
boxShadow: '0 8px 16px rgba(0, 0, 0, 0.3)'
```

**For React Native:** Use `shadowColor`, `shadowOffset`, `shadowOpacity`, `shadowRadius` (iOS) and `elevation` (Android)

### 5. **Navigation**
Currently uses state-based navigation:
```typescript
const [activeScreen, setActiveScreen] = useState<ScreenType>('home');
```

**For React Native:** Replace with React Navigation (Stack Navigator, Bottom Tabs, Drawer)

### 6. **Canvas (Signature)**
Uses HTML Canvas API:
```typescript
const canvas = signatureCanvasRef.current;
const ctx = canvas.getContext('2d');
```

**For React Native:** Use `react-native-signature-canvas` or `react-native-sketch-canvas`

### 7. **File Upload**
Uses HTML file input:
```typescript
<input type="file" accept="image/*" />
```

**For React Native:** Use `expo-image-picker` or `react-native-image-picker`

### 8. **Toast Notifications**
Uses Sonner:
```typescript
import { toast } from 'sonner@2.0.3';
toast.success('Message!');
```

**For React Native:** Use `react-native-toast-message` or Expo's Toast

### 9. **ScrollView**
Currently uses browser scrolling:
```typescript
<div className="overflow-y-auto">
```

**For React Native:** Use `<ScrollView>` or `<FlatList>`

### 10. **Clipboard**
Uses Web Clipboard API:
```typescript
navigator.clipboard.writeText(text);
```

**For React Native:** Use `@react-native-clipboard/clipboard` or Expo's Clipboard

---

## Translation Keys

The app uses i18next with these key prefixes:
- `mobileApp.messaging.*` - Messaging screen
- `mobileApp.*` - General mobile app strings

Most strings are hardcoded English but support translation via `t()` function from `useLanguage()` hook.

---

## Assets

**Logo:** `figma:asset/d42e637aed9b95bedc02c3e1d6cca97f04e824fc.png`

This special import will need to be replaced with a local asset in React Native.

---

## Data & API Integration

Currently all data is **mock/hardcoded**. You'll need to:

1. Connect to Supabase backend (`/supabase/functions/server/`)
2. Implement API calls for:
   - User authentication
   - Patient/Doctor/Pharmacist data
   - Appointments, prescriptions, orders
   - Messaging (real-time with Supabase Realtime)
   - Loyalty points
   - Referral tracking
   - Medical images (Supabase Storage)

API endpoints are in:
- `/supabase/functions/server/healthcare.ts`
- `/supabase/functions/server/messaging.ts`
- `/supabase/functions/server/providers.ts`

---

## Testing Checklist

When converting to React Native, test:
- [ ] All navigation flows
- [ ] Dark mode toggle
- [ ] Role switcher
- [ ] Forms and validation
- [ ] Image upload
- [ ] Signature drawing
- [ ] QR code scanner
- [ ] Calendar interactions
- [ ] Messaging features
- [ ] Toast notifications
- [ ] Pull to refresh
- [ ] Loading states
- [ ] Error handling
- [ ] Deep linking (if needed)
- [ ] Push notifications (if needed)

---

## Next Steps

1. **Setup Expo Project:**
   ```bash
   npx create-expo-app mediloop-mobile
   cd mediloop-mobile
   ```

2. **Install Dependencies:**
   ```bash
   expo install react-navigation react-native-screens react-native-safe-area-context
   expo install expo-linear-gradient expo-image-picker expo-clipboard
   npm install lucide-react-native
   npm install @react-native-async-storage/async-storage
   npm install react-native-toast-message
   ```

3. **Port Components One by One:**
   - Start with simple components (ProfileComponents, NavigationFixes)
   - Then move to screens (DoctorScreens, etc.)
   - Finally, integrate the main MobileAppScreens wrapper

4. **Setup Navigation:**
   - Create Stack Navigator for main flow
   - Create Bottom Tabs for role dashboards
   - Create Drawer for side menu

5. **Connect Backend:**
   - Install Supabase client
   - Implement auth flow
   - Connect API calls

---

## Contact & Support

For questions about the mobile app conversion, refer to:
- **Architecture:** `/ARCHITECTURE.md`
- **Backend:** `/supabase/functions/server/`
- **Translations:** `/translations/en.ts`
- **Database:** `/DATABASE_ARCHITECTURE.md`

Good luck with your React Native Expo conversion! 🚀
