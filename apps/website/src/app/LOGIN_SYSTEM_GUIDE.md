# 🔐 Multi-Portal Login System Guide

## Overview

Mediloop now has **three separate login pages** for the three different portals:

```
┌─────────────────────────────────────────────────────────────┐
│                      MEDILOOP PLATFORM                       │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  🏥 Healthcare Login        👔 HR Login      💼 Candidate   │
│     /login                    /hr/login        /recruitment/login │
│                                                              │
│  • Patients                   • HR Staff        • Job Applicants │
│  • Doctors                    • Superadmin                  │
│  • Pharmacists                                              │
└─────────────────────────────────────────────────────────────┘
```

---

## 1. Healthcare Login (`/login`)

**Purpose:** Main login for healthcare users

**Users:**
- ✅ Patients (default role)
- ✅ Doctors (can also access patient features)
- ✅ Pharmacists (can also access patient features)

**Routes:**
- `/login` - Healthcare login page
- `/signup` - Healthcare signup page

**After Login:**
- Redirects to `/dashboard` or home page
- Access to healthcare features:
  - Book consultations
  - Manage prescriptions
  - Pharmacy delivery
  - Chronic care management
  - Wearables integration

**Design:**
- Teal-cyan gradient (matches Mediloop brand)
- Medical/healthcare imagery
- Friendly, patient-focused messaging

---

## 2. Recruitment/Candidate Login (`/recruitment/login`)

**Purpose:** Self-service portal for job applicants

**Users:**
- ✅ Candidates (people who applied for jobs)

**Routes:**
- `/recruitment/login` - Candidate login page
- No signup page (accounts created during job application)

**Account Creation Flow:**
1. User visits `/careers` (public page)
2. User clicks "Apply" on a job posting
3. User fills out multi-step application form
4. At final step, user creates account with password
5. Account is created with `candidate` role
6. User receives verification email
7. User redirects to `/recruitment/login`

**After Login:**
- Redirects to `/recruitment/dashboard`
- Access to candidate features:
  - Track application status
  - Schedule interviews
  - Upload/manage documents
  - Message HR team
  - View interview schedule

**Design:**
- Teal-cyan gradient (consistent with Mediloop)
- Briefcase icons and career-focused imagery
- Professional, recruitment-focused messaging

---

## 3. HR Login (`/hr/login`)

**Purpose:** Internal portal for HR staff

**Users:**
- ✅ HR staff (requires `hr` role)
- ✅ Superadmin (requires `superadmin` role)

**Routes:**
- `/hr/login` - HR login page
- No signup page (HR accounts created by superadmin)

**Account Creation:**
- HR accounts must be created manually by superadmin
- Use the console utility: `window.createHRUser(email, password, name)`
- Example:
  ```javascript
  await window.createHRUser('hr@mediloop.com', 'securePassword123', 'Jane Smith')
  ```

**After Login:**
- Redirects to `/hr/dashboard`
- Access to HR features:
  - Manage candidates
  - Create/edit job postings
  - Schedule interviews
  - Review applications
  - Manage employees
  - Access analytics

**Design:**
- Slate/gray gradient (professional, corporate)
- Shield icons and security-focused imagery
- Restricted access messaging

---

## User Flows

### Flow 1: Job Applicant Journey
```
1. Visit /careers (public)
2. Click "Apply Now" on job posting
3. Fill out application form (7 steps)
4. Create account at final step
5. Submit application
6. See success modal with "Go to Login" button
7. Redirect to /recruitment/login
8. Verify email (check inbox)
9. Login with credentials
10. Access /recruitment/dashboard
```

### Flow 2: HR Staff Journey
```
1. Superadmin creates HR account via console
2. HR staff receives credentials
3. Visit /hr/login directly
4. Login with work email + password
5. Access /hr/dashboard
6. Manage recruitment process
```

### Flow 3: Healthcare User Journey
```
1. Visit / (Mediloop home page)
2. Click "Sign Up" in header
3. Fill out signup form (/signup)
4. Select role: Patient/Doctor/Pharmacist
5. Submit and verify email
6. Login at /login
7. Access healthcare features
```

---

## Authentication & Authorization

### Role-Based Access Control

Each login page validates the user's role:

**Healthcare Login:**
```typescript
if (!roles.includes('patient') && !roles.includes('doctor') && !roles.includes('pharmacist')) {
  // Reject login
}
```

**Recruitment Login:**
```typescript
if (!roles.includes('candidate')) {
  toast.error("This login is for job applicants only");
  // Reject login
}
```

**HR Login:**
```typescript
if (!roles.includes('hr') && !roles.includes('superadmin')) {
  toast.error("Access denied. This portal is for HR staff only");
  // Reject login
}
```

### Multi-Role Rules

- ✅ Doctor can also be a Patient
- ✅ Pharmacist can also be a Patient
- ❌ Doctor CANNOT be a Pharmacist (mutually exclusive)
- ❌ Pharmacist CANNOT be a Doctor (mutually exclusive)
- ✅ Candidate role is separate from healthcare roles

---

## Technical Implementation

### Login Page Components

1. **`/components/LoginPage.tsx`** - Healthcare login (existing)
2. **`/components/RecruitmentLoginPage.tsx`** - Candidate login (NEW ✨)
3. **`/components/HRLoginPage.tsx`** - HR login (NEW ✨)

### Routes in App.tsx

```typescript
// Healthcare
<Route path="/login" element={<AuthPage initialMode="login" />} />
<Route path="/signup" element={<AuthPage initialMode="signup" />} />

// Recruitment
<Route path="/recruitment/login" element={<RecruitmentLoginPage />} />
<Route path="/recruitment/dashboard" element={<RecruitmentDashboard />} />
// ... other recruitment routes

// HR
<Route path="/hr/login" element={<HRLoginPage />} />
<Route path="/hr/dashboard" element={<HRDashboard />} />
// ... other HR routes
```

### Authentication Flow

All three login pages use **Supabase Auth**:

```typescript
const supabase = createClient(supabaseUrl, publicAnonKey);

const { data, error } = await supabase.auth.signInWithPassword({
  email,
  password,
});

// Validate roles
const userRoles = data.user?.user_metadata?.roles || [];

// Store session
localStorage.setItem('mediloop_user', JSON.stringify({
  id: data.user.id,
  email: data.user.email,
  name: data.user.user_metadata?.name,
  roles: userRoles,
  activeRole: 'candidate', // or 'patient', 'hr'
  accessToken: data.session.access_token,
}));
```

---

## Navigation Between Logins

Each login page has links to other login types:

### Healthcare Login
- Link to: Recruitment Login (for job applicants)
- Link to: Back to Home

### Recruitment Login
- Link to: Healthcare Login (for patients)
- Link to: Back to Home
- Link to: Browse Jobs (if no account)

### HR Login
- Link to: Healthcare Login (for patients)
- Link to: Recruitment Login (for candidates)
- Link to: Back to Home

---

## Benefits of Separate Logins

### ✅ Clear Separation of Concerns
- Healthcare users don't see recruitment features
- Job applicants have dedicated portal
- HR staff have secure internal system

### ✅ Better UX
- Contextual messaging per portal
- Custom branding per user type
- No confusion about "which system am I in?"

### ✅ Security
- Role validation at login
- Separate entry points
- Clear access control

### ✅ Scalability
- Easy to add more portals
- Independent deployment possible
- Can customize per portal

---

## Testing

### Test Healthcare Login
1. Visit `http://localhost:3000/#/login`
2. Use patient/doctor/pharmacist credentials
3. Should redirect to healthcare dashboard

### Test Recruitment Login
1. Visit `http://localhost:3000/#/recruitment/login`
2. Use candidate credentials (created via job application)
3. Should redirect to `/recruitment/dashboard`

### Test HR Login
1. Visit `http://localhost:3000/#/hr/login`
2. Use HR staff credentials
3. Should redirect to `/hr/dashboard`

### Create Test HR User
```javascript
// In browser console
await window.createHRUser('hr@mediloop.com', 'TestPassword123!', 'Test HR User')
```

---

## Future Enhancements

### Potential Improvements
- [ ] Password reset flow for each portal
- [ ] SSO integration (Google, Microsoft)
- [ ] Two-factor authentication
- [ ] Session timeout per portal
- [ ] Audit logs for HR login
- [ ] Magic link login for candidates

---

## Summary

| Portal | Route | Users | Signup | Features |
|--------|-------|-------|--------|----------|
| **Healthcare** | `/login` | Patients, Doctors, Pharmacists | `/signup` | Consultations, Prescriptions, Delivery |
| **Recruitment** | `/recruitment/login` | Candidates | Via job application | Track applications, Interviews, Documents |
| **HR** | `/hr/login` | HR Staff, Superadmin | Admin-created | Manage candidates, Jobs, Employees |

---

**Questions?** Contact the development team or check the codebase documentation.

🎉 **The multi-portal login system is now live!**
