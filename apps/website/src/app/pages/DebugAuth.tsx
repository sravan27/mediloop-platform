import { useState } from 'react';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { projectId, publicAnonKey } from '../utils/supabase/info';
import { toast } from 'sonner@2.0.3';

export default function DebugAuth() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [userInfo, setUserInfo] = useState<any>(null);

  const checkUser = async () => {
    setLoading(true);
    try {
      // Try to list all users (this won't work with anon key, but we can try to sign in)
      const response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-0d065801/debug/check-user`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${publicAnonKey}`
        },
        body: JSON.stringify({ email })
      });

      if (response.ok) {
        const data = await response.json();
        setUserInfo(data);
        toast.success('User found!');
      } else {
        toast.error('User not found or error occurred');
        setUserInfo(null);
      }
    } catch (error) {
      console.error('Error checking user:', error);
      toast.error('Error checking user');
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async () => {
    if (!email || !newPassword) {
      toast.error('Please enter email and new password');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-0d065801/debug/reset-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${publicAnonKey}`
        },
        body: JSON.stringify({ email, newPassword })
      });

      if (response.ok) {
        toast.success('Password reset successfully!');
      } else {
        const error = await response.json();
        toast.error(`Error: ${error.error || 'Failed to reset password'}`);
      }
    } catch (error) {
      console.error('Error resetting password:', error);
      toast.error('Error resetting password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-50 via-white to-blue-50 p-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl text-gray-900 mb-6">Authentication Debug Tool</h1>
        
        <div className="grid gap-6">
          {/* Check User */}
          <Card className="p-6">
            <h2 className="text-xl mb-4">Check if User Exists</h2>
            <div className="space-y-4">
              <div>
                <Label htmlFor="check-email">Email</Label>
                <Input
                  id="check-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="user@example.com"
                />
              </div>
              <Button onClick={checkUser} disabled={loading}>
                {loading ? 'Checking...' : 'Check User'}
              </Button>
              
              {userInfo && (
                <div className="mt-4 p-4 bg-gray-50 rounded-lg">
                  <pre className="text-sm overflow-auto">
                    {JSON.stringify(userInfo, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </Card>

          {/* Reset Password */}
          <Card className="p-6">
            <h2 className="text-xl mb-4">Reset Password</h2>
            <div className="space-y-4">
              <div>
                <Label htmlFor="reset-email">Email</Label>
                <Input
                  id="reset-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="user@example.com"
                />
              </div>
              <div>
                <Label htmlFor="new-password">New Password</Label>
                <Input
                  id="new-password"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                />
              </div>
              <Button onClick={resetPassword} disabled={loading}>
                {loading ? 'Resetting...' : 'Reset Password'}
              </Button>
            </div>
          </Card>

          {/* Local Storage Info */}
          <Card className="p-6">
            <h2 className="text-xl mb-4">LocalStorage Debug</h2>
            <div className="space-y-2">
              <p className="text-sm text-gray-600">
                Post login action: {localStorage.getItem('mediloop_post_login_action') || 'None'}
              </p>
              <p className="text-sm text-gray-600">
                Stored user: {localStorage.getItem('mediloop_user') ? 'Yes' : 'No'}
              </p>
              {localStorage.getItem('mediloop_user') && (
                <div className="mt-2 p-3 bg-gray-50 rounded text-xs overflow-auto">
                  <pre>{localStorage.getItem('mediloop_user')}</pre>
                </div>
              )}
              <Button 
                variant="outline" 
                size="sm"
                onClick={() => {
                  localStorage.clear();
                  toast.success('LocalStorage cleared');
                  window.location.reload();
                }}
              >
                Clear LocalStorage
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
