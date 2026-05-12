# 🚪 Portal Access Guide

## Quick Access URLs

### 👔 HR Admin Self-Service Portal
**Base URL:** `#/hr/`

**Available Pages:**
- **Dashboard:** `#/hr/dashboard` - Overview, stats, and quick actions
- **Candidates:** `#/hr/candidates` - View and manage all candidates
- **Jobs:** `#/hr/jobs` - Create and manage job postings
- **Organization:** `#/hr/organization` - Manage teams and departments
- **Interviews:** `#/hr/interviews` - Schedule and manage interviews
- **🆕 Availability:** `#/hr/availability` - Set your interview availability
- **Employees:** `#/hr/employees` - View employee directory

**Access Requirements:**
- Must be logged in
- User must have `hr` or `superadmin` role

---

### 👤 Candidate/Recruitment Portal
**Base URL:** `#/recruitment/`

**Available Pages:**
- **Dashboard:** `#/recruitment/dashboard` - Overview of your applications and interviews
- **My Applications:** `#/recruitment/applications` - Track all job applications (🆕 with interview booking!)
- **Interview Schedule:** `#/recruitment/interviews` - View scheduled interviews
- **Documents:** `#/recruitment/documents` - Upload and manage your documents
- **Messages:** `#/recruitment/messages` - Communicate with recruiters

**Access Requirements:**
- Must be logged in
- User must have `candidate` role (auto-assigned on job application submission)

---

## 🔐 How to Access Each Portal

### **Method 1: Direct Login** (NEW ✨ - Separate Login Pages)

1. **For Candidates:**
   - Go to: `#/recruitment/login` (dedicated candidate login)
   - Sign in with your candidate account (created when you submitted a job application)
   - After login, you'll be redirected to: `#/recruitment/dashboard`

2. **For HR Staff:**
   - Go to: `#/hr/login` (dedicated HR login)
   - Sign in with your HR account
   - After login, you'll be redirected to: `#/hr/dashboard`

3. **For Healthcare Users (Patients/Doctors/Pharmacists):**
   - Go to: `#/login` (main healthcare login)
   - Sign in with your healthcare account
   - After login, you'll be redirected to: `#/dashboard` or home page

---

### **Method 2: Create Test Accounts**

#### **Create a Candidate Account:**
1. Go to `#/careers`
2. Click on any job posting
3. Click "Apply Now"
4. Fill out the application form (email, password, name, etc.)
5. Submit application
6. Check your email for verification link
7. You'll be redirected to `#/recruitment/login` (candidate login)
8. Login with your credentials
9. You're now in the Candidate Portal! 🎉

#### **Create an HR Account:**
HR accounts must be created by a superadmin using the console utility:

**Option A: Use Console Utility (Recommended)**
```javascript
// In browser console
await window.createHRUser('hr@mediloop.com', 'YourPassword123!', 'Jane Smith')
```

**Option B: Temporary Development Access**
- For testing, you can temporarily bypass role checks in the code

---

## 🎯 Quick Test Workflow

### **Test the Complete Flow:**

1. **Create Candidate Account:**
   ```
   #/careers → Select job → Apply → Create account
   ```

2. **Login as Candidate:**
   ```
   #/login → Enter credentials
   ```

3. **View Applications:**
   ```
   #/recruitment/applications
   ```

4. **Book Interview (if available):**
   - Click "Book Interview" button
   - Select time slot
   - Confirm booking

5. **Switch to HR View (if you have HR account):**
   ```
   #/hr/availability → Set availability
   #/hr/candidates → View candidates
   ```

---

## 🔧 For Development/Testing

### **Bypass Role Checks Temporarily:**

If you want to test HR features without proper role assignment, you can temporarily modify the role check in the pages:

**In any HR page (e.g., `/pages/HRAvailability.tsx`):**

Find this code:
```typescript
const roles = user?.roles || [];
if (!roles.includes('hr') && !roles.includes('superadmin')) {
  window.location.href = '#/';
  return;
}
```

Temporarily change to:
```typescript
// TEMPORARY: Allow all users for testing
// const roles = user?.roles || [];
// if (!roles.includes('hr') && !roles.includes('superadmin')) {
//   window.location.href = '#/';
//   return;
// }
```

**⚠️ Remember to uncomment after testing!**

---

## 📱 Navigation Between Portals

### **From Candidate Portal:**
- Header has links to all candidate pages
- Logo returns to home
- Profile menu for logout

### **From HR Portal:**
- Header has links to all HR pages
- Logo returns to HR dashboard
- Profile menu for logout

### **Universal Access:**
- Main website: `#/` (home)
- Login: `#/login`
- Careers page: `#/careers`
- User dashboard: `#/dashboard` (universal dashboard that redirects based on role)

---

## 🎨 Portal Features Summary

### **HR Portal Features:**
✅ Set interview availability (recurring schedules)
✅ View all candidates
✅ Manage job postings
✅ Send messages to candidates
✅ Track interviews
✅ Manage organization structure

### **Candidate Portal Features:**
✅ View application status with timeline
✅ **🆕 Self-book interview slots**
✅ View interview schedule
✅ Upload documents (CV, cover letter, etc.)
✅ Message with recruiters
✅ Track application progress

---

## 🚀 Next Steps

1. **Create your first candidate account** by applying to a job
2. **Login and explore** the recruitment portal
3. **For HR access**, you'll need to:
   - Create an HR user via backend/Supabase, OR
   - Temporarily bypass role checks for testing

Need help? The system is fully functional and ready to use! 🎉
