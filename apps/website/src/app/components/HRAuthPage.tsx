import { toast } from "sonner";
import { getSupabaseClient } from "../utils/supabase/client";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { getCareersLoginUrl } from "../../lib/publicAppUrls";

const hrTeamImageUrl = "https://images.unsplash.com/photo-1559523182-a284c3fb7cff?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxwcm9mZXNzaW9uYWwlMjBociUyMHRlYW0lMjBvZmZpY2V8ZW58MXx8fHwxNzY1NjYyODU3fDA&ixlib=rb-4.1.0&q=80&w=1080";

export function HRAuthPage() {
  const navigate = useNavigate();
  const [isFlipped, setIsFlipped] = useState(false);
  
  // Login state
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [isLoginLoading, setIsLoginLoading] = useState(false);
  
  // Signup state
  const [signupName, setSignupName] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [signupConfirmPassword, setSignupConfirmPassword] = useState("");
  const [signupDepartment, setSignupDepartment] = useState("");
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [isSignupLoading, setIsSignupLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!loginEmail || !loginPassword) {
      toast.error("Please fill in all fields");
      return;
    }

    setIsLoginLoading(true);

    try {
      const supabase = await getSupabaseClient();
      
      const { data, error } = await supabase.auth.signInWithPassword({
        email: loginEmail,
        password: loginPassword,
      });

      if (error) {
        console.error('Login error:', error);
        toast.error("Invalid email or password. Please check your credentials.");
        setIsLoginLoading(false);
        return;
      }

      // Check if user has hr or superadmin role
      const userRoles = data.user?.user_metadata?.roles || [];
      if (!userRoles.includes('hr') && !userRoles.includes('superadmin')) {
        toast.error("Access denied. This portal is for HR staff only.");
        await supabase.auth.signOut();
        setIsLoginLoading(false);
        return;
      }

      // Store user session
      localStorage.setItem('mediloop_user', JSON.stringify({
        id: data.user.id,
        email: data.user.email,
        name: data.user.user_metadata?.name || loginEmail.split('@')[0],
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
      setIsLoginLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!signupName || !signupEmail || !signupPassword || !signupConfirmPassword) {
      toast.error("Please fill in all required fields");
      return;
    }

    if (signupPassword !== signupConfirmPassword) {
      toast.error("Passwords do not match");
      return;
    }

    if (signupPassword.length < 8) {
      toast.error("Password must be at least 8 characters long");
      return;
    }

    setIsSignupLoading(true);

    try {
      const supabase = await getSupabaseClient();
      
      // In a real app, this would go through an admin approval process
      // For now, we'll create the user with hr role
      const { data, error } = await supabase.auth.signUp({
        email: signupEmail,
        password: signupPassword,
        options: {
          data: {
            name: signupName,
            department: signupDepartment,
            roles: ['hr'], // HR role
          }
        }
      });

      if (error) {
        console.error('Signup error:', error);
        toast.error(error.message || "Failed to create account. Please try again.");
        setIsSignupLoading(false);
        return;
      }

      toast.success("HR account created successfully! Please check your email to verify your account.");
      
      // Flip back to login
      setTimeout(() => {
        setIsFlipped(false);
        setSignupName("");
        setSignupEmail("");
        setSignupPassword("");
        setSignupConfirmPassword("");
        setSignupDepartment("");
      }, 2000);
      
    } catch (error) {
      console.error("Signup error:", error);
      toast.error("An error occurred. Please try again.");
    } finally {
      setIsSignupLoading(false);
    }
  };

  const flipCard = () => {
    setIsFlipped(!isFlipped);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-gray-50 flex items-center justify-center p-4">
      <div className="w-full max-w-6xl">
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

        {/* Flip Card Container */}
        <div className="perspective-1000" style={{ perspective: '1000px' }}>
          <div 
            className="relative transition-transform duration-700 preserve-3d"
            style={{ 
              transformStyle: 'preserve-3d',
              transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)'
            }}
          >
            {/* FRONT SIDE - LOGIN */}
            <div 
              className="backface-hidden"
              style={{ 
                backfaceVisibility: 'hidden',
                WebkitBackfaceVisibility: 'hidden'
              }}
            >
              <div className="bg-white rounded-3xl shadow-2xl overflow-hidden">
                <div className="grid lg:grid-cols-[400px_1fr]">
                  {/* Left Side - Image */}
                  <div className="hidden lg:flex lg:flex-col bg-gradient-to-br from-teal-50/30 to-cyan-50/30 border-r border-gray-100">
                    <div className="overflow-hidden">
                      <img
                        src={hrTeamImageUrl}
                        alt="HR Team at Mediloop"
                        className="w-full h-auto object-cover"
                      />
                    </div>
                    <div className="p-6 flex-1">
                      <h3 className="text-lg text-gray-900 mb-3">HR Portal Features</h3>
                      <div className="space-y-2.5">
                        {[
                          "Manage recruitment and candidate pipelines",
                          "Schedule and coordinate interviews",
                          "Create and publish job postings",
                          "Track employee records and organization",
                          "Access analytics and recruitment reports",
                          "Streamlined communication tools"
                        ].map((benefit, index) => (
                          <div key={index} className="flex items-start gap-2">
                            <CheckCircle2 className="w-4 h-4 text-teal-600 flex-shrink-0 mt-0.5" />
                            <span className="text-sm text-gray-700">{benefit}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Right Side - Login Form */}
                  <div className="p-8 lg:p-12">
                    <div className="max-w-md mx-auto">
                      <div className="mb-8">
                        <div className="inline-flex items-center justify-center w-12 h-12 bg-gradient-to-br from-slate-700 to-slate-900 rounded-xl mb-4">
                          <Lock className="w-6 h-6 text-white" />
                        </div>
                        <h2 className="text-3xl text-gray-900 mb-2">HR Staff Sign In</h2>
                        <p className="text-gray-600">Access the HR management system</p>
                      </div>

                      <form onSubmit={handleLogin} className="space-y-6">
                        <div className="space-y-2">
                          <Label htmlFor="login-email">Work Email</Label>
                          <div className="relative">
                            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                            <Input
                              id="login-email"
                              type="email"
                              value={loginEmail}
                              onChange={(e) => setLoginEmail(e.target.value)}
                              className="pl-10 rounded-xl"
                              placeholder="hr@mediloop.com"
                              disabled={isLoginLoading}
                            />
                          </div>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="login-password">Password</Label>
                          <div className="relative">
                            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                            <Input
                              id="login-password"
                              type={showLoginPassword ? "text" : "password"}
                              value={loginPassword}
                              onChange={(e) => setLoginPassword(e.target.value)}
                              className="pl-10 pr-10 rounded-xl"
                              placeholder="Enter your password"
                              disabled={isLoginLoading}
                            />
                            <button
                              type="button"
                              onClick={() => setShowLoginPassword(!showLoginPassword)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                              disabled={isLoginLoading}
                            >
                              {showLoginPassword ? (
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
                          disabled={isLoginLoading}
                        >
                          {isLoginLoading ? (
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
                            onClick={flipCard}
                            className="text-slate-700 hover:text-slate-900 hover:underline font-medium"
                          >
                            Create HR Account
                          </button>
                        </p>
                      </div>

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
            </div>

            {/* BACK SIDE - SIGNUP */}
            <div 
              className="absolute top-0 left-0 w-full backface-hidden"
              style={{ 
                backfaceVisibility: 'hidden',
                WebkitBackfaceVisibility: 'hidden',
                transform: 'rotateY(180deg)'
              }}
            >
              <div className="bg-white rounded-3xl shadow-2xl overflow-hidden">
                <div className="grid lg:grid-cols-[400px_1fr]">
                  {/* Left Side - Image */}
                  <div className="hidden lg:flex lg:flex-col bg-gradient-to-br from-teal-50/30 to-cyan-50/30 border-r border-gray-100">
                    <div className="overflow-hidden">
                      <img
                        src={hrTeamImageUrl}
                        alt="Join HR Team at Mediloop"
                        className="w-full h-auto object-cover"
                      />
                    </div>
                    <div className="p-6 flex-1">
                      <h3 className="text-lg text-gray-900 mb-3">Join Our HR Team</h3>
                      <div className="space-y-2.5">
                        {[
                          "Comprehensive onboarding and training",
                          "Access to advanced HR tools and systems",
                          "Collaborative team environment",
                          "Professional development opportunities",
                          "Make an impact on company growth",
                          "Work with talented professionals"
                        ].map((benefit, index) => (
                          <div key={index} className="flex items-start gap-2">
                            <CheckCircle2 className="w-4 h-4 text-teal-600 flex-shrink-0 mt-0.5" />
                            <span className="text-sm text-gray-700">{benefit}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Right Side - Signup Form */}
                  <div className="p-8 lg:p-12">
                    <div className="max-w-md mx-auto">
                      <div className="mb-8">
                        <div className="inline-flex items-center justify-center w-12 h-12 bg-gradient-to-br from-slate-700 to-slate-900 rounded-xl mb-4">
                          <Users className="w-6 h-6 text-white" />
                        </div>
                        <h2 className="text-3xl text-gray-900 mb-2">Create HR Account</h2>
                        <p className="text-gray-600">Join the Mediloop HR team</p>
                      </div>

                      <form onSubmit={handleSignup} className="space-y-5">
                        <div className="space-y-2">
                          <Label htmlFor="signup-name">Full Name *</Label>
                          <div className="relative">
                            <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                            <Input
                              id="signup-name"
                              type="text"
                              value={signupName}
                              onChange={(e) => setSignupName(e.target.value)}
                              className="pl-10 rounded-xl"
                              placeholder="John Doe"
                              disabled={isSignupLoading}
                            />
                          </div>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="signup-email">Work Email *</Label>
                          <div className="relative">
                            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                            <Input
                              id="signup-email"
                              type="email"
                              value={signupEmail}
                              onChange={(e) => setSignupEmail(e.target.value)}
                              className="pl-10 rounded-xl"
                              placeholder="john@mediloop.com"
                              disabled={isSignupLoading}
                            />
                          </div>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="signup-department">Department (Optional)</Label>
                          <div className="relative">
                            <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                            <Input
                              id="signup-department"
                              type="text"
                              value={signupDepartment}
                              onChange={(e) => setSignupDepartment(e.target.value)}
                              className="pl-10 rounded-xl"
                              placeholder="Human Resources"
                              disabled={isSignupLoading}
                            />
                          </div>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="signup-password">Password *</Label>
                          <div className="relative">
                            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                            <Input
                              id="signup-password"
                              type={showSignupPassword ? "text" : "password"}
                              value={signupPassword}
                              onChange={(e) => setSignupPassword(e.target.value)}
                              className="pl-10 pr-10 rounded-xl"
                              placeholder="Min. 8 characters"
                              disabled={isSignupLoading}
                            />
                            <button
                              type="button"
                              onClick={() => setShowSignupPassword(!showSignupPassword)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                              disabled={isSignupLoading}
                            >
                              {showSignupPassword ? (
                                <EyeOff className="w-5 h-5" />
                              ) : (
                                <Eye className="w-5 h-5" />
                              )}
                            </button>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="signup-confirm-password">Confirm Password *</Label>
                          <div className="relative">
                            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                            <Input
                              id="signup-confirm-password"
                              type={showSignupPassword ? "text" : "password"}
                              value={signupConfirmPassword}
                              onChange={(e) => setSignupConfirmPassword(e.target.value)}
                              className="pl-10 rounded-xl"
                              placeholder="Re-enter password"
                              disabled={isSignupLoading}
                            />
                          </div>
                        </div>

                        <Button
                          type="submit"
                          className="w-full bg-gradient-to-r from-slate-700 to-slate-900 hover:from-slate-800 hover:to-black text-white rounded-xl py-6"
                          disabled={isSignupLoading}
                        >
                          {isSignupLoading ? (
                            <>
                              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                              Creating account...
                            </>
                          ) : (
                            <>
                              Create HR Account
                              <ArrowRight className="w-5 h-5 ml-2" />
                            </>
                          )}
                        </Button>
                      </form>

                      <div className="mt-6 pt-6 border-t border-gray-200 text-center">
                        <p className="text-sm text-gray-600">
                          Already have an account?{" "}
                          <button
                            onClick={flipCard}
                            className="text-slate-700 hover:text-slate-900 hover:underline font-medium"
                          >
                            Sign In
                          </button>
                        </p>
                      </div>

                      <div className="mt-6 text-center">
                        <button
                          onClick={() => navigate('/')}
                          className="text-sm text-gray-600 hover:text-gray-900 transition-colors"
                        >
                          ← Back to Mediloop Home
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}