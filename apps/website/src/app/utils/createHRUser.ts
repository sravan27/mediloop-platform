/**
 * HR User Creation Utility
 * 
 * This utility helps create HR users with the proper role assignment.
 * 
 * USAGE IN BROWSER CONSOLE:
 * 
 * 1. Open browser console (F12)
 * 2. Run: createHRUser('hr@mediloop.com', 'password123', 'HR Manager')
 * 3. Login at #/login with those credentials
 * 4. Access HR portal at #/hr/dashboard
 */

import { projectId, publicAnonKey } from './supabase/info';

export async function createHRUser(email: string, password: string, name: string) {
  try {
    console.log('Creating HR user:', email);

    // Use local Supabase URL when in development
    const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    const baseUrl = isLocal 
      ? 'http://localhost:54321'
      : `https://${projectId}.supabase.co`;
    
    // Local: function is 'server' but routes still have /make-server-0d065801/ prefix
    // Production: function is 'make-server-0d065801'
    const functionPath = isLocal 
      ? '/functions/v1/server/make-server-0d065801' 
      : '/functions/v1/make-server-0d065801';

    const response = await fetch(
      `${baseUrl}${functionPath}/create-hr-user`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${publicAnonKey}`
        },
        body: JSON.stringify({
          email,
          password,
          name,
          role: 'hr'
        })
      }
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to create HR user');
    }

    const result = await response.json();
    console.log('✅ HR user created successfully!');
    console.log('Email:', email);
    console.log('Password:', password);
    console.log('Login at: #/login');
    console.log('Access HR Portal at: #/hr/dashboard');
    
    return result;
  } catch (error) {
    console.error('❌ Error creating HR user:', error);
    throw error;
  }
}

// Make it available globally for console access
if (typeof window !== 'undefined') {
  (window as any).createHRUser = createHRUser;
  console.log('💡 HR User Creation Utility loaded!');
  console.log('Usage: createHRUser("hr@mediloop.com", "password123", "HR Manager")');
}