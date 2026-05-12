import { Card } from './ui/card';
import { Button } from './ui/button';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle, HelpCircle, XCircle } from 'lucide-react';

export default function LoginTroubleshoot() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-50 via-white to-blue-50 p-8">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="text-center mb-12">
          <div className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-br from-red-500 to-orange-500 rounded-3xl mb-6">
            <HelpCircle className="w-10 h-10 text-white" />
          </div>
          <h1 className="text-4xl text-gray-900 mb-4">Login Troubleshooting Guide</h1>
          <p className="text-xl text-gray-600">
            Can't sign in? Let's fix that! 🔧
          </p>
        </div>

        {/* Common Issues */}
        <div className="space-y-6">
          {/* Issue 1: Invalid Credentials */}
          <Card className="p-6 border-red-200">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 bg-red-100 rounded-xl flex items-center justify-center flex-shrink-0">
                <XCircle className="w-6 h-6 text-red-600" />
              </div>
              <div className="flex-1">
                <h2 className="text-xl text-gray-900 mb-2">❌ "Invalid login credentials"</h2>
                <p className="text-gray-700 mb-4">
                  This error means one of two things:
                </p>
                <ul className="space-y-2 text-gray-700 ml-4">
                  <li className="flex items-start gap-2">
                    <span className="text-teal-600">•</span>
                    <span><strong>No account exists</strong> with this email</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-teal-600">•</span>
                    <span><strong>Wrong password</strong> entered</span>
                  </li>
                </ul>
                
                <div className="mt-4 p-4 bg-yellow-50 rounded-xl">
                  <h3 className="text-sm text-gray-900 mb-2">💡 Solutions:</h3>
                  <div className="space-y-2">
                    <Button
                      onClick={() => navigate('/debug/auth-test')}
                      variant="outline"
                      size="sm"
                      className="w-full justify-start"
                    >
                      1️⃣ Check if your account exists (Debug Tool)
                    </Button>
                    <Button
                      onClick={() => navigate('/forgot-password')}
                      variant="outline"
                      size="sm"
                      className="w-full justify-start"
                    >
                      2️⃣ Reset your password
                    </Button>
                    <Button
                      onClick={() => navigate('/signup')}
                      variant="outline"
                      size="sm"
                      className="w-full justify-start"
                    >
                      3️⃣ Create a new account
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </Card>

          {/* Issue 2: Job Applicants */}
          <Card className="p-6 border-blue-200">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 bg-blue-100 rounded-xl flex items-center justify-center flex-shrink-0">
                <AlertCircle className="w-6 h-6 text-blue-600" />
              </div>
              <div className="flex-1">
                <h2 className="text-xl text-gray-900 mb-2">👔 Applied for a Job?</h2>
                <p className="text-gray-700 mb-4">
                  When you apply for a job, your account is automatically created. Here's what happens:
                </p>
                <ol className="space-y-2 text-gray-700 ml-4 list-decimal">
                  <li>You fill out the job application form</li>
                  <li>You set a password during the application</li>
                  <li>Your account is created with role: <code className="bg-gray-100 px-2 py-1 rounded">candidate</code></li>
                  <li>You can sign in immediately with that email and password</li>
                </ol>
                
                <div className="mt-4 p-4 bg-green-50 rounded-xl">
                  <h3 className="text-sm text-gray-900 mb-2">✅ What to do:</h3>
                  <p className="text-sm text-gray-700 mb-3">
                    Use the <strong>exact email and password</strong> you entered in the job application form.
                  </p>
                  <p className="text-sm text-gray-700">
                    If you forgot the password, use the <a href="#/forgot-password" className="text-teal-600 hover:underline">Password Reset</a> tool.
                  </p>
                </div>
              </div>
            </div>
          </Card>

          {/* Issue 3: First Time Users */}
          <Card className="p-6 border-teal-200">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 bg-teal-100 rounded-xl flex items-center justify-center flex-shrink-0">
                <CheckCircle className="w-6 h-6 text-teal-600" />
              </div>
              <div className="flex-1">
                <h2 className="text-xl text-gray-900 mb-2">🆕 First Time User?</h2>
                <p className="text-gray-700 mb-4">
                  If this is your first time using Mediloop, you need to create an account first.
                </p>
                
                <div className="mt-4 space-y-3">
                  <Button
                    onClick={() => navigate('/signup')}
                    className="w-full bg-gradient-to-r from-teal-600 to-cyan-600 text-white hover:from-teal-700 hover:to-cyan-700"
                  >
                    Create Your Account →
                  </Button>
                  <Button
                    onClick={() => navigate('/careers')}
                    variant="outline"
                    className="w-full"
                  >
                    Or Browse Job Openings →
                  </Button>
                </div>
              </div>
            </div>
          </Card>

          {/* Debug Tools */}
          <Card className="p-6 bg-gradient-to-br from-orange-50 to-red-50 border-orange-200">
            <h2 className="text-xl text-gray-900 mb-4">🔧 Advanced Troubleshooting</h2>
            <p className="text-gray-700 mb-4">
              Still having issues? Use our debug tools to diagnose the problem:
            </p>
            
            <div className="grid gap-3">
              <Button
                onClick={() => navigate('/debug/auth-test')}
                variant="outline"
                className="justify-start"
              >
                🔍 Authentication Test Tool
                <span className="ml-auto text-xs text-gray-500">Full diagnostic</span>
              </Button>
              <Button
                onClick={() => navigate('/debug/auth')}
                variant="outline"
                className="justify-start"
              >
                🛠️ Debug Dashboard
                <span className="ml-auto text-xs text-gray-500">Check & reset users</span>
              </Button>
            </div>
          </Card>
        </div>

        {/* Bottom Navigation */}
        <div className="mt-12 text-center space-y-4">
          <Button
            onClick={() => navigate('/login')}
            className="bg-gradient-to-r from-teal-600 to-cyan-600 text-white hover:from-teal-700 hover:to-cyan-700"
          >
            ← Back to Login
          </Button>
          
          <p className="text-sm text-gray-600">
            Need more help? <a href="#/contact" className="text-teal-600 hover:underline">Contact Support</a>
          </p>
        </div>
      </div>
    </div>
  );
}
