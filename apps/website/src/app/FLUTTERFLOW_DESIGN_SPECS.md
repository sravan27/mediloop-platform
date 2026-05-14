# 📱 Mediloop Mobile App - FlutterFlow Design Specifications

> **Complete design reference for rebuilding the Mediloop mobile app in FlutterFlow**
> 
> Use this document alongside screenshots to recreate the exact design, colors, spacing, and interactions.

---

## 🎨 **DESIGN SYSTEM**

### **Color Palette**

#### **Primary Colors (Teal-Cyan Gradient)**
```
Primary Gradient: linear-gradient(135deg, #14B8A6, #06B6D4)
- Start: #14B8A6 (rgb(20, 184, 166)) - Teal-500
- End: #06B6D4 (rgb(6, 182, 212)) - Cyan-500

Gradient Variations:
- Hero Gradient: linear-gradient(135deg, #14B8A6, #06B6D4)
- Card Gradient: linear-gradient(to right, #14B8A6, #06B6D4)
- Button Gradient: linear-gradient(to right, #14B8A6, #06B6D4)
```

#### **Semantic Colors**
```
Success: #22C55E (rgb(34, 197, 94)) - Green-500
Warning: #FBB160 (rgb(251, 177, 96)) - Orange-400
Error/Urgent: #EF4444 (rgb(239, 68, 68)) - Red-500
Info: #3B82F6 (rgb(59, 130, 246)) - Blue-500
Purple: #A855F7 (rgb(168, 85, 247)) - Purple-500
```

#### **Neutral Colors (Light Mode)**
```
Background: #F9FAFB (rgb(249, 250, 251)) - Gray-50
Card Background: #FFFFFF (white)
Text Primary: #111827 (rgb(17, 24, 39)) - Gray-900
Text Secondary: #6B7280 (rgb(107, 114, 128)) - Gray-500
Border: #E5E7EB (rgb(229, 231, 235)) - Gray-200
```

#### **Dark Mode Colors**
```
Background: linear-gradient(to bottom, #1A1D2E, #252836)
Card Background: rgba(255, 255, 255, 0.05)
Text Primary: #FFFFFF (white)
Text Secondary: #94A3B8 (rgb(148, 163, 184)) - Slate-400
```

---

## 📐 **SPACING & SIZING**

### **Standard Spacing Scale**
```
xs: 4px
sm: 8px
md: 12px
lg: 16px
xl: 20px
2xl: 24px
3xl: 32px
4xl: 40px
5xl: 48px
```

### **Border Radius**
```
Small (badges, pills): 12px
Medium (buttons, inputs): 16px
Large (cards): 24px
Extra Large (main cards): 28px-32px
```

### **Container Padding**
```
Screen Horizontal Padding: 20px (px-5)
Screen Top Padding: 32px (pt-8)
Screen Bottom Padding: 112px (pb-28) - accounts for bottom nav
Card Padding: 20-24px (p-5 to p-6)
```

---

## 🎭 **SHADOWS & EFFECTS**

### **Card Shadows (Light Mode)**
```css
Small Card: 0 8px 16px rgba(0, 0, 0, 0.08)
Medium Card: 0 12px 24px rgba(0, 0, 0, 0.08)
Large Card: 0 20px 40px rgba(20, 184, 166, 0.3)
```

### **Card Shadows (Dark Mode)**
```css
Standard Card: 0 8px 16px rgba(0, 0, 0, 0.3)
Elevated Card: 0 12px 24px rgba(0, 0, 0, 0.5)
```

### **Gradient Card Glowing Shadow**
```css
Gradient Cards: 0 20px 40px rgba(20, 184, 166, 0.3)
Animated Glow: 0 0 30px rgba(6, 182, 212, 0.4)
```

### **Button Shadows**
```css
Primary Button: 0 6px 16px rgba(255, 255, 255, 0.3)
Outline Button: 0 2px 8px rgba(0, 0, 0, 0.05)
Floating Button: 0 10px 30px rgba(20, 184, 166, 0.4)
```

---

## ✨ **ANIMATIONS & INTERACTIONS**

### **Hover Effects**
```
Cards: scale(1.02) on hover
Buttons: scale(1.05) on press
Transition: 200-300ms ease
```

### **Pulse Animations**
```css
@keyframes pulse {
  0%, 100% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.1); opacity: 0.8; }
}
Duration: 2s infinite
Applied to: Notification badges, urgent indicators
```

### **Page Transitions**
```
Fade In: 300ms ease-out
Slide In (menu): 400ms cubic-bezier(0.4, 0, 0.2, 1)
Slide Down (notifications): 400ms cubic-bezier(0.4, 0, 0.2, 1)
```

---

## 📱 **SCREEN SPECIFICATIONS**

## **1. PATIENT SCREENS**

### **Home Screen (Patient Dashboard)**

**Layout:**
```
├─ Header (gradient background)
│  ├─ Logo (left)
│  ├─ Menu icon (left)
│  └─ Bell icon with badge (right)
│
├─ Welcome Card (gradient)
│  ├─ Greeting text
│  ├─ User name
│  └─ Quick action buttons (2 columns)
│     ├─ Book Appointment
│     ├─ Refill Rx
│     ├─ Find Pharmacy
│     └─ Health Records
│
├─ Upcoming Appointments Card
│  ├─ Section header with "View All" link
│  ├─ Appointment card
│  │  ├─ Doctor avatar
│  │  ├─ Doctor name + specialty
│  │  ├─ Date/time
│  │  ├─ Type badge (Video/In-person)
│  │  └─ Action buttons
│  │
│  └─ Empty state (if no appointments)
│
├─ Active Prescriptions Card
│  ├─ Section header with "View All" link
│  ├─ Prescription card
│  │  ├─ Medication name
│  │  ├─ Dosage
│  │  ├─ Refills remaining
│  │  └─ "Reorder" button
│  │
│  └─ Empty state (if no prescriptions)
│
└─ Delivery Tracking Card
   ├─ Section header with "View All" link
   ├─ Order card (gradient background)
   │  ├─ Order ID
   │  ├─ Status timeline
   │  └─ "Track Live" button
   │
   └─ Empty state (if no orders)
```

**Measurements:**
- Header height: ~120px
- Welcome card height: ~260px
- Quick action buttons: 4 buttons in 2x2 grid
- Button size: flexible width, ~48px height
- Card spacing: 24px between sections
- Avatar size: 48x48px

**Colors:**
- Header background: Teal-Cyan gradient
- Welcome card: Teal-Cyan gradient with white text
- Section cards: White with gray-50 background
- Badges: Color-coded by status

---

### **Booking Screen**

**Layout:**
```
├─ Header with back button
│
├─ Search Bar
│  ├─ Search icon
│  └─ Input field
│
├─ Specialty Filter Chips (horizontal scroll)
│  ├─ All
│  ├─ General
│  ├─ Cardiology
│  ├─ Dermatology
│  └─ Pediatrics
│
└─ Doctor List (vertical scroll)
   ├─ Doctor Card
   │  ├─ Avatar (left)
   │  ├─ Name + specialty
   │  ├─ Rating stars
   │  ├─ Next available time
   │  ├─ Distance
   │  └─ "Book Now" button
   │
   └─ Repeat for each doctor
```

**Measurements:**
- Search bar height: 56px
- Filter chip height: 40px
- Doctor card height: ~120px
- Avatar size: 64x64px
- Spacing between cards: 16px

---

### **Prescriptions Screen**

**Layout:**
```
├─ Header with back button
│
├─ Filter Tabs (Active / Past / All)
│
└─ Prescription List
   ├─ Prescription Card
   │  ├─ Medication name (bold)
   │  ├─ Dosage + frequency
   │  ├─ Doctor name
   │  ├─ Date issued
   │  ├─ Refills badge
   │  ├─ Status badge (Active/Expired)
   │  └─ Action buttons
   │     ├─ View Details
   │     └─ Reorder
   │
   └─ Repeat for each prescription
```

**Measurements:**
- Filter tab height: 48px
- Prescription card height: ~140px
- Badge size: auto width, 24px height
- Button height: 40px

---

### **Delivery Screen**

**Layout:**
```
├─ Header with back button
│
├─ Active Delivery Card (gradient)
│  ├─ Order ID
│  ├─ Status timeline
│  │  ├─ Confirmed ✓
│  │  ├─ Preparing ✓
│  │  ├─ Out for Delivery ✓
│  │  └─ Delivered (pending)
│  │
│  └─ "Track Live" button
│
└─ "View All Orders" link
```

**Measurements:**
- Active delivery card height: ~320px
- Timeline step height: 56px
- Status icon size: 32x32px

---

### **Profile Screen**

**Layout:**
```
├─ Header with back button
│
├─ Profile Card
│  ├─ Avatar (80x80px)
│  ├─ Name
│  ├─ Email
│  ├─ User ID
│  └─ "Edit Profile" button
│
├─ CNS Card (gradient)
│  ├─ "CNS Number" label
│  ├─ Number (large)
│  ├─ Card icon
│  └─ Validity date
│
├─ Health Information Section
│  ├─ Section header
│  └─ Menu items (in white card)
│     ├─ Medical History (with icon)
│     ├─ Allergies (with icon)
│     ├─ Connected Devices (with icon)
│     ├─ Select Your GP (with icon)
│     └─ Default Pharmacy (with icon)
│
├─ Settings Section
│  ├─ Section header
│  └─ Menu items (in white card)
│     ├─ Notifications
│     ├─ Locations
│     └─ Privacy & Security
│
└─ Support Section
   ├─ Section header
   └─ Menu items (in white card)
      ├─ Help Center
      └─ Contact Support
```

**Measurements:**
- Profile card height: ~180px
- CNS card height: ~120px
- Menu item height: 64px
- Icon size: 24x24px (in colored backgrounds)
- Icon background: 48x48px rounded square
- Section spacing: 24px

**Icon Colors:**
- Medical History: Red (#EF4444)
- Allergies: Orange (#FB923C)
- Connected Devices: Teal (#14B8A6)
- Select GP: Blue (#3B82F6)
- Default Pharmacy: Purple (#A855F7)

---

## **2. DOCTOR SCREENS**

### **Doctor Dashboard**

**Layout:**
```
├─ Header (gradient)
│  ├─ "Dr. [Name]" greeting
│  ├─ Menu icon (left)
│  └─ Bell icon with badge (right)
│
├─ Quick Stats (3 cards in row)
│  ├─ Today's Appointments (with count)
│  ├─ Pending Reviews (with count)
│  └─ Active Patients (with count)
│
├─ Next Appointment Card
│  ├─ "Next Appointment" header
│  ├─ Patient avatar
│  ├─ Patient name
│  ├─ Time + countdown
│  ├─ Appointment type
│  └─ "Start Video Call" button (if video)
│
├─ Today's Schedule
│  ├─ Section header with "View All"
│  └─ Appointment list
│     ├─ Appointment card
│     │  ├─ Time
│     │  ├─ Patient name
│     │  ├─ Type
│     │  └─ "View Details" button
│     │
│     └─ Repeat for each
│
└─ Quick Actions (4 buttons in 2x2 grid)
   ├─ Write Prescription
   ├─ View Patients
   ├─ Manage Schedule
   └─ Analytics
```

**Measurements:**
- Quick stat card: ~100px height
- Next appointment card: ~200px
- Appointment list item: ~100px
- Action button: 48px height

---

### **Doctor Profile & Settings**

**Layout:**
```
├─ Header with back button
│
├─ Profile Card
│  ├─ Avatar initials (gradient circle, 64x64px)
│  ├─ Name: "Dr. Emily Watson"
│  ├─ Specialty: "General Practitioner"
│  └─ "Edit Profile" button
│
├─ Settings Options Section
│  └─ Menu items (individual cards)
│     ├─ Manage Availability (Calendar icon, teal)
│     ├─ Digital Signature (PenTool icon, teal)
│     ├─ Analytics & Statistics (BarChart icon, teal)
│     └─ Change Password (Lock icon, orange)
│
├─ Support Section
│  ├─ Section header: "Support"
│  └─ Menu items (individual cards)
│     ├─ Help Center (HelpCircle icon, teal)
│     └─ Contact Support (MessageSquare icon, teal)
│
└─ Danger Zone Section
   ├─ Section header: "Danger Zone"
   └─ Close Account (Trash icon, red, red background)
```

**Measurements:**
- Profile card: ~160px height
- Menu item card: 64px height
- Icon size: 20x20px
- Chevron size: 20x20px
- Section title margin: 12px bottom
- Card spacing: 12px between items

---

## **3. PHARMACIST SCREENS**

### **Pharmacist Dashboard**

**Layout:**
```
├─ Header (gradient)
│  ├─ Greeting + name
│  ├─ Menu icon (left)
│  └─ Bell icon with badge (right)
│
├─ Quick Stats (3 cards)
│  ├─ Pending Orders (with count)
│  ├─ Ready for Pickup (with count)
│  └─ Out for Delivery (with count)
│
├─ Urgent Orders Section
│  ├─ Section header
│  └─ Order cards
│     ├─ Order ID
│     ├─ Patient name
│     ├─ CNS number
│     ├─ Urgent badge (red)
│     ├─ Items list
│     └─ "Prepare Order" button
│
└─ Quick Actions
   ├─ Scan Prescription QR
   ├─ View Inventory
   ├─ Delivery Management
   └─ Order History
```

---

### **Pharmacist Profile & Settings**

**Layout:**
```
├─ Header with back button
│
├─ Profile Card
│  ├─ Avatar initials (gradient circle, 64x64px)
│  ├─ Name: "Alex Martinez"
│  ├─ Role: "Pharmacist"
│  └─ "Edit Profile" button
│
├─ Settings Options Section
│  └─ Menu item (individual card)
│     └─ Change Password (Lock icon, orange)
│
├─ Support Section
│  ├─ Section header: "Support"
│  └─ Menu items (individual cards)
│     ├─ Help Center (HelpCircle icon, teal)
│     └─ Contact Support (MessageSquare icon, teal)
│
└─ Danger Zone Section
   ├─ Section header: "Danger Zone"
   └─ Close Account (Trash icon, red, red background)
```

**Measurements:**
- Same as Doctor settings
- Consistent card styling across all roles

---

## **4. SHARED SCREENS**

### **Help Center Screen**

**Layout:**
```
├─ Header with back button
│  └─ Title: "Help Center"
│
├─ Search Bar
│  ├─ Search icon
│  └─ Placeholder: "Search for help..."
│
├─ FAQ Categories
│  └─ Category Cards (white, rounded)
│     ├─ Category 1: Getting Started
│     │  ├─ Icon (gradient background)
│     │  ├─ Title
│     │  ├─ Description
│     │  └─ Chevron right
│     │
│     ├─ Category 2: Appointments (Patients only)
│     ├─ Category 3: Prescriptions
│     ├─ Category 4: Payments & Insurance
│     ├─ Category 5: Account & Security
│     └─ Category 6: Technical Support
│
└─ Contact Support Button (bottom)
```

**Measurements:**
- Search bar: 56px height
- Category card: ~100px height
- Icon background: 56x56px
- Icon size: 28x28px
- Card spacing: 16px

**Role-Specific Content:**
- Patients: See appointment booking FAQs
- Doctors: See patient management FAQs
- Pharmacists: See order processing FAQs

---

### **Contact Support Screen**

**Layout:**
```
├─ Header with back button
│  └─ Title: "Contact Support"
│
├─ Quick Contact Options (2 cards)
│  ├─ Phone Card (gradient)
│  │  ├─ Phone icon (large)
│  │  ├─ Label: "Call Us"
│  │  ├─ Number: "+352 XX XX XX XX"
│  │  └─ Hours: "Mon-Fri, 8am-6pm"
│  │
│  └─ Email Card (gradient)
│     ├─ Mail icon (large)
│     ├─ Label: "Email Us"
│     ├─ Address: "support@mediloop.lu"
│     └─ Response time: "Within 24 hours"
│
└─ Contact Form
   ├─ Subject Dropdown
   │  ├─ Technical Issue
   │  ├─ Billing Question
   │  ├─ Feature Request
   │  └─ Other
   │
   ├─ Message Textarea
   │  └─ Placeholder: "Describe your issue..."
   │
   └─ "Send Message" Button (gradient)
```

**Measurements:**
- Quick contact card: ~120px height
- Icon size: 40x40px
- Dropdown height: 56px
- Textarea min height: 120px
- Button height: 56px

---

## 🎯 **BOTTOM NAVIGATION**

### **Icon-Only Floating Navigation**

**Layout:**
```
Fixed bottom bar with 5 icons (evenly spaced)

Patient Navigation:
├─ Home (house icon)
├─ Booking (calendar icon)
├─ Prescriptions (pill icon)
├─ Delivery (package icon)
└─ Profile (user icon)

Doctor Navigation:
├─ Home (house icon)
├─ Appointments (calendar icon)
├─ Patients (users icon)
├─ Prescriptions (pill icon)
└─ Settings (settings icon)

Pharmacist Navigation:
├─ Home (house icon)
├─ Orders (package icon)
├─ Prescriptions (pill icon)
├─ Inventory (box icon)
└─ Settings (settings icon)
```

**Measurements:**
- Bottom nav height: 80px
- Icon size: 24x24px
- Active state: Gradient background circle (56x56px)
- Inactive state: Gray icon
- Bottom padding: Safe area + 16px

**Effects:**
- Active icon: White color on gradient circle background
- Inactive icon: Gray color, no background
- Floating effect: Shadow 0 -4px 20px rgba(0, 0, 0, 0.1)
- Background: White with backdrop blur

---

## 🔔 **NOTIFICATION BADGE**

**Specifications:**
```
Position: Absolute, top-right of bell icon
Size: 20x20px (with count) or 8x8px (dot only)
Background: Red gradient (rgb(239, 68, 68))
Text: White, 10px font, bold
Border: 2px solid white
Animation: Pulse (2s infinite)
```

---

## 📋 **COMPONENT LIBRARY**

### **Button Variants**

**Primary Button (Gradient):**
```
Background: linear-gradient(to right, #14B8A6, #06B6D4)
Text Color: White
Font Weight: 600
Border Radius: 16px
Padding: 12px 24px
Height: 48px
Shadow: 0 6px 16px rgba(255, 255, 255, 0.3)
```

**Outline Button:**
```
Background: Transparent
Border: 1px solid gray-300
Text Color: Gray-700
Border Radius: 16px
Padding: 12px 24px
Height: 48px
Shadow: 0 2px 8px rgba(0, 0, 0, 0.05)
```

**Icon Button:**
```
Size: 40x40px
Background: White or transparent
Icon Size: 20x20px
Border Radius: 12px
```

---

### **Card Variants**

**Standard Card:**
```
Background: White
Border Radius: 24px
Padding: 20px
Shadow: 0 12px 24px rgba(0, 0, 0, 0.08)
```

**Gradient Card:**
```
Background: linear-gradient(135deg, #14B8A6, #06B6D4)
Border Radius: 24px
Padding: 24px
Shadow: 0 20px 40px rgba(20, 184, 166, 0.3)
Text Color: White
```

**Menu Item Card:**
```
Background: White
Border Radius: 24px
Padding: 20px
Height: 64px
Layout: Row with space-between
Shadow: 0 8px 16px rgba(0, 0, 0, 0.08)
Hover: scale(1.02)
```

---

### **Input Fields**

**Text Input:**
```
Background: White
Border: 1px solid gray-200
Border Radius: 16px
Height: 56px
Padding: 16px
Font Size: 14px
Focus: Border color changes to teal-500
```

**Search Bar:**
```
Background: White
Border Radius: 16px
Height: 56px
Padding: 16px 16px 16px 48px (space for icon)
Icon Position: Absolute left 16px
Shadow: 0 4px 12px rgba(0, 0, 0, 0.08)
```

---

### **Badges**

**Status Badge:**
```
Border Radius: 12px
Padding: 4px 12px
Font Size: 12px
Font Weight: 600
Height: 24px

Variants:
- Active: Green bg (#22C55E20), Green text (#22C55E)
- Urgent: Red bg (#EF444420), Red text (#EF4444)
- Pending: Yellow bg (#FBB16020), Yellow text (#FBB160)
- Completed: Blue bg (#3B82F620), Blue text (#3B82F6)
```

**Notification Badge:**
```
Border Radius: 50%
Size: 20x20px (or 8x8px for dot)
Background: Red (#EF4444)
Text Color: White
Font Size: 10px
Border: 2px solid white
Position: Absolute top-right
```

---

### **Avatars**

**User Avatar:**
```
Size: 48x48px (small), 64x64px (medium), 80x80px (large)
Border Radius: 50% (circle)
Border: 4px solid teal-50 (optional)
Fallback: Initials on gradient background
```

**Doctor Avatar:**
```
Size: 64x64px
Border Radius: 50%
Border: 3px solid white
Shadow: 0 4px 12px rgba(0, 0, 0, 0.1)
```

---

## 🔄 **NAVIGATION FLOWS**

### **Patient Navigation Map:**
```
Home
├─ → All Appointments
├─ → All Prescriptions
├─ → All Orders
├─ → New Appointment
└─ → New Prescription

Booking
├─ → Doctor Profile
└─ → Booking Calendar

Prescriptions
├─ → Prescription Detail
└─ → Reorder Prescription

Delivery
├─ → Order Detail
└─ → Track Live

Profile
├─ → Edit Profile
├─ → Medical History
├─ → Allergies
├─ → Connected Devices
├─ → Select GP
├─ → Select Pharmacy
├─ → Notifications Settings
├─ → Locations Settings
├─ → Privacy Settings
├─ → Help Center
└─ → Contact Support
```

### **Doctor Navigation Map:**
```
Dashboard
├─ → Appointments
├─ → Patients
├─ → Prescriptions
└─ → Analytics

Appointments
├─ → Patient Detail
├─ → Video Call
└─ → Consultation Notes

Patients
├─ → Patient Detail
└─ → Write Prescription

Settings
├─ → Edit Profile
├─ → Manage Availability
├─ → Digital Signature
├─ → Analytics
├─ → Change Password
├─ → Help Center
├─ → Contact Support
└─ → Close Account
```

### **Pharmacist Navigation Map:**
```
Dashboard
├─ → Orders
├─ → Prescriptions
├─ → Inventory
└─ → History

Orders
├─ → Order Detail
├─ → Prepare Order
├─ → Scan QR
└─ → Delivery Management

Settings
├─ → Edit Profile
├─ → Change Password
├─ → Help Center
├─ → Contact Support
└─ → Close Account
```

---

## 🔗 **API INTEGRATION POINTS**

### **Authentication**
```
- Sign Up
- Login (Email/Password)
- Login (Social: Google, Facebook, etc.)
- Logout
- Password Reset
- Session Management
```

### **Patient APIs**
```
GET /api/patient/profile
GET /api/patient/appointments
POST /api/patient/appointments/book
GET /api/patient/prescriptions
POST /api/patient/prescriptions/reorder
GET /api/patient/orders
GET /api/patient/orders/:id/track
GET /api/patient/medical-history
GET /api/patient/allergies
GET /api/patient/connected-devices
GET /api/doctors (for booking)
GET /api/pharmacies
```

### **Doctor APIs**
```
GET /api/doctor/profile
GET /api/doctor/appointments
GET /api/doctor/patients
GET /api/doctor/patients/:id
POST /api/doctor/prescriptions
GET /api/doctor/availability
PUT /api/doctor/availability
POST /api/doctor/signature
GET /api/doctor/analytics
POST /api/doctor/consultation-notes
```

### **Pharmacist APIs**
```
GET /api/pharmacist/profile
GET /api/pharmacist/orders
PUT /api/pharmacist/orders/:id/status
GET /api/pharmacist/prescriptions
GET /api/pharmacist/inventory
PUT /api/pharmacist/inventory/:id
POST /api/pharmacist/scan-qr
GET /api/pharmacist/delivery-status
```

### **Shared APIs**
```
GET /api/help-center/categories
GET /api/help-center/faqs/:category
POST /api/support/contact
GET /api/notifications
PUT /api/notifications/:id/read
```

---

## 📸 **SCREENSHOT REFERENCE GUIDE**

### **Screenshots to Capture:**

**Patient Screens (12 screenshots):**
1. Home/Dashboard
2. Booking (Doctor List)
3. Prescriptions List
4. Delivery Tracking
5. Profile/Settings
6. Medical History
7. Connected Devices
8. Select GP
9. Select Pharmacy
10. Help Center
11. Contact Support
12. Bottom Navigation (visible)

**Doctor Screens (10 screenshots):**
1. Dashboard
2. Appointments List
3. Patients List
4. Patient Detail
5. Write Prescription
6. Consultation Notes
7. Video Call Interface
8. Availability Calendar
9. Analytics Dashboard
10. Profile & Settings

**Pharmacist Screens (8 screenshots):**
1. Dashboard
2. Orders List
3. Order Detail
4. Prepare Order
5. Scan QR Interface
6. Inventory Management
7. Delivery Management
8. Profile & Settings

**Shared Screens (2 screenshots):**
1. Help Center (showing categories)
2. Contact Support (showing form)

---

## 🎯 **KEY FEATURES TO IMPLEMENT**

### **Visual Features:**
✅ Teal-cyan gradient throughout
✅ Neumorphic card shadows
✅ Smooth animations (scale, fade, slide)
✅ Pulsing notification badges
✅ Icon-only bottom navigation with floating effect
✅ Role-based menus
✅ Dark mode support
✅ Consistent card styling across all roles

### **Interactive Features:**
✅ Search bars on list screens
✅ Filter chips/tabs
✅ Swipe gestures (optional)
✅ Pull to refresh (optional)
✅ Expandable sections
✅ Modal popups (menu, notifications)
✅ Form validation
✅ Loading states

### **Smart Features:**
✅ Role-based navigation (Patient/Doctor/Pharmacist)
✅ Role-aware Help Center content
✅ Smart back button (returns to correct dashboard)
✅ Real-time delivery tracking
✅ Appointment countdown timers
✅ Badge notifications with counts
✅ Empty states with helpful messages

---

## 🛠️ **FLUTTERFLOW TIPS**

### **Setting Up Colors:**
1. Create custom color palette in FlutterFlow theme
2. Add gradient support for primary buttons/cards
3. Use color variables for consistency

### **Creating Cards:**
1. Use Container widget with BoxDecoration
2. Set borderRadius: 24
3. Apply boxShadow for depth
4. Add padding: 20

### **Bottom Navigation:**
1. Use Custom Bottom Navigation Bar
2. Set height: 80
3. Use SVG icons from lucide.dev
4. Apply gradient to active state

### **Gradients:**
1. Use LinearGradient in BoxDecoration
2. Set begin: Alignment.topLeft
3. Set end: Alignment.bottomRight
4. Colors: [0xFF14B8A6, 0xFF06B6D4]

### **Animations:**
1. Use AnimatedContainer for hover effects
2. Set duration: 200ms
3. Transform: Matrix4.identity()..scale(1.02)

### **API Integration:**
1. Set up API calls in Backend Query
2. Use API key from environment variables
3. Parse JSON responses
4. Handle error states

---

## 📝 **NOTES FOR FLUTTERFLOW AI**

When using FlutterFlow's Screenshot-to-App feature:

1. **Take clear screenshots** of each screen in light mode
2. **Capture interactive states** (selected tabs, filled forms, etc.)
3. **Include bottom navigation** in at least one screenshot per role
4. **Show different card states** (active, inactive, urgent, etc.)
5. **Capture gradient cards** prominently
6. **Include empty states** where applicable

The AI should recognize:
- Gradient backgrounds → Apply teal-cyan gradient
- Rounded cards → Use 24px border radius
- Shadows → Apply the specified shadow values
- Icon buttons → Extract icon names
- Bottom nav → Recognize navigation structure

---

## ✅ **VALIDATION CHECKLIST**

Before considering the FlutterFlow rebuild complete:

**Design:**
- [ ] Teal-cyan gradient matches exactly
- [ ] Card shadows are prominent and beautiful
- [ ] Border radius is consistent (24px for cards)
- [ ] Spacing matches the design system
- [ ] Typography is clean and readable
- [ ] Icons are from a consistent set (Lucide or similar)

**Navigation:**
- [ ] Bottom nav works for all 3 roles
- [ ] Back buttons return to correct screens
- [ ] Menu opens/closes smoothly
- [ ] Notifications panel works
- [ ] Role switching works (for demo)

**Functionality:**
- [ ] All buttons are clickable
- [ ] Forms validate input
- [ ] API calls work with your backend
- [ ] Error states display properly
- [ ] Loading states show feedback
- [ ] Empty states are helpful

**Content:**
- [ ] Help Center shows role-specific FAQs
- [ ] Contact Support has correct info
- [ ] Support cards appear in all settings screens
- [ ] Notification badges show counts
- [ ] Timelines display correctly

---

## 🚀 **READY FOR FLUTTERFLOW!**

This specification provides everything needed to:
1. ✅ Feed screenshots to FlutterFlow AI
2. ✅ Fine-tune the generated components
3. ✅ Apply exact colors, spacing, shadows
4. ✅ Connect to your existing APIs
5. ✅ Maintain design consistency

**Next Steps:**
1. Take screenshots of the React app
2. Upload to FlutterFlow AI feature
3. Use this spec to fine-tune the output
4. Connect your backend APIs
5. Test on iOS/Android devices

**Good luck with your FlutterFlow build!** 🎉
