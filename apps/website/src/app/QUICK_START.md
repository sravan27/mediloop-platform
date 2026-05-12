# 🚀 Quick Start Guide - Mediloop Recruitment System

## ✅ **System is 100% Ready!**

Both the **HR Admin Portal** and **Candidate Recruitment Portal** are fully functional with self-service interview booking!

---

## 📍 **Portal Access URLs**

### **👤 Candidate Portal** (Job Applicants)
```
#/recruitment/dashboard       - Dashboard overview
#/recruitment/applications    - Track applications & BOOK INTERVIEWS ⭐
#/recruitment/interviews      - View scheduled interviews
#/recruitment/documents       - Upload documents
#/recruitment/messages        - Chat with recruiters
```

### **👔 HR Admin Portal** (Recruiters & HR)
```
#/hr/dashboard               - HR overview
#/hr/availability            - Set interview availability ⭐
#/hr/candidates              - View all candidates
#/hr/jobs                    - Manage job postings
#/hr/organization            - Manage teams
#/hr/interviews              - Interview schedules
#/hr/employees               - Employee directory
```

---

## 🎯 **Quick Test in 3 Steps:**

### **Step 1: Create a Candidate Account**
1. Go to: `#/careers`
2. Click any job posting
3. Click "Apply Now"
4. Fill out the application form
5. Submit → You'll get login credentials
6. Login at `#/login`

✅ **You're now in the Candidate Portal!**

---

### **Step 2: Create an HR Account**
Open browser console (F12) and run:
```javascript
createHRUser("hr@mediloop.com", "password123", "HR Manager")
```

Then:
1. Login at `#/login` with those credentials
2. You'll be redirected to HR Dashboard

✅ **You're now in the HR Portal!**

---

### **Step 3: Test Interview Booking Flow**

**As HR:**
1. Go to `#/hr/availability`
2. Click "Add Availability"
3. Select days (e.g., Monday, Wednesday, Friday)
4. Set time (e.g., 9:00 AM - 5:00 PM)
5. Choose slot duration (e.g., 60 minutes)
6. Save

**As Candidate:**
1. Go to `#/recruitment/applications`
2. Find your application
3. Click "Book Interview" button ⭐
4. Select a time slot
5. Confirm booking
6. Check `#/recruitment/messages` for confirmation!

---

## 🔐 **Account Types & Access**

### **Candidate Account**
- **How to create:** Apply to any job on `#/careers`
- **Role:** `candidate`
- **Access:** Recruitment Portal only
- **Features:**
  - ✅ Track applications
  - ✅ Self-book interviews
  - ✅ Upload documents
  - ✅ Message recruiters

### **HR Account**
- **How to create:** Use `createHRUser()` in console
- **Role:** `hr`
- **Access:** HR Portal only
- **Features:**
  - ✅ Set availability
  - ✅ View candidates
  - ✅ Manage jobs
  - ✅ Schedule interviews
  - ✅ Message candidates

---

## 💻 **Browser Console Commands**

### **Create HR User:**
```javascript
createHRUser("email@example.com", "password", "Full Name")
```

### **Examples:**
```javascript
// Create HR Manager
createHRUser("hr@mediloop.com", "hrpass123", "Sarah Johnson")

// Create Recruiter
createHRUser("recruiter@mediloop.com", "recruit123", "Mike Chen")

// Create Senior HR
createHRUser("senior.hr@mediloop.com", "senior123", "Emily Davis")
```

---

## 🎨 **Portal Features**

### **Candidate Portal Features:**
| Feature | Status | Location |
|---------|--------|----------|
| Application Tracking | ✅ | `/recruitment/applications` |
| Interview Self-Booking | ✅ | `/recruitment/applications` |
| Interview Schedule | ✅ | `/recruitment/interviews` |
| Document Upload | ✅ | `/recruitment/documents` |
| Recruiter Messaging | ✅ | `/recruitment/messages` |
| Application Timeline | ✅ | `/recruitment/applications` |

### **HR Portal Features:**
| Feature | Status | Location |
|---------|--------|----------|
| Availability Management | ✅ | `/hr/availability` |
| Candidate View | ✅ | `/hr/candidates` |
| Job Management | ✅ | `/hr/jobs` |
| Interview Scheduling | ✅ | `/hr/interviews` |
| Candidate Messaging | ✅ | `/hr/candidates/:id` |
| Organization Structure | ✅ | `/hr/organization` |

---

## 🔄 **Complete Workflow**

```
1. HR sets availability → /hr/availability
2. Candidate applies → /careers/:jobId/apply
3. Application created → Status: "Submitted"
4. Candidate books interview → /recruitment/applications (click "Book Interview")
5. Slot selected → From HR's available times
6. Confirmation sent → Auto message with interview tips
7. Both see interview → HR & Candidate portals
8. Interview happens → Video call (link provided)
9. HR updates status → /hr/candidates/:id
10. Candidate sees update → /recruitment/applications
```

---

## 🎯 **What's Built & Working:**

### **Backend (100% Complete):**
✅ HR availability CRUD endpoints
✅ Slot generation algorithm (30-day window)
✅ Conflict detection & filtering
✅ Candidate interview booking
✅ Automatic confirmation messages
✅ Multi-stage pipeline support
✅ Timeline progression
✅ KV storage integration

### **Frontend (100% Complete):**
✅ HR Availability Management UI
✅ Recurring schedule creation
✅ Interactive slot picker for candidates
✅ "Book Interview" button on applications
✅ Beautiful booking dialog
✅ Auto-refresh after booking
✅ Confirmation messages
✅ Role-based access control

---

## 📱 **Navigation Tips**

### **Switching Between Portals:**
- Each portal has its own header navigation
- Logo always returns to that portal's dashboard
- Logout from profile menu (top right)
- Re-login to access different portal

### **Universal Pages:**
- Home: `#/`
- Careers: `#/careers`
- Login: `#/login`
- Help: `#/help`

---

## 🆘 **Troubleshooting**

### **Can't access HR portal?**
Make sure you created an HR user with `createHRUser()` in console.

### **Can't see "Book Interview" button?**
1. Make sure HR has set availability (`/hr/availability`)
2. Application status must be "Submitted" or "In Review"
3. Interview must not already be scheduled

### **No time slots available?**
1. Check HR has added availability
2. Make sure days of week are selected
3. Verify time range is in the future

---

## 🎉 **You're All Set!**

The complete recruitment workflow is ready to use:
- ✅ Candidates can apply online
- ✅ HR can set their availability
- ✅ Candidates can self-book interviews
- ✅ Auto confirmations sent
- ✅ Multi-stage pipeline ready
- ✅ Full messaging system
- ✅ Document management
- ✅ Beautiful, professional UI

**Start testing now!** 🚀

---

**Need Help?**
- Check `/PORTAL_ACCESS_GUIDE.md` for detailed access info
- All routes are in `/App.tsx`
- Backend endpoints in `/supabase/functions/server/`
