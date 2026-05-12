import { Card } from './ui/card';
import { Button } from './ui/button';
import { useNavigate } from 'react-router-dom';
import { Database, Users, Table, Key, FileText, Shield, ArrowRight, CheckCircle, XCircle, HelpCircle } from 'lucide-react';

export default function DatabaseArchitecturePage() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-50 via-white to-blue-50 p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="text-center mb-12">
          <div className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-br from-teal-500 to-cyan-500 rounded-3xl mb-6">
            <Database className="w-10 h-10 text-white" />
          </div>
          <h1 className="text-4xl text-gray-900 mb-4">Database Architecture Explained</h1>
          <p className="text-xl text-gray-600">
            Understanding where your data is stored in Mediloop
          </p>
        </div>

        {/* Main Architecture */}
        <div className="grid md:grid-cols-3 gap-6 mb-8">
          {/* Supabase Auth */}
          <Card className="p-6 border-2 border-purple-200 bg-gradient-to-br from-purple-50 to-pink-50">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 bg-purple-500 rounded-xl flex items-center justify-center">
                <Shield className="w-6 h-6 text-white" />
              </div>
              <div>
                <h2 className="text-xl text-gray-900">Supabase Auth</h2>
                <p className="text-sm text-gray-600">User Accounts</p>
              </div>
            </div>

            <div className="space-y-3 mb-4">
              <div className="flex items-start gap-2">
                <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm text-gray-900">Email & Password</p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm text-gray-900">User metadata (roles)</p>
                </div>
              </div>
            </div>

            <div className="bg-purple-100 rounded-xl p-4 mb-4">
              <p className="text-xs text-gray-900 mb-2">📍 Where to find:</p>
              <p className="text-sm text-gray-700">
                Dashboard → <strong>Authentication → Users</strong>
              </p>
            </div>

            <div className="bg-white rounded-xl p-3 font-mono text-xs">
              <code className="text-purple-700">
                supabase.auth.admin.createUser()
              </code>
            </div>
          </Card>

          {/* KV Store */}
          <Card className="p-6 border-2 border-orange-200 bg-gradient-to-br from-orange-50 to-amber-50">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 bg-orange-500 rounded-xl flex items-center justify-center">
                <Key className="w-6 h-6 text-white" />
              </div>
              <div>
                <h2 className="text-xl text-gray-900">KV Store</h2>
                <p className="text-sm text-gray-600">User Profiles & Docs</p>
              </div>
            </div>

            <div className="space-y-3 mb-4">
              <div className="flex items-start gap-2">
                <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm text-gray-900">User profiles</p>
                  <code className="text-xs bg-orange-100 px-1 rounded">user:${'{userId}'}:profile</code>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm text-gray-900">Documents/CVs</p>
                  <code className="text-xs bg-orange-100 px-1 rounded">document:user:${'{userId}'}</code>
                </div>
              </div>
            </div>

            <div className="bg-orange-100 rounded-xl p-4 mb-4">
              <p className="text-xs text-gray-900 mb-2">📍 Where to find:</p>
              <p className="text-sm text-gray-700">
                Table Editor → <strong>kv_store_0d065801</strong>
              </p>
            </div>

            <div className="bg-white rounded-xl p-3 font-mono text-xs">
              <code className="text-orange-700">
                kv.set('user:$id:profile', data)
              </code>
            </div>
          </Card>

          {/* PostgreSQL */}
          <Card className="p-6 border-2 border-blue-200 bg-gradient-to-br from-blue-50 to-cyan-50">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 bg-blue-500 rounded-xl flex items-center justify-center">
                <Table className="w-6 h-6 text-white" />
              </div>
              <div>
                <h2 className="text-xl text-gray-900">PostgreSQL</h2>
                <p className="text-sm text-gray-600">Application Data</p>
              </div>
            </div>

            <div className="space-y-3 mb-4">
              <div className="flex items-start gap-2">
                <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm text-gray-900"><code className="bg-blue-100 px-1 rounded">job_applications</code></p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm text-gray-900"><code className="bg-blue-100 px-1 rounded">jobs</code></p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm text-gray-900"><code className="bg-blue-100 px-1 rounded">interviews</code></p>
                </div>
              </div>
            </div>

            <div className="bg-blue-100 rounded-xl p-4 mb-4">
              <p className="text-xs text-gray-900 mb-2">📍 Where to find:</p>
              <p className="text-sm text-gray-700">
                Dashboard → <strong>Table Editor</strong>
              </p>
            </div>

            <div className="bg-white rounded-xl p-3 font-mono text-xs">
              <code className="text-blue-700">
                supabase.from('job_applications')
              </code>
            </div>
          </Card>
        </div>

        {/* Important Notice */}
        <Card className="p-6 mb-8 bg-gradient-to-br from-green-50 to-teal-50 border-2 border-green-300">
          <div className="flex gap-4">
            <div className="flex-shrink-0">
              <CheckCircle className="w-8 h-8 text-green-600" />
            </div>
            <div>
              <h2 className="text-xl text-gray-900 mb-3">✅ MIGRATION COMPLETE: Users Now in PostgreSQL!</h2>
              <p className="text-sm text-gray-700 mb-3">
                User profiles have been <strong>migrated from KV Store to PostgreSQL</strong>. New schema includes:
              </p>
              <div className="space-y-2">
                <div className="flex items-start gap-2">
                  <div className="w-6 h-6 bg-green-500 rounded flex items-center justify-center flex-shrink-0">
                    <span className="text-white text-xs">✓</span>
                  </div>
                  <p className="text-sm text-gray-700">
                    <strong>`users` table:</strong> Email, full_name, roles[], active_role, phone, metadata
                  </p>
                </div>
                <div className="flex items-start gap-2">
                  <div className="w-6 h-6 bg-green-500 rounded flex items-center justify-center flex-shrink-0">
                    <span className="text-white text-xs">✓</span>
                  </div>
                  <p className="text-sm text-gray-700">
                    <strong>`candidates` table:</strong> user_id (FK), resume_url, linkedin_url, total_applications, status
                  </p>
                </div>
                <div className="flex items-start gap-2">
                  <div className="w-6 h-6 bg-orange-500 rounded flex items-center justify-center flex-shrink-0">
                    <span className="text-white text-xs">⚠</span>
                  </div>
                  <p className="text-sm text-gray-700">
                    <strong>IMPORTANT:</strong> You must run the SQL schema in Supabase Dashboard! See <code className="bg-white px-2 py-1 rounded">/MIGRATION_INSTRUCTIONS.md</code>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </Card>

        {/* How It Works */}
        <Card className="p-6 mb-8 bg-gradient-to-br from-green-50 to-teal-50 border-2 border-green-200">
          <h2 className="text-2xl text-gray-900 mb-6 flex items-center gap-2">
            <ArrowRight className="w-6 h-6 text-green-600" />
            How Job Application REALLY Works
          </h2>

          <div className="space-y-4">
            {/* Step 1 */}
            <div className="flex gap-4">
              <div className="flex-shrink-0 w-8 h-8 bg-purple-500 text-white rounded-full flex items-center justify-center text-sm">
                1
              </div>
              <div className="flex-1">
                <h3 className="text-sm text-gray-900 mb-1">Create Auth User (Supabase Auth)</h3>
                <div className="bg-white rounded-lg p-3">
                  <code className="text-xs text-purple-700">
                    supabase.auth.admin.createUser(&#123; email, password, user_metadata &#125;)
                  </code>
                </div>
                <p className="text-xs text-gray-600 mt-1">
                  → Stored in <strong>Supabase Auth</strong> (NOT a table - it's the auth system!)
                </p>
              </div>
            </div>

            {/* Step 2 */}
            <div className="flex gap-4">
              <div className="flex-shrink-0 w-8 h-8 bg-orange-500 text-white rounded-full flex items-center justify-center text-sm">
                2
              </div>
              <div className="flex-1">
                <h3 className="text-sm text-gray-900 mb-1">Store User Profile (KV Store)</h3>
                <div className="bg-white rounded-lg p-3">
                  <code className="text-xs text-orange-700">
                    kv.set('user:$&#123;userId&#125;:profile', &#123; name, roles, profiles &#125;)
                  </code>
                </div>
                <p className="text-xs text-gray-600 mt-1">
                  → Stored in <strong>kv_store_0d065801 table</strong> with key "user:$&#123;userId&#125;:profile"
                </p>
              </div>
            </div>

            {/* Step 3 */}
            <div className="flex gap-4">
              <div className="flex-shrink-0 w-8 h-8 bg-blue-500 text-white rounded-full flex items-center justify-center text-sm">
                3
              </div>
              <div className="flex-1">
                <h3 className="text-sm text-gray-900 mb-1">Create Application (PostgreSQL)</h3>
                <div className="bg-white rounded-lg p-3">
                  <code className="text-xs text-blue-700">
                    INSERT INTO job_applications (applicant_id, job_id, ...) VALUES (...)
                  </code>
                </div>
                <p className="text-xs text-gray-600 mt-1">
                  → Stored in <strong>job_applications table</strong> in PostgreSQL
                </p>
              </div>
            </div>

            {/* Step 4 */}
            <div className="flex gap-4">
              <div className="flex-shrink-0 w-8 h-8 bg-green-500 text-white rounded-full flex items-center justify-center text-sm">
                4
              </div>
              <div className="flex-1">
                <h3 className="text-sm text-gray-900 mb-1">Upload Resume (KV Store)</h3>
                <div className="bg-white rounded-lg p-3">
                  <code className="text-xs text-green-700">
                    kv.set('document:user:$&#123;userId&#125;:$&#123;docId&#125;', &#123; url, name &#125;)
                  </code>
                </div>
                <p className="text-xs text-gray-600 mt-1">
                  → Stored in <strong>kv_store_0d065801 table</strong> with key "document:user:..."
                </p>
              </div>
            </div>
          </div>
        </Card>

        {/* Common Questions */}
        <Card className="p-6 mb-8">
          <h2 className="text-2xl text-gray-900 mb-6 flex items-center gap-2">
            <HelpCircle className="w-6 h-6 text-orange-600" />
            Common Questions
          </h2>

          <div className="space-y-4">
            <div className="border-l-4 border-red-500 pl-4">
              <p className="text-sm text-gray-900 mb-1">
                <strong>Q: Is there a "candidates" table in PostgreSQL?</strong>
              </p>
              <p className="text-sm text-gray-600">
                A: <strong>NO!</strong> There is no candidates table. Candidate profiles are stored in the <strong>KV Store</strong> (kv_store_0d065801 table) with key pattern: <code className="bg-gray-100 px-1 rounded">user:$&#123;userId&#125;:profile</code>
              </p>
            </div>

            <div className="border-l-4 border-orange-500 pl-4">
              <p className="text-sm text-gray-900 mb-1">
                <strong>Q: Why can't I see users in Table Editor?</strong>
              </p>
              <p className="text-sm text-gray-600">
                A: User accounts are in <strong>Supabase Auth</strong> (not a table). Go to Dashboard → Authentication → Users. User profiles are in <strong>KV Store</strong> (Table Editor → kv_store_0d065801).
              </p>
            </div>

            <div className="border-l-4 border-blue-500 pl-4">
              <p className="text-sm text-gray-900 mb-1">
                <strong>Q: Where is candidate data stored?</strong>
              </p>
              <p className="text-sm text-gray-600">
                A: Split across 3 places: <strong>Supabase Auth</strong> (email/password), <strong>KV Store</strong> (profile with name, roles, etc.), and <strong>PostgreSQL</strong> (job applications)
              </p>
            </div>

            <div className="border-l-4 border-green-500 pl-4">
              <p className="text-sm text-gray-900 mb-1">
                <strong>Q: What tables SHOULD exist in PostgreSQL?</strong>
              </p>
              <p className="text-sm text-gray-600 mb-2">
                A: Check your Table Editor for these:
              </p>
              <ul className="text-xs text-gray-600 space-y-1 ml-4">
                <li>• <code className="bg-gray-100 px-1 rounded">kv_store_0d065801</code> (KV storage)</li>
                <li>• <code className="bg-gray-100 px-1 rounded">job_applications</code> (applications)</li>
                <li>• <code className="bg-gray-100 px-1 rounded">jobs</code> (job postings)</li>
                <li>• <code className="bg-gray-100 px-1 rounded">interview_schedules</code> (interviews)</li>
                <li>• <code className="bg-gray-100 px-1 rounded">candidate_messages</code> (messages)</li>
                <li>• <code className="bg-gray-100 px-1 rounded">application_timeline</code> (progress)</li>
              </ul>
            </div>

            <div className="border-l-4 border-purple-500 pl-4">
              <p className="text-sm text-gray-900 mb-1">
                <strong>Q: How do I query candidate data?</strong>
              </p>
              <p className="text-sm text-gray-600 mb-2">
                A: You need to access THREE different systems:
              </p>
              <div className="bg-gray-50 rounded p-3 font-mono text-xs space-y-2">
                <div>
                  <div className="text-purple-700">// 1. Get auth user (Supabase Auth)</div>
                  <div className="text-gray-700">const &#123; data: user &#125; = await supabase.auth.getUser()</div>
                </div>
                <div>
                  <div className="text-orange-700 mt-2">// 2. Get profile from KV Store</div>
                  <div className="text-gray-700">const profile = await kv.get(`user:$&#123;user.id&#125;:profile`)</div>
                </div>
                <div>
                  <div className="text-blue-700 mt-2">// 3. Get applications from PostgreSQL</div>
                  <div className="text-gray-700">const apps = await query('SELECT * FROM job_applications WHERE applicant_id = $1')</div>
                </div>
              </div>
            </div>
          </div>
        </Card>

        {/* Quick Actions */}
        <Card className="p-6 bg-gradient-to-br from-orange-50 to-red-50 border-2 border-orange-200">
          <h2 className="text-xl text-gray-900 mb-4">🔍 Verify Your Database</h2>
          
          <div className="grid sm:grid-cols-2 gap-3">
            <Button
              onClick={() => navigate('/debug/auth-test')}
              className="bg-gradient-to-r from-orange-600 to-red-600 text-white hover:from-orange-700 hover:to-red-700"
            >
              Run Auth Test Tool
            </Button>
            
            <Button
              onClick={() => navigate('/test-db')}
              variant="outline"
            >
              Test Database Connection
            </Button>
            
            <Button
              onClick={() => window.open('https://supabase.com/dashboard', '_blank')}
              variant="outline"
            >
              Open Supabase Dashboard
            </Button>
            
            <Button
              onClick={() => navigate('/debug/auth')}
              variant="outline"
            >
              Debug Dashboard
            </Button>
          </div>

          <div className="mt-4 p-4 bg-yellow-100 rounded-xl">
            <p className="text-sm text-gray-900">
              💡 <strong>Recommended:</strong> Go to <code className="bg-white px-2 py-1 rounded">#/debug/auth-test</code> and create a test user to see exactly where data is stored!
            </p>
          </div>
        </Card>

        {/* Back Button */}
        <div className="mt-8 text-center">
          <Button
            onClick={() => navigate('/')}
            variant="ghost"
          >
            ← Back to Home
          </Button>
        </div>
      </div>
    </div>
  );
}