import { toast } from "sonner";
import { getSupabaseClient } from "../utils/supabase/client";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { 
  Briefcase, 
  CheckCircle2, 
  Lock, 
  Mail, 
  Eye, 
  EyeOff, 
  ArrowRight 
} from "lucide-react";
import { getCareersHomeUrl } from "../../lib/publicAppUrls";

export default function RecruitmentLoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Check if user just applied for a job (for welcome message)
  const [justApplied, setJustApplied] = useState(false);
  useEffect(() => {
    const postLoginAction = localStorage.getItem('mediloop_post_login_action');
    if (postLoginAction === 'candidate_portal') {
      setJustApplied(true);
      localStorage.removeItem('mediloop_post_login_action');
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!email || !password) {
      toast.error("Please fill in all fields");
      return;
    }

    setIsLoading(true);

    try {
      const supabase = await getSupabaseClient();
      
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        console.error('Login error:', error);
        toast.error("Invalid email or password. Please check your credentials.");
        setIsLoading(false);
        return;
      }

      // Check if user has candidate role
      const userRoles = data.user?.user_metadata?.roles || [];
      if (!userRoles.includes('candidate')) {
        toast.error("This login is for job applicants only. Please use the main login for healthcare services.");
        await supabase.auth.signOut();
        setIsLoading(false);
        return;
      }

      // Store user session
      localStorage.setItem('mediloop_user', JSON.stringify({
        id: data.user.id,
        email: data.user.email,
        name: data.user.user_metadata?.name || email.split('@')[0],
        roles: userRoles,
        activeRole: 'candidate',
        accessToken: data.session.access_token,
      }));

      toast.success("Welcome back! 🎉");
      navigate("/recruitment/dashboard");
    } catch (error) {
      console.error("Login error:", error);
      toast.error("An error occurred. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-50 via-white to-blue-50 flex items-center justify-center p-4">
      <div className="w-full max-w-5xl">
        {/* Logo/Brand */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 mb-4">
            <div className="w-12 h-12 bg-gradient-to-br from-teal-500 to-cyan-500 rounded-xl flex items-center justify-center">
              <Briefcase className="w-6 h-6 text-white" />
            </div>
            <h1 className="text-3xl text-gray-900">Mediloop Careers</h1>
          </div>
          <p className="text-gray-600">Candidate Portal Login</p>
        </div>

        <div className="grid lg:grid-cols-2 gap-8 items-start">
          {/* Left side - Info */}
          <div className="hidden lg:block space-y-6">
            <Card className="rounded-3xl border-teal-200 bg-gradient-to-br from-teal-50 to-cyan-50 p-8">
              <div className="space-y-6">
                <div>
                  <div className="w-12 h-12 bg-teal-500 rounded-xl flex items-center justify-center mb-4">
                    <CheckCircle2 className="w-6 h-6 text-white" />
                  </div>
                  <h2 className="text-2xl text-gray-900 mb-2">Welcome to Your Candidate Portal</h2>
                  <p className="text-gray-600">
                    Track your applications, schedule interviews, and manage your recruitment journey all in one place.
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 bg-teal-500 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5">
                      <CheckCircle2 className="w-4 h-4 text-white" />
                    </div>
                    <div>
                      <h3 className="text-gray-900 mb-1">Track Applications</h3>
                      <p className="text-sm text-gray-600">View the status of all your job applications in real-time</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 bg-teal-500 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5">
                      <CheckCircle2 className="w-4 h-4 text-white" />
                    </div>
                    <div>
                      <h3 className="text-gray-900 mb-1">Schedule Interviews</h3>
                      <p className="text-sm text-gray-600">Book interview slots and receive calendar invites</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 bg-teal-500 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5">
                      <CheckCircle2 className="w-4 h-4 text-white" />
                    </div>
                    <div>
                      <h3 className="text-gray-900 mb-1">Message HR</h3>
                      <p className="text-sm text-gray-600">Communicate directly with our recruitment team</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 bg-teal-500 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5">
                      <CheckCircle2 className="w-4 h-4 text-white" />
                    </div>
                    <div>
                      <h3 className="text-gray-900 mb-1">Manage Documents</h3>
                      <p className="text-sm text-gray-600">Upload and update your resume, certifications, and more</p>
                    </div>
                  </div>
                </div>
              </div>
            </Card>

            {justApplied && (
              <Card className="rounded-3xl border-blue-200 bg-gradient-to-br from-blue-50 to-cyan-50 p-6">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 bg-blue-500 rounded-xl flex items-center justify-center flex-shrink-0">
                    <Mail className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h3 className="text-gray-900 mb-1">Check Your Email</h3>
                    <p className="text-sm text-gray-600">
                      We've sent a verification link to your email. Please verify your account before signing in.
                    </p>
                  </div>
                </div>
              </Card>
            )}
          </div>

          {/* Right side - Form */}
          <div className="w-full max-w-md mx-auto lg:mx-0">
            <Card className="rounded-3xl border-gray-200 shadow-xl p-8">
              <div className="mb-6">
                <div className="inline-flex items-center justify-center w-12 h-12 bg-gradient-to-br from-teal-500 to-cyan-500 rounded-xl mb-4">
                  <Lock className="w-6 h-6 text-white" />
                </div>
                <h2 className="text-2xl text-gray-900 mb-2">Sign In to Your Account</h2>
                <p className="text-gray-600">Access your candidate portal</p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <Input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="pl-10 rounded-xl"
                      placeholder="your@email.com"
                      disabled={isLoading}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pl-10 pr-10 rounded-xl"
                      placeholder="Enter your password"
                      disabled={isLoading}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                      disabled={isLoading}
                    >
                      {showPassword ? (
                        <EyeOff className="w-5 h-5" />
                      ) : (
                        <Eye className="w-5 h-5" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-sm">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" className="rounded border-gray-300 text-teal-600 focus:ring-teal-500" />
                    <span className="text-gray-600">Remember me</span>
                  </label>
                  <a href="/forgot-password" className="text-teal-600 hover:text-teal-700 hover:underline">
                    Forgot password?
                  </a>
                </div>

                <Button
                  type="submit"
                  className="w-full bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white rounded-xl py-6"
                  disabled={isLoading}
                >
                  {isLoading ? (
                    <>
                      <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                      Signing in...
                    </>
                  ) : (
                    <>
                      Sign In
                      <ArrowRight className="w-5 h-5 ml-2" />
                    </>
                  )}
                </Button>
              </form>

              <div className="mt-6 pt-6 border-t border-gray-200 text-center">
                <p className="text-sm text-gray-600 mb-3">
                  Don't have an account?
                </p>
                <Button
                  onClick={() => {
                    window.location.href = getCareersHomeUrl();
                  }}
                  variant="outline"
                  className="w-full rounded-xl border-teal-600 text-teal-600 hover:bg-teal-50"
                >
                  Browse Open Positions
                </Button>
              </div>
            </Card>

            <div className="mt-6 text-center space-y-3">
              <button
                onClick={() => navigate('/')}
                className="text-sm text-gray-600 hover:text-gray-900 transition-colors block w-full"
              >
                ← Back to Mediloop Home
              </button>
              <div className="text-xs text-gray-500">
                Looking for healthcare services?{" "}
                <button
                  onClick={() => navigate('/login')}
                  className="text-teal-600 hover:underline"
                >
                  Patient Login
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}