# 📸 Screenshot Capture Guide for FlutterFlow

> **Step-by-step guide to capture the perfect screenshots for FlutterFlow's AI Screenshot-to-App feature**

---

## 🎯 **OVERVIEW**

You need to capture **32 screenshots total**:
- 12 Patient screens
- 10 Doctor screens  
- 8 Pharmacist screens
- 2 Shared screens (Help Center, Contact Support)

---

## 🖥️ **SETUP BEFORE CAPTURING**

### **1. Open the React App**
```
npm run dev
```
Navigate to: `http://localhost:XXXX`

### **2. Set Up Browser Window**
- Use Chrome or Safari
- Set viewport to mobile size: **375px × 812px** (iPhone X/11/12 size)
- Open DevTools (F12 or Cmd+Opt+I)
- Click "Toggle device toolbar" (phone icon)
- Select "iPhone 12 Pro" or set custom size to 375×812

### **3. Set Dark Mode to OFF**
- Use the moon/sun toggle in the app
- Capture all screenshots in **light mode** first
- (Optional: Capture dark mode versions later)

### **4. Screenshot Tool**
Use built-in browser screenshot or:
- **Mac:** Cmd + Shift + 4
- **Windows:** Windows + Shift + S
- **Chrome DevTools:** Cmd+Shift+P → "Capture screenshot"

---

## 📱 **PATIENT SCREENS (12 Screenshots)**

### **Screenshot 1: Patient Home Dashboard**
**Setup:**
1. Switch role to "Patient" (top toggle buttons)
2. Navigate to Home screen (house icon in bottom nav)
3. Scroll to top

**What to show:**
- ✅ Gradient header with logo and icons
- ✅ Welcome card with 4 quick action buttons
- ✅ Upcoming appointment card with doctor info
- ✅ Active prescription card
- ✅ Delivery tracking card
- ✅ Bottom navigation visible

**Filename:** `01_patient_home.png`

---

### **Screenshot 2: Booking Screen**
**Setup:**
1. Click calendar icon in bottom nav
2. Ensure search bar is empty
3. "All" filter chip is selected

**What to show:**
- ✅ Search bar at top
- ✅ Filter chips (All, General, Cardiology, etc.)
- ✅ Doctor cards with avatars, ratings, availability
- ✅ "Book Now" buttons visible
- ✅ Bottom navigation

**Filename:** `02_patient_booking.png`

---

### **Screenshot 3: Prescriptions List**
**Setup:**
1. Click pill icon in bottom nav
2. "Active" tab selected
3. Show at least 2 prescription cards

**What to show:**
- ✅ Filter tabs (Active, Past, All)
- ✅ Prescription cards with medication names
- ✅ Status badges (Active/Expired)
- ✅ Refill badges
- ✅ Action buttons (View Details, Reorder)

**Filename:** `03_patient_prescriptions.png`

---

### **Screenshot 4: Delivery Tracking**
**Setup:**
1. Click package icon in bottom nav
2. Show active delivery card

**What to show:**
- ✅ Gradient delivery tracking card
- ✅ Order ID
- ✅ Status timeline with checkmarks
- ✅ "Track Live" button
- ✅ "View All Orders" link

**Filename:** `04_patient_delivery.png`

---

### **Screenshot 5: Profile/Settings**
**Setup:**
1. Click user icon in bottom nav
2. Scroll to top
3. Show all sections

**What to show:**
- ✅ Profile card with avatar
- ✅ Gradient CNS card
- ✅ Health Information section with icons
- ✅ Settings section
- ✅ Support section (Help Center + Contact Support)

**Filename:** `05_patient_profile.png`

---

### **Screenshot 6: Medical History**
**Setup:**
1. From profile, click "Medical History"
2. Show the medical history screen

**What to show:**
- ✅ Header with back button
- ✅ Medical history content/cards
- ✅ Any relevant medical data

**Filename:** `06_patient_medical_history.png`

---

### **Screenshot 7: Allergies**
**Setup:**
1. From profile, click "Allergies"

**What to show:**
- ✅ Header with back button
- ✅ Allergies list or form
- ✅ Add/Edit options

**Filename:** `07_patient_allergies.png`

---

### **Screenshot 8: Connected Devices**
**Setup:**
1. From profile, click "Connected Devices"

**What to show:**
- ✅ Header with back button
- ✅ Device cards (wearables, health trackers)
- ✅ Connection status indicators

**Filename:** `08_patient_connected_devices.png`

---

### **Screenshot 9: Select Your GP**
**Setup:**
1. From profile, click "Select Your GP"

**What to show:**
- ✅ Header with back button
- ✅ Search bar
- ✅ GP/Doctor cards
- ✅ Selection indicators

**Filename:** `09_patient_select_gp.png`

---

### **Screenshot 10: Select Pharmacy**
**Setup:**
1. From profile, click "Default Pharmacy"

**What to show:**
- ✅ Header with back button
- ✅ Search bar
- ✅ Pharmacy cards
- ✅ Location/distance info

**Filename:** `10_patient_select_pharmacy.png`

---

### **Screenshot 11: All Appointments**
**Setup:**
1. From home, click "View All" on appointments section

**What to show:**
- ✅ Header with back button
- ✅ Filter tabs (Upcoming, Past, All)
- ✅ Multiple appointment cards
- ✅ Different appointment types (Video, In-person)

**Filename:** `11_patient_all_appointments.png`

---

### **Screenshot 12: Prescription Detail**
**Setup:**
1. From prescriptions list, click any prescription card

**What to show:**
- ✅ Header with back button
- ✅ Medication details
- ✅ Dosage information
- ✅ Doctor info
- ✅ Action buttons

**Filename:** `12_patient_prescription_detail.png`

---

## 👨‍⚕️ **DOCTOR SCREENS (10 Screenshots)**

### **Screenshot 13: Doctor Dashboard**
**Setup:**
1. Switch role to "Doctor"
2. Navigate to dashboard

**What to show:**
- ✅ Gradient header with greeting
- ✅ Quick stats (3 cards: Today's Appointments, Pending Reviews, Active Patients)
- ✅ Next appointment card
- ✅ Today's schedule list
- ✅ Quick action buttons (4 buttons)
- ✅ Bottom navigation

**Filename:** `13_doctor_dashboard.png`

---

### **Screenshot 14: Doctor Appointments**
**Setup:**
1. Click calendar icon in bottom nav (doctor mode)

**What to show:**
- ✅ Header with back button
- ✅ Appointment cards
- ✅ Patient info
- ✅ Time/type badges
- ✅ "Start Call" or "View Details" buttons

**Filename:** `14_doctor_appointments.png`

---

### **Screenshot 15: Doctor Patients List**
**Setup:**
1. Click users icon in bottom nav (doctor mode)

**What to show:**
- ✅ Header with back button
- ✅ Search bar
- ✅ Patient cards with names, age, conditions
- ✅ Clickable cards

**Filename:** `15_doctor_patients.png`

---

### **Screenshot 16: Patient Detail (Doctor View)**
**Setup:**
1. From patients list, click any patient

**What to show:**
- ✅ Header with back button
- ✅ Patient info card
- ✅ Medical history summary
- ✅ Recent appointments
- ✅ Action buttons (Write Prescription, etc.)

**Filename:** `16_doctor_patient_detail.png`

---

### **Screenshot 17: Write Prescription**
**Setup:**
1. From patient detail, click "Write Prescription" or from dashboard quick actions

**What to show:**
- ✅ Header with back button
- ✅ Patient info at top
- ✅ Medication search/input
- ✅ Dosage fields
- ✅ Duration/frequency fields
- ✅ Notes textarea
- ✅ "Send to Pharmacy" button

**Filename:** `17_doctor_write_prescription.png`

---

### **Screenshot 18: Consultation Notes**
**Setup:**
1. From patient detail or appointment, click "Consultation Notes"

**What to show:**
- ✅ Header with back button
- ✅ Patient name
- ✅ Date/time
- ✅ Note editor
- ✅ Templates or quick actions
- ✅ Save button

**Filename:** `18_doctor_consultation_notes.png`

---

### **Screenshot 19: Video Call Interface**
**Setup:**
1. From appointment with video type, click "Start Video Call"

**What to show:**
- ✅ Video placeholder (or active call UI)
- ✅ Patient name
- ✅ Call controls (mute, camera, end call)
- ✅ Timer
- ✅ Quick actions (notes, prescription)

**Filename:** `19_doctor_video_call.png`

---

### **Screenshot 20: Availability Calendar**
**Setup:**
1. From doctor settings, click "Manage Availability"

**What to show:**
- ✅ Calendar view
- ✅ Time slots
- ✅ Available/blocked indicators
- ✅ Edit controls
- ✅ Save button

**Filename:** `20_doctor_availability.png`

---

### **Screenshot 21: Analytics Dashboard**
**Setup:**
1. From doctor settings or quick actions, click "Analytics"

**What to show:**
- ✅ Stats cards (appointments, patients, revenue)
- ✅ Charts/graphs
- ✅ Time period filters
- ✅ Trends

**Filename:** `21_doctor_analytics.png`

---

### **Screenshot 22: Doctor Profile & Settings**
**Setup:**
1. Click settings icon in bottom nav (doctor mode)
2. Scroll to show all sections

**What to show:**
- ✅ Profile card with avatar initials
- ✅ Edit Profile button
- ✅ Settings options (Availability, Signature, Analytics, Password)
- ✅ Support section (Help Center, Contact Support)
- ✅ Danger Zone (Close Account)

**Filename:** `22_doctor_settings.png`

---

## 💊 **PHARMACIST SCREENS (8 Screenshots)**

### **Screenshot 23: Pharmacist Dashboard**
**Setup:**
1. Switch role to "Pharmacist"
2. Navigate to dashboard

**What to show:**
- ✅ Gradient header with greeting
- ✅ Quick stats (Pending Orders, Ready for Pickup, Out for Delivery)
- ✅ Urgent orders section
- ✅ Order cards with patient info, CNS, items
- ✅ Quick action buttons
- ✅ Bottom navigation

**Filename:** `23_pharmacist_dashboard.png`

---

### **Screenshot 24: Pharmacist Orders**
**Setup:**
1. Click package icon in bottom nav (pharmacist mode)

**What to show:**
- ✅ Header with back button
- ✅ Filter tabs (Pending, Ready, Delivered)
- ✅ Order cards
- ✅ Status badges
- ✅ Action buttons

**Filename:** `24_pharmacist_orders.png`

---

### **Screenshot 25: Order Detail**
**Setup:**
1. From orders list, click any order

**What to show:**
- ✅ Header with back button
- ✅ Order ID and patient info
- ✅ CNS number
- ✅ Items list with quantities
- ✅ Status timeline
- ✅ Action buttons (Mark as Ready, etc.)

**Filename:** `25_pharmacist_order_detail.png`

---

### **Screenshot 26: Prepare Order**
**Setup:**
1. From order detail, click "Prepare Order"

**What to show:**
- ✅ Header with back button
- ✅ Checklist of items
- ✅ Checkboxes or completion indicators
- ✅ Notes field
- ✅ "Mark as Ready" button

**Filename:** `26_pharmacist_prepare_order.png`

---

### **Screenshot 27: Scan QR Interface**
**Setup:**
1. From dashboard quick actions, click "Scan Prescription QR"

**What to show:**
- ✅ Header with back button
- ✅ QR code scanner frame
- ✅ Instructions
- ✅ Manual entry option

**Filename:** `27_pharmacist_scan_qr.png`

---

### **Screenshot 28: Inventory Management**
**Setup:**
1. Click box icon in bottom nav (pharmacist mode)

**What to show:**
- ✅ Header with back button
- ✅ Search bar
- ✅ Filter tabs (All, Prescription, Parapharmacy)
- ✅ Inventory items with stock levels
- ✅ Status badges (In Stock, Low Stock, Out of Stock)

**Filename:** `28_pharmacist_inventory.png`

---

### **Screenshot 29: Delivery Management**
**Setup:**
1. From dashboard quick actions, click "Delivery Management"

**What to show:**
- ✅ Header with back button
- ✅ Active deliveries list
- ✅ Delivery status
- ✅ Driver info (if applicable)
- ✅ Tracking options

**Filename:** `29_pharmacist_delivery.png`

---

### **Screenshot 30: Pharmacist Profile & Settings**
**Setup:**
1. Click settings icon in bottom nav (pharmacist mode)
2. Scroll to show all sections

**What to show:**
- ✅ Profile card with avatar initials
- ✅ Edit Profile button
- ✅ Settings options (Change Password)
- ✅ Support section (Help Center, Contact Support)
- ✅ Danger Zone (Close Account)

**Filename:** `30_pharmacist_settings.png`

---

## 🤝 **SHARED SCREENS (2 Screenshots)**

### **Screenshot 31: Help Center**
**Setup:**
1. From any role's settings, click "Help Center"
2. Show full category list

**What to show:**
- ✅ Header with back button
- ✅ Search bar
- ✅ FAQ category cards with icons
- ✅ Category titles and descriptions
- ✅ Chevron arrows
- ✅ "Contact Support" button at bottom

**Filename:** `31_help_center.png`

---

### **Screenshot 32: Contact Support**
**Setup:**
1. From any role's settings, click "Contact Support"
2. Show empty form (not filled)

**What to show:**
- ✅ Header with back button
- ✅ Quick contact cards (Phone, Email) with gradient
- ✅ Contact form (Subject dropdown, Message textarea)
- ✅ "Send Message" button

**Filename:** `32_contact_support.png`

---

## ✅ **QUALITY CHECKLIST**

Before uploading to FlutterFlow, verify each screenshot:

**Technical Quality:**
- [ ] Size is exactly 375×812px
- [ ] No browser chrome visible (address bar, etc.)
- [ ] No DevTools visible
- [ ] Clear, sharp image (not blurry)
- [ ] Light mode enabled
- [ ] No personal data visible

**Content Quality:**
- [ ] Bottom navigation visible (when applicable)
- [ ] All text is readable
- [ ] Icons are clear
- [ ] Gradients are visible
- [ ] Shadows are visible
- [ ] Cards are properly displayed

**Completeness:**
- [ ] All interactive elements visible
- [ ] Proper scroll position (not mid-scroll)
- [ ] No loading spinners (unless that's the screen purpose)
- [ ] No error messages (unless intended)

---

## 📤 **UPLOADING TO FLUTTERFLOW**

### **Organize Your Screenshots:**
```
mediloop-screenshots/
├─ patient/
│  ├─ 01_patient_home.png
│  ├─ 02_patient_booking.png
│  ├─ ... (10 more)
│
├─ doctor/
│  ├─ 13_doctor_dashboard.png
│  ├─ 14_doctor_appointments.png
│  ├─ ... (8 more)
│
├─ pharmacist/
│  ├─ 23_pharmacist_dashboard.png
│  ├─ 24_pharmacist_orders.png
│  ├─ ... (6 more)
│
└─ shared/
   ├─ 31_help_center.png
   └─ 32_contact_support.png
```

### **Upload Strategy:**

**Option 1: Role by Role**
1. Upload all patient screens → Generate patient app
2. Upload all doctor screens → Generate doctor app
3. Upload all pharmacist screens → Generate pharmacist app
4. Merge into one app with role switching

**Option 2: All at Once**
1. Upload all 32 screenshots
2. Let FlutterFlow AI recognize patterns
3. Organize into sections after generation

---

## 💡 **TIPS FOR BEST RESULTS**

### **Before Capturing:**
1. ✅ Clear any browser extensions that might interfere
2. ✅ Zoom browser to 100% (Cmd/Ctrl + 0)
3. ✅ Use incognito/private mode for clean state
4. ✅ Disable any ad blockers

### **While Capturing:**
1. ✅ Take multiple shots if needed (choose best one)
2. ✅ Ensure good lighting (screen brightness up)
3. ✅ Capture in sequence (easier to organize)
4. ✅ Note which role/screen each is for

### **After Capturing:**
1. ✅ Review all screenshots for quality
2. ✅ Rename with clear, consistent names
3. ✅ Organize into folders
4. ✅ Keep the FLUTTERFLOW_DESIGN_SPECS.md handy

---

## 🎯 **OPTIONAL: DARK MODE SCREENSHOTS**

If you want to capture dark mode versions:

1. Toggle dark mode (moon icon)
2. Recapture all 32 screenshots
3. Name with `_dark` suffix: `01_patient_home_dark.png`
4. Upload separately or include as variants

---

## 🚀 **YOU'RE READY!**

With these 32 screenshots + the design specs, FlutterFlow AI should be able to:
- ✅ Recognize the layout patterns
- ✅ Extract the color scheme
- ✅ Identify component types
- ✅ Generate navigation structure
- ✅ Create the widget tree

Then you just need to:
- Fine-tune spacing/sizing using the specs
- Connect your backend APIs
- Add any custom logic
- Test on devices

**Happy screenshotting!** 📸✨
