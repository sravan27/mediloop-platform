import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Eye, EyeOff, Lock, Mail, ArrowRight, Sparkles, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "./AuthContext";
import { projectId, publicAnonKey } from "../utils/supabase/client";
import loginImage from "figma:asset/2011b486c26a794c45bc6d7d903a8efd0d9cc205.png";

export default function LoginPage() {
  const navigate = useNavigate();
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [showResetHelper, setShowResetHelper] = useState(false);

  // Check if user exists
  const checkUserExists = async (email: string) => {
    try {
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
        return data.exists;
      }
      return false;
    } catch (error) {
      console.error('Error checking user:', error);
      return false;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!email || !password) {
      toast.error("Please fill in all fields");
      return;
    }

    setIsLoading(true);
    setShowResetHelper(false);

    try {
      const response = await signIn(email, password);
      
      if (response.ok) {
        toast.success("Welcome back! 🎉");
        
        // Check if user came from job application
        const fromJobApplication = localStorage.getItem('mediloop_post_login_action');
        
        if (fromJobApplication === 'candidate_portal') {
          localStorage.removeItem('mediloop_post_login_action');
          navigate("/recruitment/dashboard");
        } else {
          navigate("/");
        }
      } else {
        // Check if user exists
        const userExists = await checkUserExists(email);
        
        if (!userExists) {
          toast.error("No account found with this email. Did you apply for a job? Check your email for the password you set.");
        } else {
          toast.error("Incorrect password. Please try again or reset your password.");
          setShowResetHelper(true);
        }
      }
    } catch (error) {
      console.error("Login error:", error);
      
      // Check if user exists to give better error message
      const userExists = await checkUserExists(email);
      
      if (!userExists) {
        toast.error("No account found. Please sign up or apply for a job first.");
      } else {
        toast.error("Incorrect password. Try again or reset your password.");
        setShowResetHelper(true);
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-50 via-white to-blue-50 flex items-center justify-center p-4">
      <div className="w-full max-w-6xl grid lg:grid-cols-2 gap-8 items-center">
        {/* Left side - Image */}
        <div className="hidden lg:block">
          <img 
            src={loginImage}
            alt="Healthcare Professional"
            className="w-full h-auto rounded-3xl shadow-2xl"
          />
        </div>

        {/* Right side - Form */}
        <div className="w-full max-w-md mx-auto">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-teal-500 to-cyan-500 rounded-2xl mb-4">
              <Lock className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-4xl text-gray-900 mb-2">Welcome Back</h1>
            <p className="text-gray-600">Sign in to your Mediloop account</p>
          </div>

          <Card className="rounded-3xl border-gray-200 shadow-xl p-8">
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
              <p className="text-sm text-gray-600">
                Don't have an account?{" "}
                <button
                  onClick={() => navigate("/signup")}
                  className="text-teal-600 hover:text-teal-700 hover:underline font-medium"
                >
                  Create an account
                </button>
              </p>
            </div>
          </Card>

          <div className="mt-6 text-center">
            <button
              onClick={() => navigate("/")}
              className="text-sm text-gray-600 hover:text-gray-900 transition-colors"
            >
              ← Back to Home
            </button>
          </div>

          {/* Info Card */}
          <Card className="mt-6 rounded-3xl border-blue-200 bg-gradient-to-br from-blue-50 to-cyan-50 p-6">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 bg-blue-500 rounded-xl flex items-center justify-center flex-shrink-0">
                <Sparkles className="w-5 h-5 text-white" />
              </div>
              <div>
                <h3 className="text-sm text-gray-900 mb-1">Just Applied?</h3>
                <p className="text-sm text-gray-600">
                  Check your email for a verification link to activate your account before signing in.
                </p>
              </div>
            </div>
          </Card>

          {/* Reset Helper Card */}
          {showResetHelper && (
            <Card className="mt-6 rounded-3xl border-red-200 bg-gradient-to-br from-red-50 to-orange-50 p-6">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 bg-red-500 rounded-xl flex items-center justify-center flex-shrink-0">
                  <AlertCircle className="w-5 h-5 text-white" />
                </div>
                <div className="flex-1">
                  <h3 className="text-sm text-gray-900 mb-2">Having Trouble Signing In?</h3>
                  <p className="text-sm text-gray-600 mb-3">
                    If you've forgotten your password or need help with your account:
                  </p>
                  <div className="flex flex-col gap-2">
                    <a 
                      href="#/forgot-password" 
                      className="inline-flex items-center gap-2 text-sm text-teal-600 hover:text-teal-700 hover:underline font-medium"
                    >
                      🔑 Reset your password
                    </a>
                    <a 
                      href="#/debug/auth-test" 
                      className="inline-flex items-center gap-2 text-sm text-orange-600 hover:text-orange-700 hover:underline font-medium"
                    >
                      🔧 Open Debug Tool (Advanced)
                    </a>
                  </div>
                </div>
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}