# Supabase Email Template Setup Instructions

## Step 1: Access Supabase Dashboard

1. Go to your Supabase project dashboard: https://app.supabase.com
2. Select your Mediloop project

## Step 2: Navigate to Email Templates

1. Click on **Authentication** in the left sidebar
2. Click on **Email Templates**
3. Find the **Confirm signup** template

## Step 3: Configure the Email Template

### HTML Template
1. Click on the **Confirm signup** template
2. Replace the existing HTML content with the content from `verification-email.html`
3. Make sure to keep the Supabase variables intact:
   - `{{ .Email }}` - User's email address
   - `{{ .ConfirmationURL }}` - Verification link

### Plain Text Template (Fallback)
1. Some email clients don't support HTML
2. Add the content from `verification-email.txt` as the plain text version
3. This ensures all users can read the email

## Step 4: Configure Email Settings

### Option A: Use Supabase's Built-in Email Service (Quick Start)
1. Go to **Settings** → **Auth** in Supabase
2. Scroll to **Email Auth**
3. Make sure **Enable email confirmations** is turned ON
4. Supabase will send emails from their default service

**Limitations:**
- Emails may land in spam
- Limited customization
- Supabase branding in sender

### Option B: Use Custom SMTP (Recommended for Production)
1. Go to **Settings** → **Auth** → **SMTP Settings**
2. Configure your email service provider:

**Example with Gmail:**
```
Host: smtp.gmail.com
Port: 587
Username: your-email@gmail.com
Password: your-app-password
Sender email: noreply@mediloop.com
Sender name: Mediloop
```

**Recommended Services:**
- **SendGrid** - Free tier: 100 emails/day
- **Mailgun** - Free tier: 5,000 emails/month
- **Amazon SES** - Very cheap, $0.10 per 1,000 emails
- **Postmark** - Great deliverability, $10/month for 10,000 emails

## Step 5: Test the Email

1. Create a test account through your job application form
2. Check if you receive the verification email
3. Verify the styling looks correct
4. Test the verification link works

## Step 6: Customize (Optional)

You can customize the email template further:

### Change Colors
- Find `#0d9488` (teal) and `#06b6d4` (cyan) in the HTML
- Replace with your preferred brand colors

### Update Copy
- Modify the text to match your tone
- Add more details about the application process
- Include your company logo

### Add Logo
Add this before the "Welcome to Mediloop!" heading:
```html
<img src="https://your-domain.com/mediloop-logo.png" 
     alt="Mediloop Logo" 
     width="120" 
     style="margin-bottom: 24px;">
```

## Step 7: Monitor Deliverability

1. Check **Authentication** → **Logs** in Supabase to see email delivery status
2. Monitor spam reports
3. Consider setting up SPF, DKIM, and DMARC records for better deliverability

## Troubleshooting

### Emails Not Sending
- Check Supabase logs for errors
- Verify SMTP credentials if using custom SMTP
- Check email confirmation is enabled in Auth settings

### Emails Going to Spam
- Use a custom SMTP provider with good reputation
- Set up SPF, DKIM, and DMARC DNS records
- Avoid spam trigger words in subject/content
- Use a verified domain email address

### Variables Not Working
- Make sure you're using the exact variable syntax: `{{ .VariableName }}`
- Don't modify the variable names
- Keep spaces inside the curly braces

## Important Supabase Variables

Available in email templates:
- `{{ .Email }}` - The user's email address
- `{{ .ConfirmationURL }}` - Email verification link
- `{{ .Token }}` - Confirmation token (if you need to build custom URL)
- `{{ .TokenHash }}` - Token hash
- `{{ .SiteURL }}` - Your site URL from Supabase settings

## Next Steps

After setting this up, you may want to:
1. ✅ Create similar templates for password reset emails
2. ✅ Create welcome email after verification
3. ✅ Create application status update emails
4. ✅ Set up email analytics to track open/click rates

---

Need help? Check Supabase docs: https://supabase.com/docs/guides/auth/auth-email-templates
