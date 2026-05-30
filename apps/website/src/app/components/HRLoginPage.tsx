import { getSupabaseClient } from "../utils/supabase/client";
import { getCareersLoginUrl } from "../../lib/publicAppUrls";

export default function HRLoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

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

      // Check if user has hr or superadmin role
      const userRoles = data.user?.user_metadata?.roles || [];
      if (!userRoles.includes('hr') && !userRoles.includes('superadmin')) {
        toast.error("Access denied. This portal is for HR staff only.");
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
        activeRole: 'hr',
        accessToken: data.session.access_token,
      }));

      toast.success("Welcome back! 🎉");
      navigate("/hr/dashboard");
    } catch (error) {
      console.error("Login error:", error);
      toast.error("An error occurred. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-gray-50 flex items-center justify-center p-4">
      <div className="w-full max-w-5xl">
        {/* Logo/Brand */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 mb-4">
            <div className="w-12 h-12 bg-gradient-to-br from-slate-700 to-slate-900 rounded-xl flex items-center justify-center">
              <Shield className="w-6 h-6 text-white" />
            </div>
            <h1 className="text-3xl text-gray-900">Mediloop HR</h1>
          </div>
          <p className="text-gray-600">Human Resources Portal</p>
        </div>

        <div className="grid lg:grid-cols-2 gap-8 items-start">
          {/* Left side - Info */}
          <div className="hidden lg:block space-y-6">
            <Card className="rounded-3xl border-slate-200 bg-gradient-to-br from-slate-50 to-gray-50 p-8">
              <div className="space-y-6">
                <div>
                  <div className="w-12 h-12 bg-slate-700 rounded-xl flex items-center justify-center mb-4">
                    <Users className="w-6 h-6 text-white" />
                  </div>
                  <h2 className="text-2xl text-gray-900 mb-2">HR Management Portal</h2>
                  <p className="text-gray-600">
                    Manage recruitment, candidate pipelines, interviews, and employee records all in one centralized system.
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 bg-slate-700 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5">
                      <CheckCircle2 className="w-4 h-4 text-white" />
                    </div>
                    <div>
                      <h3 className="text-gray-900 mb-1">Candidate Management</h3>
                      <p className="text-sm text-gray-600">Review applications, track progress, and manage candidate communications</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 bg-slate-700 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5">
                      <CheckCircle2 className="w-4 h-4 text-white" />
                    </div>
                    <div>
                      <h3 className="text-gray-900 mb-1">Job Posting Management</h3>
                      <p className="text-sm text-gray-600">Create, edit, and manage job listings across all departments</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 bg-slate-700 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5">
                      <CheckCircle2 className="w-4 h-4 text-white" />
                    </div>
                    <div>
                      <h3 className="text-gray-900 mb-1">Interview Scheduling</h3>
                      <p className="text-sm text-gray-600">Coordinate interviews, manage availability, and send invitations</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 bg-slate-700 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5">
                      <CheckCircle2 className="w-4 h-4 text-white" />
                    </div>
                    <div>
                      <h3 className="text-gray-900 mb-1">Employee Records</h3>
                      <p className="text-sm text-gray-600">Access and manage employee information and organizational structure</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 bg-slate-700 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5">
                      <CheckCircle2 className="w-4 h-4 text-white" />
                    </div>
                    <div>
                      <h3 className="text-gray-900 mb-1">Analytics & Reports</h3>
                      <p className="text-sm text-gray-600">Track recruitment metrics and generate insights</p>
                    </div>
                  </div>
                </div>
              </div>
            </Card>

            <Card className="rounded-3xl border-amber-200 bg-gradient-to-br from-amber-50 to-yellow-50 p-6">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 bg-amber-500 rounded-xl flex items-center justify-center flex-shrink-0">
                  <Shield className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="text-gray-900 mb-1">Restricted Access</h3>
                  <p className="text-sm text-gray-600">
                    This portal is restricted to authorized HR personnel only. All access is logged and monitored.
                  </p>
                </div>
              </div>
            </Card>
          </div>

          {/* Right side - Form */}
          <div className="w-full max-w-md mx-auto lg:mx-0">
            <Card className="rounded-3xl border-gray-200 shadow-xl p-8">
              <div className="mb-6">
                <div className="inline-flex items-center justify-center w-12 h-12 bg-gradient-to-br from-slate-700 to-slate-900 rounded-xl mb-4">
                  <Lock className="w-6 h-6 text-white" />
                </div>
                <h2 className="text-2xl text-gray-900 mb-2">HR Staff Sign In</h2>
                <p className="text-gray-600">Access the HR management system</p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="email">Work Email</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <Input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="pl-10 rounded-xl"
                      placeholder="hr@mediloop.com"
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
                    <input type="checkbox" className="rounded border-gray-300 text-slate-700 focus:ring-slate-500" />
                    <span className="text-gray-600">Remember me</span>
                  </label>
                  <a href="/hr/forgot-password" className="text-slate-700 hover:text-slate-900 hover:underline">
                    Forgot password?
                  </a>
                </div>

                <Button
                  type="submit"
                  className="w-full bg-gradient-to-r from-slate-700 to-slate-900 hover:from-slate-800 hover:to-black text-white rounded-xl py-6"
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
                <p className="text-sm text-gray-600">
                  Need HR access?{" "}
                  <button
                    onClick={() => navigate('/hr/register')}
                    className="text-slate-700 hover:text-slate-900 hover:underline"
                  >
                    Create HR Account
                  </button>
                </p>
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
                Not an HR staff member?{" "}
                <button
                  onClick={() => {
                    window.location.href = getCareersLoginUrl();
                  }}
                  className="text-teal-600 hover:underline"
                >
                  Candidate Login
                </button>
                {" or "}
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