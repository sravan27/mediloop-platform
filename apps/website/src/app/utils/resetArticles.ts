import { projectId, publicAnonKey } from './supabase/info';

// Function to reset articles with new unique images
export async function resetArticles(): Promise<boolean> {
  try {
    console.log('🔄 Resetting articles with new unique images...');
    const response = await fetch(
      `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/articles/reset`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${publicAnonKey}`,
          'Content-Type': 'application/json'
        }
      }
    );
    
    const data = await response.json();
    if (data.success === true) {
      console.log('✅ Articles reset successfully! Reload the page to see unique images.');
      return true;
    } else {
      console.error('❌ Failed to reset articles:', data);
      return false;
    }
  } catch (error) {
    console.error('❌ Failed to reset articles:', error);
    return false;
  }
}

// Add this to the window object for easy access in browser console
if (typeof window !== 'undefined') {
  (window as any).resetArticles = resetArticles;
  console.log('💡 To reset articles with unique images, run: await window.resetArticles()');
}
