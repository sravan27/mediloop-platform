# ⚠️ IMPORTANT: Seed the Database Before Testing

## Current Status

✅ Jobs migration is **COMPLETE**
❌ Database is **EMPTY** (no jobs seeded yet)

## What This Means

Right now, if you visit `/#/careers`, you'll see:
- "Loading jobs..." briefly
- Then "No positions found"

This is **NORMAL** and **EXPECTED** because the database doesn't have any jobs yet!

## How to Fix

### Option 1: Use the Admin Seed Page (Recommended)

1. Navigate to: `http://localhost:3000/#/admin/seed-jobs`
2. Click the "Seed Jobs to Database" button
3. Wait for success message: "✅ Successfully seeded 10 jobs"
4. Navigate to `/#/careers` to see the jobs!

### Option 2: Seed Programmatically

If you want to seed jobs through code or have custom jobs:

```typescript
import { seedJobs } from './utils/seedJobs';

// Call this function once
await seedJobs();
```

## What Gets Seeded

The seed utility adds **10 comprehensive jobs**:

1. Senior Full Stack Developer
2. Product Manager - Patient Experience
3. Medical Partnership Manager
4. UX/UI Designer
5. Customer Success Manager
6. Data Scientist - Healthcare AI
7. Pharmacy Operations Specialist
8. DevOps Engineer
9. Marketing Manager - Digital Health
10. Compliance & Regulatory Specialist

Each job includes:
- Full description and about role text
- Responsibilities (8-10 items)
- Requirements (8-10 items)
- Nice to have skills (5-7 items)
- Benefits (10-12 items)
- Hiring process steps (4-5 steps)
- Team information
- Salary range
- Location, department, type, etc.

## Verification Steps

After seeding:

1. **Check Careers Page**
   - Go to `/#/careers`
   - You should see 10 jobs listed
   - Search should work
   - Filters should work

2. **Check Job Details**
   - Click on any job
   - All sections should display properly
   - Apply button should work

3. **Check Application Page**
   - Click "Apply Now"
   - Job title should appear in header
   - Form should load

## Database Storage

Jobs are stored in the `kv_store` table with keys like:
```
jobs:1 → { id: "1", title: "Senior Full Stack Developer", ... }
jobs:2 → { id: "2", title: "Product Manager...", ... }
...
jobs:10 → { id: "10", title: "Compliance & Regulatory...", ... }
```

## Troubleshooting

### Issue: "Failed to seed jobs"
**Solution**: Check your Supabase connection:
- Make sure SUPABASE_URL is set
- Make sure SUPABASE_ANON_KEY is set
- Check browser console for detailed error

### Issue: Jobs appear then disappear
**Solution**: This usually means:
- Jobs were seeded successfully
- But the status filter is excluding them
- Check that seeded jobs have `status: "active"`

### Issue: Can't access admin seed page
**Solution**: 
- Make sure you're navigating to the full URL with hash
- Example: `http://localhost:3000/#/admin/seed-jobs`
- Not: `http://localhost:3000/admin/seed-jobs`

## After Seeding

Once the database is seeded, you can:

1. **Test the full careers flow**:
   - Browse jobs → View details → Apply
   
2. **Test search and filters**:
   - Search by keyword
   - Filter by specialty (Engineering, Product, Design, etc.)
   - Filter by location (Luxembourg, Paris, Remote)

3. **Build HR admin features** (future):
   - Add new jobs through UI
   - Edit existing jobs
   - Pause/close/reactivate jobs
   - View application analytics

## Ready to Proceed?

1. Visit `http://localhost:3000/#/admin/seed-jobs`
2. Click "Seed Jobs to Database"
3. Wait for success message
4. Test the careers page!

🎉 That's it! Your jobs database is ready to go!
