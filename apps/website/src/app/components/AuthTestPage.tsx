import { projectId, publicAnonKey } from '../utils/supabase/client';
import { getSupabaseClient } from '../utils/supabase/client';
import { toast } from 'sonner@2.0.3';
import { AlertCircle, CheckCircle, Info } from 'lucide-react';

export default function AuthTestPage() {
  const [testEmail, setTestEmail] = useState('test@mediloop.com');
  const [testPassword, setTestPassword] = useState('password123');
  const [logs, setLogs] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const addLog = (message: string) => {
    setLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] ${message}`]);
    console.log(message);
  };

  const clearLogs = () => {
    setLogs([]);
  };

  // Test 1: Check if backend is accessible
  const testBackendConnection = async () => {
    setLoading(true);
    clearLogs();
    addLog('🔍 Testing backend connection...');

    try {
      const response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-0d065801/health`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${publicAnonKey}`
        }
      });

      if (response.ok) {
        addLog('✅ Backend is accessible');
        const data = await response.json();
        addLog(`📝 Response: ${JSON.stringify(data)}`);
        toast.success('Backend connected!');
      } else {
        addLog(`❌ Backend responded with status: ${response.status}`);
        toast.error('Backend connection issue');
      }
    } catch (error) {
      addLog(`❌ Backend connection error: ${error.message}`);
      toast.error('Backend connection failed');
    } finally {
      setLoading(false);
    }
  };

  // Test 2: Check if user exists in Supabase Auth
  const testUserExists = async () => {
    setLoading(true);
    clearLogs();
    addLog(`🔍 Checking if user exists: ${testEmail}`);

    try {
      const response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-0d065801/debug/check-user`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${publicAnonKey}`
        },
        body: JSON.stringify({ email: testEmail })
      });

      if (response.ok) {
        const data = await response.json();
        
        if (data.exists) {
          addLog('✅ User exists in Supabase Auth!');
          addLog(`📝 User ID: ${data.id}`);
          addLog(`📝 Email: ${data.email}`);
          addLog(`📝 Roles: ${JSON.stringify(data.roles)}`);
          addLog(`📝 Email Confirmed: ${data.email_confirmed_at ? 'YES' : 'NO'}`);
          addLog(`📝 Created: ${data.created_at}`);
          toast.success('User found!');
        } else {
          addLog('❌ User does NOT exist in Supabase Auth');
          addLog('💡 You need to create this user first');
          toast.error('User not found');
        }
      } else {
        addLog(`❌ Error checking user: ${response.status}`);
        const error = await response.json();
        addLog(`📝 Error: ${JSON.stringify(error)}`);
        toast.error('Error checking user');
      }
    } catch (error) {
      addLog(`❌ Error: ${error.message}`);
      toast.error('Request failed');
    } finally {
      setLoading(false);
    }
  };

  // Test 3: Create a test user
  const createTestUser = async () => {
    setLoading(true);
    clearLogs();
    addLog(`🔧 Creating test user: ${testEmail}`);

    try {
      const supabase = getSupabaseClient();
      
      // First, try to sign up
      const { data, error } = await supabase.auth.signUp({
        email: testEmail,
        password: testPassword,
        options: {
          data: {
            name: 'Test User',
            roles: ['patient'],
            activeRole: 'patient'
          }
        }
      });

      if (error) {
        addLog(`❌ Signup error: ${error.message}`);
        
        if (error.message.includes('already registered')) {
          addLog('💡 User already exists! Try signing in instead.');
          toast.error('User already exists');
        } else {
          toast.error('Signup failed');
        }
      } else {
        addLog('✅ User created successfully!');
        addLog(`📝 User ID: ${data.user?.id}`);
        addLog(`📝 Email: ${data.user?.email}`);
        addLog('⚠️ Note: Email confirmation is DISABLED (email_confirm: true)');
        addLog('💡 You can now try to sign in with this user');
        toast.success('User created!');
      }
    } catch (error) {
      addLog(`❌ Error: ${error.message}`);
      toast.error('Request failed');
    } finally {
      setLoading(false);
    }
  };

  // Test 4: Try to sign in
  const testSignIn = async () => {
    setLoading(true);
    clearLogs();
    addLog(`🔐 Attempting sign in: ${testEmail}`);

    try {
      const supabase = getSupabaseClient();
      
      const { data, error } = await supabase.auth.signInWithPassword({
        email: testEmail,
        password: testPassword
      });

      if (error) {
        addLog(`❌ Sign in error: ${error.message}`);
        addLog(`📝 Error code: ${error.status}`);
        
        if (error.message.includes('Invalid login credentials')) {
          addLog('💡 This means:');
          addLog('   1. User does not exist, OR');
          addLog('   2. Password is incorrect');
          addLog('💡 Try "Check User Exists" first');
        }
        
        toast.error('Sign in failed');
      } else {
        addLog('✅ Sign in successful!');
        addLog(`📝 User ID: ${data.user?.id}`);
        addLog(`📝 Email: ${data.user?.email}`);
        addLog(`📝 Access Token: ${data.session?.access_token?.substring(0, 20)}...`);
        addLog(`📝 User Metadata: ${JSON.stringify(data.user?.user_metadata)}`);
        toast.success('Sign in successful!');
      }
    } catch (error) {
      addLog(`❌ Error: ${error.message}`);
      toast.error('Request failed');
    } finally {
      setLoading(false);
    }
  };

  // Test 5: Reset password
  const resetTestPassword = async () => {
    setLoading(true);
    clearLogs();
    addLog(`🔧 Resetting password for: ${testEmail}`);

    try {
      const response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-0d065801/debug/reset-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${publicAnonKey}`
        },
        body: JSON.stringify({ 
          email: testEmail,
          newPassword: testPassword
        })
      });

      if (response.ok) {
        addLog('✅ Password reset successfully!');
        addLog(`💡 You can now sign in with password: ${testPassword}`);
        toast.success('Password reset!');
      } else {
        const error = await response.json();
        addLog(`❌ Error: ${error.error}`);
        toast.error('Reset failed');
      }
    } catch (error) {
      addLog(`❌ Error: ${error.message}`);
      toast.error('Request failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-50 via-white to-blue-50 p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl text-gray-900 mb-2">🔧 Authentication Test Tool</h1>
          <p className="text-gray-600">
            Comprehensive tool to test and debug Supabase authentication
          </p>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          {/* Left Column: Test Inputs */}
          <div className="space-y-6">
            {/* Test Credentials */}
            <Card className="p-6">
              <h2 className="text-2xl text-gray-900 mb-4">Test Credentials</h2>
              <div className="space-y-4">
                <div>
                  <Label htmlFor="test-email">Email</Label>
                  <Input
                    id="test-email"
                    type="email"
                    value={testEmail}
                    onChange={(e) => setTestEmail(e.target.value)}
                    placeholder="test@mediloop.com"
                  />
                </div>
                <div>
                  <Label htmlFor="test-password">Password</Label>
                  <Input
                    id="test-password"
                    type="text"
                    value={testPassword}
                    onChange={(e) => setTestPassword(e.target.value)}
                    placeholder="password123"
                  />
                </div>
              </div>
            </Card>

            {/* Test Actions */}
            <Card className="p-6">
              <h2 className="text-2xl text-gray-900 mb-4">Test Actions</h2>
              <div className="space-y-3">
                <Button
                  onClick={testBackendConnection}
                  disabled={loading}
                  className="w-full justify-start"
                  variant="outline"
                >
                  1️⃣ Test Backend Connection
                </Button>
                
                <Button
                  onClick={testUserExists}
                  disabled={loading}
                  className="w-full justify-start"
                  variant="outline"
                >
                  2️⃣ Check if User Exists
                </Button>
                
                <Button
                  onClick={createTestUser}
                  disabled={loading}
                  className="w-full justify-start bg-gradient-to-r from-green-600 to-emerald-600 text-white hover:from-green-700 hover:to-emerald-700"
                >
                  3️⃣ Create Test User
                </Button>
                
                <Button
                  onClick={testSignIn}
                  disabled={loading}
                  className="w-full justify-start bg-gradient-to-r from-teal-600 to-cyan-600 text-white hover:from-teal-700 hover:to-cyan-700"
                >
                  4️⃣ Test Sign In
                </Button>
                
                <Button
                  onClick={resetTestPassword}
                  disabled={loading}
                  className="w-full justify-start bg-gradient-to-r from-orange-600 to-red-600 text-white hover:from-orange-700 hover:to-red-700"
                >
                  5️⃣ Reset Password
                </Button>
              </div>
            </Card>

            {/* Quick Info */}
            <Card className="p-6 bg-gradient-to-br from-blue-50 to-cyan-50">
              <div className="flex items-start gap-3">
                <Info className="w-6 h-6 text-blue-600 flex-shrink-0 mt-1" />
                <div>
                  <h3 className="text-lg text-gray-900 mb-2">How to use this tool:</h3>
                  <ol className="text-sm text-gray-700 space-y-1 list-decimal list-inside">
                    <li>Enter your email and password</li>
                    <li>Run tests in order (1 → 2 → 3 → 4)</li>
                    <li>Check the logs for detailed info</li>
                    <li>If sign in fails, use "Reset Password"</li>
                  </ol>
                </div>
              </div>
            </Card>
          </div>

          {/* Right Column: Logs */}
          <div>
            <Card className="p-6 h-full">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-2xl text-gray-900">Test Logs</h2>
                <Button
                  onClick={clearLogs}
                  variant="ghost"
                  size="sm"
                >
                  Clear
                </Button>
              </div>
              
              <div className="bg-gray-900 rounded-xl p-4 h-[calc(100vh-300px)] overflow-y-auto">
                {logs.length === 0 ? (
                  <p className="text-gray-500 text-sm">
                    Run a test to see logs...
                  </p>
                ) : (
                  <div className="space-y-1 font-mono text-xs">
                    {logs.map((log, index) => (
                      <div
                        key={index}
                        className={`${
                          log.includes('✅') ? 'text-green-400' :
                          log.includes('❌') ? 'text-red-400' :
                          log.includes('💡') ? 'text-yellow-400' :
                          log.includes('📝') ? 'text-blue-400' :
                          log.includes('⚠️') ? 'text-orange-400' :
                          'text-gray-300'
                        }`}
                      >
                        {log}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          </div>
        </div>

        {/* Bottom Navigation */}
        <div className="mt-8 text-center">
          <a
            href="#/login"
            className="text-teal-600 hover:text-teal-700 hover:underline text-sm"
          >
            ← Back to Login
          </a>
        </div>
      </div>
    </div>
  );
}