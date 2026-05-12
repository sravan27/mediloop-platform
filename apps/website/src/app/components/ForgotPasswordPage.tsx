import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Lock, Mail, ArrowRight, KeyRound, CheckCircle } from "lucide-react";
import { toast } from "sonner";
import { projectId, publicAnonKey } from "../utils/supabase/info";
import loginImage from "figma:asset/2011b486c26a794c45bc6d7d903a8efd0d9cc205.png";

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isCheckingUser, setIsCheckingUser] = useState(false);
  const [userExists, setUserExists] = useState<boolean | null>(null);
  const [resetSuccess, setResetSuccess] = useState(false);

  const checkUserExists = async () => {
    if (!email) {
      toast.error("Please enter your email address");
      return;
    }

    setIsCheckingUser(true);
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
        setUserExists(data.exists);
        
        if (data.exists) {
          toast.success("Account found! You can now set a new password.");
        } else {
          toast.error("No account found with this email. Please check your email or sign up.");
        }
      } else {
        toast.error("Error checking account. Please try again.");
      }
    } catch (error) {
      console.error('Error checking user:', error);
      toast.error("Error checking account. Please try again.");
    } finally {
      setIsCheckingUser(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!email || !newPassword || !confirmPassword) {
      toast.error("Please fill in all fields");
      return;
    }

    if (newPassword.length < 6) {
      toast.error("Password must be at least 6 characters long");
      return;
    }

    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }

    setIsLoading(true);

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
        setResetSuccess(true);
        toast.success("Password reset successfully! You can now sign in.");
        
        setTimeout(() => {
          navigate("/login");
        }, 2000);
      } else {
        const error = await response.json();
        toast.error(error.error || "Failed to reset password. Please try again.");
      }
    } catch (error) {
      console.error('Error resetting password:', error);
      toast.error("Error resetting password. Please try again.");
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
              {resetSuccess ? (
                <CheckCircle className="w-8 h-8 text-white" />
              ) : (
                <KeyRound className="w-8 h-8 text-white" />
              )}
            </div>
            <h1 className="text-4xl text-gray-900 mb-2">Reset Password</h1>
            <p className="text-gray-600">
              {resetSuccess 
                ? "Your password has been reset successfully!" 
                : "Enter your email to reset your password"
              }
            </p>
          </div>

          {!resetSuccess ? (
            <Card className="rounded-3xl border-gray-200 shadow-xl p-8">
              <form onSubmit={handleResetPassword} className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="email">Email Address</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <Input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setUserExists(null);
                      }}
                      className="pl-10 rounded-xl"
                      placeholder="your@email.com"
                      disabled={isLoading || isCheckingUser}
                    />
                  </div>
                  
                  {userExists === null && (
                    <Button
                      type="button"
                      onClick={checkUserExists}
                      disabled={isCheckingUser || !email}
                      variant="outline"
                      className="w-full mt-2"
                      size="sm"
                    >
                      {isCheckingUser ? "Checking..." : "Check if account exists"}
                    </Button>
                  )}
                  
                  {userExists === false && (
                    <p className="text-sm text-red-600 mt-1">
                      ❌ No account found with this email
                    </p>
                  )}
                  
                  {userExists === true && (
                    <p className="text-sm text-green-600 mt-1">
                      ✅ Account found! Set your new password below.
                    </p>
                  )}
                </div>

                {userExists === true && (
                  <>
                    <div className="space-y-2">
                      <Label htmlFor="newPassword">New Password</Label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                        <Input
                          id="newPassword"
                          type="password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          className="pl-10 rounded-xl"
                          placeholder="Enter new password"
                          disabled={isLoading}
                        />
                      </div>
                      <p className="text-xs text-gray-500">Must be at least 6 characters</p>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="confirmPassword">Confirm New Password</Label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                        <Input
                          id="confirmPassword"
                          type="password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          className="pl-10 rounded-xl"
                          placeholder="Confirm new password"
                          disabled={isLoading}
                        />
                      </div>
                    </div>

                    <Button
                      type="submit"
                      className="w-full bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white rounded-xl py-6"
                      disabled={isLoading}
                    >
                      {isLoading ? (
                        <>
                          <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                          Resetting Password...
                        </>
                      ) : (
                        <>
                          Reset Password
                          <ArrowRight className="w-5 h-5 ml-2" />
                        </>
                      )}
                    </Button>
                  </>
                )}
              </form>

              <div className="mt-6 pt-6 border-t border-gray-200 text-center">
                <p className="text-sm text-gray-600">
                  Remember your password?{" "}
                  <button
                    onClick={() => navigate("/login")}
                    className="text-teal-600 hover:text-teal-700 hover:underline font-medium"
                  >
                    Sign in
                  </button>
                </p>
              </div>
            </Card>
          ) : (
            <Card className="rounded-3xl border-green-200 bg-gradient-to-br from-green-50 to-teal-50 shadow-xl p-8">
              <div className="text-center space-y-4">
                <div className="w-20 h-20 bg-green-500 rounded-full flex items-center justify-center mx-auto">
                  <CheckCircle className="w-10 h-10 text-white" />
                </div>
                <h2 className="text-2xl text-gray-900">Password Reset Complete!</h2>
                <p className="text-gray-600">
                  You can now sign in with your new password.
                </p>
                <Button
                  onClick={() => navigate("/login")}
                  className="w-full bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white rounded-xl py-6 mt-6"
                >
                  Go to Sign In
                  <ArrowRight className="w-5 h-5 ml-2" />
                </Button>
              </div>
            </Card>
          )}

          <div className="mt-6 text-center">
            <button
              onClick={() => navigate("/")}
              className="text-sm text-gray-600 hover:text-gray-900 transition-colors"
            >
              ← Back to Home
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
