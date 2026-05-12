# Mediloop Mobile App Screens - Quick Guide

## 📱 Access the Screens

Navigate to: **`/mobile-app-screens`** in your Mediloop web app

Or use the full URL: `https://your-app-url/#/mobile-app-screens`

## 🎨 What's Included

### 5 Complete Mobile Screens:

1. **Home/Dashboard**
   - Quick actions (Video Call, Book GP, Refill Rx, Track Order)
   - Upcoming appointments with doctor cards
   - Recent prescriptions list
   - Health overview stats (heart rate, steps)

2. **Book Appointment**
   - Search bar for doctors/specialties
   - Specialty categories (General, Cardio, Dental, Pediatric)
   - Available doctors list with ratings, distance, availability
   - One-click booking

3. **Prescriptions**
   - Active medications with dosage and frequency
   - Progress bars showing days remaining
   - Medication reminders with countdown
   - Past prescription history
   - Refill buttons

4. **Pharmacy Delivery**
   - Live order tracking with progress steps
   - Order items breakdown with pricing
   - Recent orders history
   - Delivery status badges

5. **Profile**
   - User profile with photo
   - CNS health card integration
   - Health information (medical history, allergies, devices)
   - App settings (notifications, locations, privacy)
   - Support links

## 🎯 Design Features

### Consistent with Your Web App:
- ✅ **Teal-cyan gradient** color scheme (rgb(20, 184, 166) to rgb(6, 182, 212))
- ✅ **Professional healthcare** aesthetic
- ✅ **Clean, modern UI** inspired by maiia & lloydsdirect
- ✅ **Rounded corners** and **glass-morphism effects**
- ✅ **iPhone 13 Pro frame** (375 × 812px)

### Interactive Elements:
- Bottom navigation bar
- Tab switching between screens
- Gradient buttons with hover states
- Progress indicators
- Status badges

## 📸 How to Use

### 1. **Screenshot for Reference**
- Navigate through each screen using the tab buttons
- Take screenshots of each screen
- Use as visual reference for Figma or developers

### 2. **Design Specifications**
All design specs match your web app:
- **Primary Gradient**: `linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))`
- **Border Radius**: 16px (cards), 12px (buttons), 8px (small elements)
- **Spacing**: Consistent padding (16px, 20px, 24px)
- **Typography**: System fonts with proper hierarchy
- **Icons**: Lucide React (same as web app)

### 3. **Developer Handoff**
Share these screens with your React Native/Flutter developers:
- All components use standard mobile patterns
- Color values are clearly defined
- Spacing and sizing are consistent
- Icons are from lucide-react (available in RN/Flutter)

### 4. **Figma Recreation**
Use these as a blueprint to manually recreate in Figma:
- Copy exact color values
- Match spacing and sizing
- Replicate card layouts
- Use same icon set

## 🔧 Technical Details

### File Location
- Component: `/components/mobile/MobileAppScreens.tsx`
- Route: `/mobile-app-screens` in App.tsx

### Technologies Used
- React functional components
- Lucide React icons
- Inline styles (for gradient compatibility)
- Responsive design principles

### Color Palette
```css
/* Primary Gradient */
background: linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212));

/* Success States */
background: rgb(209, 250, 229);
color: rgb(6, 95, 70);

/* Card Backgrounds */
background: white;
border: 1px solid rgb(229, 231, 235);

/* Text Colors */
primary: rgb(17, 24, 39);
secondary: rgb(107, 114, 128);
muted: rgb(156, 163, 175);
```

## 📋 Next Steps

### Option 1: Manual Figma Design
1. Open Figma
2. Create new mobile frame (375 × 812)
3. Recreate screens using these prototypes as reference
4. Export as Figma file

### Option 2: Use for Development
1. Share screenshots with mobile developers
2. They can code directly in React Native/Flutter
3. Backend already exists (use Mediloop APIs)

### Option 3: Enhanced Prototypes
If you need additional screens:
- Medication details page
- Doctor profile page
- Video call interface
- Payment/checkout
- Health records viewer
- Wearable device sync
- Settings pages

Just let me know and I can add more screens!

## 🎨 Design Inspiration

These screens were designed based on:
- **Your web app's** existing teal-cyan gradient theme
- **Professional healthcare apps** like maiia and lloydsdirect
- **Modern mobile UX** best practices
- **iOS design guidelines** for familiarity

## 💡 Tips

1. **Take screenshots at 2x resolution** for better quality
2. **Test on actual phone** by opening the web app on mobile
3. **Adjust as needed** - the code is fully customizable
4. **Maintain consistency** with your web app design system
5. **Consider PWA** as an alternative to native apps

---

**Need modifications?** The component is fully editable at `/components/mobile/MobileAppScreens.tsx`

**Questions?** These screens are interactive prototypes you can view, screenshot, and share immediately!
