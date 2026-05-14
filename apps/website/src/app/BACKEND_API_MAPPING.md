# 🔗 Backend API Mapping for FlutterFlow

> **Complete API endpoint mapping to connect FlutterFlow app to your existing backend**

---

## 📋 **OVERVIEW**

This document maps every screen action to the backend API endpoint it should call. Use this when setting up API calls in FlutterFlow's Backend Query builder.

**Base URL:** Your backend API base URL (e.g., `https://api.mediloop.lu`)

---

## 🔐 **AUTHENTICATION APIs**

### **Sign Up**
```
POST /api/auth/signup
Headers: Content-Type: application/json
Body: {
  "email": "user@email.com",
  "password": "password123",
  "firstName": "John",
  "lastName": "Doe",
  "role": "patient" | "doctor" | "pharmacist",
  "phone": "+352...",
  "cnsNumber": "1234567890" (for patients)
}
Response: {
  "success": true,
  "userId": "...",
  "token": "...",
  "refreshToken": "..."
}
```

### **Login**
```
POST /api/auth/login
Headers: Content-Type: application/json
Body: {
  "email": "user@email.com",
  "password": "password123"
}
Response: {
  "success": true,
  "userId": "...",
  "token": "...",
  "refreshToken": "...",
  "role": "patient" | "doctor" | "pharmacist",
  "user": { ...userDetails }
}
```

### **Social Login (Google, Facebook)**
```
POST /api/auth/social/{provider}
Headers: Content-Type: application/json
Body: {
  "token": "social_provider_token",
  "provider": "google" | "facebook" | "apple"
}
Response: Same as login
```

### **Logout**
```
POST /api/auth/logout
Headers: 
  Authorization: Bearer {token}
Body: {
  "refreshToken": "..."
}
```

### **Password Reset Request**
```
POST /api/auth/password/reset-request
Body: {
  "email": "user@email.com"
}
```

### **Password Reset Confirm**
```
POST /api/auth/password/reset-confirm
Body: {
  "token": "reset_token_from_email",
  "newPassword": "newPassword123"
}
```

---

## 👤 **PATIENT APIs**

### **Get Patient Profile**
```
GET /api/patient/profile
Headers: 
  Authorization: Bearer {token}
Response: {
  "id": "...",
  "email": "...",
  "firstName": "...",
  "lastName": "...",
  "phone": "...",
  "cnsNumber": "...",
  "avatar": "url",
  "dateOfBirth": "...",
  "address": { ... }
}
```
**Used in:** Profile Screen (initial load)

---

### **Update Patient Profile**
```
PUT /api/patient/profile
Headers: 
  Authorization: Bearer {token}
  Content-Type: application/json
Body: {
  "firstName": "...",
  "lastName": "...",
  "phone": "...",
  "dateOfBirth": "...",
  "address": { ... }
}
```
**Used in:** Edit Profile Screen (save button)

---

### **Get Appointments**
```
GET /api/patient/appointments?status={upcoming|past|all}
Headers: 
  Authorization: Bearer {token}
Response: {
  "appointments": [
    {
      "id": "...",
      "doctorId": "...",
      "doctorName": "Dr. John Smith",
      "doctorSpecialty": "Cardiologist",
      "doctorAvatar": "url",
      "dateTime": "2024-01-15T14:30:00Z",
      "type": "video" | "in-person",
      "status": "upcoming" | "completed" | "cancelled",
      "reason": "Annual checkup",
      "location": "..." (for in-person)
    }
  ]
}
```
**Used in:** 
- Home Screen (show next 2 upcoming)
- All Appointments Screen (with filter)

---

### **Book Appointment**
```
POST /api/patient/appointments
Headers: 
  Authorization: Bearer {token}
  Content-Type: application/json
Body: {
  "doctorId": "...",
  "dateTime": "2024-01-15T14:30:00Z",
  "type": "video" | "in-person",
  "reason": "Consultation for...",
  "notes": "Additional notes..."
}
Response: {
  "success": true,
  "appointmentId": "...",
  "appointment": { ...appointmentDetails }
}
```
**Used in:** Booking Calendar Screen (confirm button)

---

### **Cancel Appointment**
```
DELETE /api/patient/appointments/{appointmentId}
Headers: 
  Authorization: Bearer {token}
```
**Used in:** Appointment Detail (cancel button)

---

### **Get Prescriptions**
```
GET /api/patient/prescriptions?status={active|past|all}
Headers: 
  Authorization: Bearer {token}
Response: {
  "prescriptions": [
    {
      "id": "...",
      "medicationName": "Lisinopril",
      "dosage": "10mg",
      "frequency": "Once daily",
      "duration": "30 days",
      "doctorName": "Dr. Smith",
      "dateIssued": "2024-01-01",
      "refillsRemaining": 2,
      "status": "active" | "expired",
      "instructions": "Take with food"
    }
  ]
}
```
**Used in:** 
- Home Screen (show 2 active)
- Prescriptions Screen (with filter)

---

### **Reorder Prescription**
```
POST /api/patient/prescriptions/{prescriptionId}/reorder
Headers: 
  Authorization: Bearer {token}
  Content-Type: application/json
Body: {
  "pharmacyId": "...",
  "deliveryAddress": { ... },
  "deliveryMethod": "delivery" | "pickup"
}
Response: {
  "success": true,
  "orderId": "..."
}
```
**Used in:** Prescription Card (reorder button)

---

### **Get Orders/Deliveries**
```
GET /api/patient/orders?status={active|completed|all}
Headers: 
  Authorization: Bearer {token}
Response: {
  "orders": [
    {
      "id": "RX-1234",
      "pharmacyName": "...",
      "status": "pending" | "preparing" | "out-for-delivery" | "delivered",
      "items": [
        { "name": "...", "quantity": 1 }
      ],
      "orderDate": "...",
      "estimatedDelivery": "...",
      "trackingNumber": "...",
      "deliveryAddress": { ... }
    }
  ]
}
```
**Used in:** 
- Home Screen (show active delivery)
- Delivery Screen
- All Orders Screen

---

### **Track Order**
```
GET /api/patient/orders/{orderId}/track
Headers: 
  Authorization: Bearer {token}
Response: {
  "orderId": "...",
  "currentStatus": "out-for-delivery",
  "timeline": [
    { "status": "confirmed", "time": "14:15", "completed": true },
    { "status": "preparing", "time": "14:30", "completed": true },
    { "status": "out-for-delivery", "time": "15:00", "completed": true },
    { "status": "delivered", "time": "Soon", "completed": false }
  ],
  "liveLocation": { "lat": ..., "lng": ... },
  "estimatedArrival": "..."
}
```
**Used in:** Order Detail Screen (track live)

---

### **Get Medical History**
```
GET /api/patient/medical-history
Headers: 
  Authorization: Bearer {token}
Response: {
  "conditions": [
    { "name": "Hypertension", "diagnosedDate": "...", "status": "active" }
  ],
  "surgeries": [...],
  "vaccinations": [...]
}
```
**Used in:** Medical History Screen

---

### **Get Allergies**
```
GET /api/patient/allergies
Headers: 
  Authorization: Bearer {token}
Response: {
  "allergies": [
    { "name": "Penicillin", "severity": "severe", "reaction": "..." }
  ]
}
```
**Used in:** Allergies Screen

---

### **Add/Update Allergy**
```
POST /api/patient/allergies
Headers: 
  Authorization: Bearer {token}
Body: {
  "name": "Penicillin",
  "severity": "severe" | "moderate" | "mild",
  "reaction": "Rash, difficulty breathing"
}
```
**Used in:** Add Allergy Form

---

### **Get Connected Devices**
```
GET /api/patient/connected-devices
Headers: 
  Authorization: Bearer {token}
Response: {
  "devices": [
    {
      "id": "...",
      "name": "Apple Watch",
      "type": "wearable",
      "status": "connected",
      "lastSync": "2024-01-15T10:30:00Z",
      "metrics": ["heart-rate", "steps", "sleep"]
    }
  ]
}
```
**Used in:** Connected Devices Screen

---

### **Get Available Doctors**
```
GET /api/doctors?specialty={all|general|cardiology|...}&search={query}
Headers: 
  Authorization: Bearer {token}
Response: {
  "doctors": [
    {
      "id": "...",
      "name": "Dr. John Smith",
      "specialty": "Cardiologist",
      "avatar": "url",
      "rating": 4.8,
      "reviewCount": 124,
      "nextAvailable": "Tomorrow at 2pm",
      "distance": "2.3 km",
      "languages": ["English", "French"]
    }
  ]
}
```
**Used in:** Booking Screen, Select GP Screen

---

### **Set Primary GP**
```
POST /api/patient/primary-gp
Headers: 
  Authorization: Bearer {token}
Body: {
  "doctorId": "..."
}
```
**Used in:** Select GP Screen (confirm button)

---

### **Get Available Pharmacies**
```
GET /api/pharmacies?search={query}
Headers: 
  Authorization: Bearer {token}
Response: {
  "pharmacies": [
    {
      "id": "...",
      "name": "Pharmacie Central",
      "address": "...",
      "distance": "1.5 km",
      "rating": 4.5,
      "hours": "8am - 8pm",
      "phone": "..."
    }
  ]
}
```
**Used in:** Select Pharmacy Screen

---

### **Set Default Pharmacy**
```
POST /api/patient/default-pharmacy
Headers: 
  Authorization: Bearer {token}
Body: {
  "pharmacyId": "..."
}
```
**Used in:** Select Pharmacy Screen (confirm button)

---

## 👨‍⚕️ **DOCTOR APIs**

### **Get Doctor Profile**
```
GET /api/doctor/profile
Headers: 
  Authorization: Bearer {token}
Response: {
  "id": "...",
  "firstName": "Emily",
  "lastName": "Watson",
  "specialty": "General Practitioner",
  "licenseNumber": "...",
  "email": "...",
  "phone": "...",
  "avatar": "url",
  "bio": "...",
  "languages": ["English", "French"]
}
```
**Used in:** Doctor Profile Settings

---

### **Get Doctor Appointments**
```
GET /api/doctor/appointments?date={YYYY-MM-DD}&status={upcoming|past|all}
Headers: 
  Authorization: Bearer {token}
Response: {
  "appointments": [
    {
      "id": "...",
      "patientId": "...",
      "patientName": "John Doe",
      "patientAvatar": "url",
      "dateTime": "...",
      "type": "video" | "in-person",
      "status": "upcoming" | "completed" | "cancelled",
      "reason": "Annual checkup",
      "duration": 30,
      "notes": "..."
    }
  ]
}
```
**Used in:** 
- Doctor Dashboard (today's schedule)
- Doctor Appointments Screen

---

### **Get Doctor Patients**
```
GET /api/doctor/patients?search={query}
Headers: 
  Authorization: Bearer {token}
Response: {
  "patients": [
    {
      "id": "...",
      "name": "John Smith",
      "age": 45,
      "avatar": "url",
      "primaryCondition": "Diabetes Type 2",
      "lastVisit": "2024-01-10",
      "nextAppointment": "..."
    }
  ]
}
```
**Used in:** Doctor Patients Screen

---

### **Get Patient Detail**
```
GET /api/doctor/patients/{patientId}
Headers: 
  Authorization: Bearer {token}
Response: {
  "id": "...",
  "name": "John Smith",
  "age": 45,
  "dateOfBirth": "...",
  "avatar": "url",
  "cnsNumber": "...",
  "contact": { ... },
  "medicalHistory": [...],
  "allergies": [...],
  "currentMedications": [...],
  "recentAppointments": [...],
  "vitals": {
    "bloodPressure": "120/80",
    "heartRate": "72 bpm",
    "temperature": "36.5°C",
    "lastUpdated": "..."
  }
}
```
**Used in:** Doctor Patient Detail Screen

---

### **Create Prescription**
```
POST /api/doctor/prescriptions
Headers: 
  Authorization: Bearer {token}
  Content-Type: application/json
Body: {
  "patientId": "...",
  "medications": [
    {
      "name": "Lisinopril",
      "dosage": "10mg",
      "frequency": "Once daily",
      "duration": "30 days",
      "instructions": "Take with food",
      "refills": 2
    }
  ],
  "notes": "...",
  "pharmacyId": "..." (optional)
}
Response: {
  "success": true,
  "prescriptionId": "...",
  "prescription": { ...prescriptionDetails }
}
```
**Used in:** Write Prescription Screen (send button)

---

### **Get Doctor Prescriptions**
```
GET /api/doctor/prescriptions?patientId={id}&status={active|all}
Headers: 
  Authorization: Bearer {token}
Response: {
  "prescriptions": [...]
}
```
**Used in:** Doctor Prescriptions Screen

---

### **Save Consultation Notes**
```
POST /api/doctor/consultations/{appointmentId}/notes
Headers: 
  Authorization: Bearer {token}
Body: {
  "chiefComplaint": "...",
  "examination": "...",
  "diagnosis": "...",
  "treatment": "...",
  "followUp": "...",
  "notes": "..."
}
```
**Used in:** Consultation Notes Screen (save button)

---

### **Get Doctor Availability**
```
GET /api/doctor/availability
Headers: 
  Authorization: Bearer {token}
Response: {
  "schedule": {
    "monday": [
      { "start": "09:00", "end": "12:00", "type": "in-person" },
      { "start": "14:00", "end": "17:00", "type": "video" }
    ],
    "tuesday": [...],
    ...
  },
  "exceptions": [
    { "date": "2024-01-20", "reason": "Conference", "blocked": true }
  ]
}
```
**Used in:** Availability Calendar Screen

---

### **Update Doctor Availability**
```
PUT /api/doctor/availability
Headers: 
  Authorization: Bearer {token}
Body: {
  "schedule": { ... },
  "exceptions": [ ... ]
}
```
**Used in:** Availability Calendar (save button)

---

### **Get Doctor Analytics**
```
GET /api/doctor/analytics?period={week|month|year}
Headers: 
  Authorization: Bearer {token}
Response: {
  "appointments": {
    "total": 125,
    "completed": 120,
    "cancelled": 5,
    "trend": "+12%"
  },
  "patients": {
    "total": 87,
    "new": 12,
    "returning": 75
  },
  "revenue": {
    "total": 15600,
    "average": 125,
    "trend": "+8%"
  },
  "charts": {
    "appointmentsByDay": [...],
    "appointmentsByType": {...}
  }
}
```
**Used in:** Doctor Analytics Screen

---

### **Save Digital Signature**
```
POST /api/doctor/signature
Headers: 
  Authorization: Bearer {token}
  Content-Type: multipart/form-data
Body: {
  "signature": (image file or base64)
}
```
**Used in:** Digital Signature Screen (save button)

---

## 💊 **PHARMACIST APIs**

### **Get Pharmacist Profile**
```
GET /api/pharmacist/profile
Headers: 
  Authorization: Bearer {token}
Response: {
  "id": "...",
  "firstName": "Alex",
  "lastName": "Martinez",
  "licenseNumber": "...",
  "pharmacyId": "...",
  "pharmacyName": "...",
  "email": "...",
  "phone": "...",
  "avatar": "url"
}
```
**Used in:** Pharmacist Profile Settings

---

### **Get Prescription Orders**
```
GET /api/pharmacist/orders?status={pending|ready|delivered|all}
Headers: 
  Authorization: Bearer {token}
Response: {
  "orders": [
    {
      "id": "RX-1247",
      "prescriptionId": "...",
      "patientName": "Emma Wilson",
      "patientCNS": "9876543210",
      "status": "pending" | "preparing" | "ready" | "out-for-delivery" | "delivered",
      "priority": "normal" | "urgent",
      "items": [
        { "medication": "Lisinopril", "dosage": "10mg", "quantity": 30 }
      ],
      "orderDate": "...",
      "notes": "..."
    }
  ]
}
```
**Used in:**
- Pharmacist Dashboard (pending orders)
- Pharmacist Orders Screen

---

### **Get Order Detail**
```
GET /api/pharmacist/orders/{orderId}
Headers: 
  Authorization: Bearer {token}
Response: {
  "id": "...",
  "prescriptionId": "...",
  "patient": { ... },
  "doctor": { ... },
  "items": [...],
  "status": "...",
  "timeline": [...],
  "deliveryInfo": { ... },
  "notes": "..."
}
```
**Used in:** Order Detail Screen

---

### **Update Order Status**
```
PUT /api/pharmacist/orders/{orderId}/status
Headers: 
  Authorization: Bearer {token}
Body: {
  "status": "preparing" | "ready" | "out-for-delivery" | "delivered",
  "notes": "..."
}
```
**Used in:** Order screens (status update buttons)

---

### **Scan Prescription QR**
```
POST /api/pharmacist/scan-prescription
Headers: 
  Authorization: Bearer {token}
Body: {
  "qrCode": "encoded_prescription_data"
}
Response: {
  "success": true,
  "prescriptionId": "...",
  "prescription": { ...prescriptionDetails },
  "patient": { ... }
}
```
**Used in:** Scan QR Screen

---

### **Get Inventory**
```
GET /api/pharmacist/inventory?search={query}&category={all|prescription|parapharmacy}
Headers: 
  Authorization: Bearer {token}
Response: {
  "items": [
    {
      "id": "...",
      "name": "Lisinopril 10mg",
      "category": "Cardiovascular",
      "type": "prescription" | "parapharmacy",
      "stock": 250,
      "minimumStock": 100,
      "status": "in-stock" | "low-stock" | "out-of-stock",
      "price": 12.50,
      "supplier": "..."
    }
  ]
}
```
**Used in:** Inventory Screen

---

### **Update Inventory Item**
```
PUT /api/pharmacist/inventory/{itemId}
Headers: 
  Authorization: Bearer {token}
Body: {
  "stock": 250,
  "minimumStock": 100,
  "price": 12.50
}
```
**Used in:** Inventory Management (edit item)

---

### **Get Delivery Status**
```
GET /api/pharmacist/deliveries?status={active|completed}
Headers: 
  Authorization: Bearer {token}
Response: {
  "deliveries": [
    {
      "orderId": "...",
      "patient": { ... },
      "driver": { ... },
      "status": "out-for-delivery",
      "estimatedArrival": "...",
      "currentLocation": { ... }
    }
  ]
}
```
**Used in:** Delivery Management Screen

---

## 🔔 **NOTIFICATIONS APIs**

### **Get Notifications**
```
GET /api/notifications?unread={true|false}
Headers: 
  Authorization: Bearer {token}
Response: {
  "notifications": [
    {
      "id": "...",
      "type": "appointment" | "prescription" | "order" | "system",
      "title": "Appointment Reminder",
      "message": "Your appointment with Dr. Smith is in 1 hour",
      "read": false,
      "createdAt": "...",
      "actionUrl": "/appointments/123"
    }
  ],
  "unreadCount": 5
}
```
**Used in:** Notification Badge, Notifications Panel

---

### **Mark Notification as Read**
```
PUT /api/notifications/{notificationId}/read
Headers: 
  Authorization: Bearer {token}
```
**Used in:** Click on notification

---

### **Mark All as Read**
```
PUT /api/notifications/read-all
Headers: 
  Authorization: Bearer {token}
```
**Used in:** "Mark all as read" button

---

## 📞 **SUPPORT APIs**

### **Get Help Center Categories**
```
GET /api/help/categories?role={patient|doctor|pharmacist}
Headers: 
  Authorization: Bearer {token} (optional)
Response: {
  "categories": [
    {
      "id": "getting-started",
      "title": "Getting Started",
      "description": "Learn the basics",
      "icon": "book",
      "articleCount": 12
    }
  ]
}
```
**Used in:** Help Center Screen

---

### **Get FAQ Articles**
```
GET /api/help/categories/{categoryId}/articles
Response: {
  "articles": [
    {
      "id": "...",
      "title": "How do I book an appointment?",
      "content": "...",
      "helpful": 45,
      "views": 230
    }
  ]
}
```
**Used in:** FAQ Category Screen

---

### **Submit Support Request**
```
POST /api/support/contact
Headers: 
  Authorization: Bearer {token} (if logged in)
  Content-Type: application/json
Body: {
  "name": "John Doe",
  "email": "john@email.com",
  "subject": "technical-issue" | "billing" | "feature-request" | "other",
  "message": "...",
  "attachments": [...] (optional)
}
Response: {
  "success": true,
  "ticketId": "TICKET-1234",
  "message": "We'll respond within 24 hours"
}
```
**Used in:** Contact Support Screen (send button)

---

## 🔧 **SETTINGS APIs**

### **Update Notification Preferences**
```
PUT /api/settings/notifications
Headers: 
  Authorization: Bearer {token}
Body: {
  "email": {
    "appointments": true,
    "prescriptions": true,
    "marketing": false
  },
  "push": {
    "appointments": true,
    "prescriptions": true,
    "marketing": false
  },
  "sms": { ... }
}
```
**Used in:** Notification Settings Screen

---

### **Get Saved Locations**
```
GET /api/settings/locations
Headers: 
  Authorization: Bearer {token}
Response: {
  "locations": [
    {
      "id": "...",
      "label": "Home",
      "address": "...",
      "isDefault": true
    }
  ]
}
```
**Used in:** Location Settings Screen

---

### **Update Privacy Settings**
```
PUT /api/settings/privacy
Headers: 
  Authorization: Bearer {token}
Body: {
  "shareDataWithDoctors": true,
  "shareDataForResearch": false,
  "allowMarketingEmails": false
}
```
**Used in:** Privacy Settings Screen

---

### **Change Password**
```
PUT /api/settings/password
Headers: 
  Authorization: Bearer {token}
Body: {
  "currentPassword": "...",
  "newPassword": "..."
}
```
**Used in:** Change Password Screen

---

### **Close Account**
```
DELETE /api/account
Headers: 
  Authorization: Bearer {token}
Body: {
  "password": "...",
  "reason": "..." (optional)
}
```
**Used in:** Close Account Screen (confirm button)

---

## 📱 **PUSH NOTIFICATIONS**

### **Register Device Token**
```
POST /api/devices/register
Headers: 
  Authorization: Bearer {token}
Body: {
  "deviceToken": "...",
  "platform": "ios" | "android",
  "deviceInfo": { ... }
}
```
**Used in:** App initialization

---

## 🔄 **REAL-TIME / WEBSOCKET**

### **Video Call Signaling**
```
WebSocket: wss://api.mediloop.lu/video
Protocol: WebRTC signaling
Messages: offer, answer, ice-candidate
```
**Used in:** Video Call Screen

---

### **Live Order Tracking**
```
WebSocket: wss://api.mediloop.lu/tracking/{orderId}
Messages: location updates, status changes
```
**Used in:** Track Live feature

---

## ⚙️ **FLUTTERFLOW SETUP GUIDE**

### **Step 1: Configure API Base URL**
1. Go to App Settings → API Calls
2. Add Base URL: `https://api.mediloop.lu`
3. Create API Group: "Mediloop API"

### **Step 2: Create Auth State**
1. App Settings → App State Variables
2. Create `authToken` (String)
3. Create `userId` (String)
4. Create `userRole` (String: patient|doctor|pharmacist)
5. Create `user` (JSON: user profile data)

### **Step 3: Set Up Authentication**
1. Create API Call: "Login"
   - Method: POST
   - Endpoint: /api/auth/login
   - Response handling: Save token to authToken
2. Create API Call: "Signup"
3. Create API Call: "Logout"

### **Step 4: Add Authorization Header**
For all authenticated endpoints:
1. Headers → Add Header
2. Key: `Authorization`
3. Value: `Bearer [authToken]` (use app state variable)

### **Step 5: Create API Calls for Each Endpoint**
Create one API Call per endpoint listed above:
- Name it clearly (e.g., "Get Patient Appointments")
- Set correct method (GET/POST/PUT/DELETE)
- Add required headers
- Map response to app state or local state

### **Step 6: Handle Errors**
For each API call:
1. Add error handling action
2. Show snackbar with error message
3. Log errors for debugging

### **Step 7: Test Each Endpoint**
Use FlutterFlow's API Call tester to verify:
- ✅ Authentication works
- ✅ Headers are correct
- ✅ Response parsing works
- ✅ Error handling triggers

---

## 🚀 **READY TO CONNECT!**

With this mapping, you can:
1. ✅ Create all API calls in FlutterFlow
2. ✅ Connect each screen to the right endpoint
3. ✅ Handle authentication properly
4. ✅ Parse responses correctly
5. ✅ Display data in your components

**Your backend is ready to power the FlutterFlow app!** 🎉
