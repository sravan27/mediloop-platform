import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Eye, EyeOff, Lock, Mail, ArrowRight, User as UserIcon, Stethoscope, Pill, Briefcase, Heart } from "lucide-react";
import { toast } from "sonner";
import { useAuth, UserRole } from "./AuthContext";
import signupImage from "figma:asset/f50e906d527fbc7c2a56b0ce9d1a34780f387d29.png";

export default function SignupPage() {
  const navigate = useNavigate();
  const { signup } = useAuth();
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
    role: "patient" as UserRole,
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.name || !formData.email || !formData.password || !formData.confirmPassword) {
      toast.error("Please fill in all fields");
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }

    if (formData.password.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }

    setIsLoading(true);

    try {
      // Implement signup logic
      await signup(formData.email, formData.password, formData.name, formData.role);
      toast.success("Account created successfully");
      navigate("/login");
    } catch (error) {
      console.error("Signup error:", error);
      toast.error("An error occurred. Please try again.");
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
            src={signupImage}
            alt="Join Mediloop"
            className="w-full h-auto rounded-3xl shadow-2xl"
          />
        </div>

        {/* Right side - Form */}
        <div className="w-full max-w-md mx-auto">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-teal-500 to-cyan-500 rounded-2xl mb-4">
              <UserIcon className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-4xl text-gray-900 mb-2">Join Mediloop</h1>
            <p className="text-gray-600">Create your account to get started</p>
          </div>

          <Card className="rounded-3xl border-gray-200 shadow-xl p-8">
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="name">Full Name</Label>
                <div className="relative">
                  <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <Input
                    id="name"
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="pl-10 rounded-xl"
                    placeholder="John Doe"
                    disabled={isLoading}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <Input
                    id="email"
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="pl-10 rounded-xl"
                    placeholder="your@email.com"
                    disabled={isLoading}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>I am signing up as</Label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, role: "patient" })}
                    className={`p-4 rounded-xl border-2 transition-all ${
                      formData.role === "patient"
                        ? "border-teal-600 bg-teal-50"
                        : "border-gray-200 hover:border-teal-300"
                    }`}
                    disabled={isLoading}
                  >
                    <Heart className={`w-6 h-6 mx-auto mb-2 ${formData.role === "patient" ? "text-teal-600" : "text-gray-400"}`} />
                    <span className={`text-sm font-medium ${formData.role === "patient" ? "text-teal-600" : "text-gray-700"}`}>
                      Patient
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, role: "doctor" })}
                    className={`p-4 rounded-xl border-2 transition-all ${
                      formData.role === "doctor"
                        ? "border-teal-600 bg-teal-50"
                        : "border-gray-200 hover:border-teal-300"
                    }`}
                    disabled={isLoading}
                  >
                    <Stethoscope className={`w-6 h-6 mx-auto mb-2 ${formData.role === "doctor" ? "text-teal-600" : "text-gray-400"}`} />
                    <span className={`text-sm font-medium ${formData.role === "doctor" ? "text-teal-600" : "text-gray-700"}`}>
                      Doctor
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, role: "pharmacist" })}
                    className={`p-4 rounded-xl border-2 transition-all ${
                      formData.role === "pharmacist"
                        ? "border-teal-600 bg-teal-50"
                        : "border-gray-200 hover:border-teal-300"
                    }`}
                    disabled={isLoading}
                  >
                    <Pill className={`w-6 h-6 mx-auto mb-2 ${formData.role === "pharmacist" ? "text-teal-600" : "text-gray-400"}`} />
                    <span className={`text-sm font-medium ${formData.role === "pharmacist" ? "text-teal-600" : "text-gray-700"}`}>
                      Pharmacist
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, role: "candidate" })}
                    className={`p-4 rounded-xl border-2 transition-all ${
                      formData.role === "candidate"
                        ? "border-teal-600 bg-teal-50"
                        : "border-gray-200 hover:border-teal-300"
                    }`}
                    disabled={isLoading}
                  >
                    <Briefcase className={`w-6 h-6 mx-auto mb-2 ${formData.role === "candidate" ? "text-teal-600" : "text-gray-400"}`} />
                    <span className={`text-sm font-medium ${formData.role === "candidate" ? "text-teal-600" : "text-gray-700"}`}>
                      Job Seeker
                    </span>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    className="pl-10 pr-10 rounded-xl"
                    placeholder="At least 8 characters"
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

              <div className="space-y-2">
                <Label htmlFor="confirmPassword">Confirm Password</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <Input
                    id="confirmPassword"
                    type={showConfirmPassword ? "text" : "password"}
                    value={formData.confirmPassword}
                    onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                    className="pl-10 pr-10 rounded-xl"
                    placeholder="Confirm your password"
                    disabled={isLoading}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                    disabled={isLoading}
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="w-5 h-5" />
                    ) : (
                      <Eye className="w-5 h-5" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex items-start gap-2 text-sm">
                <input 
                  type="checkbox" 
                  required 
                  className="rounded border-gray-300 text-teal-600 focus:ring-teal-500 mt-0.5" 
                />
                <span className="text-gray-600">
                  I agree to the{" "}
                  <a href="#/terms" className="text-teal-600 hover:underline">
                    Terms of Service
                  </a>
                  {" "}and{" "}
                  <a href="#/privacy" className="text-teal-600 hover:underline">
                    Privacy Policy
                  </a>
                </span>
              </div>

              <Button
                type="submit"
                className="w-full bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white rounded-xl py-6"
                disabled={isLoading}
              >
                {isLoading ? (
                  <>
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                    Creating account...
                  </>
                ) : (
                  <>
                    Create Account
                    <ArrowRight className="w-5 h-5 ml-2" />
                  </>
                )}
              </Button>
            </form>

            <div className="mt-6 pt-6 border-t border-gray-200 text-center">
              <p className="text-sm text-gray-600">
                Already have an account?{" "}
                <button
                  onClick={() => navigate("/login")}
                  className="text-teal-600 hover:text-teal-700 hover:underline"
                >
                  Sign in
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
          <Card className="mt-6 rounded-3xl border-teal-200 bg-gradient-to-br from-teal-50 to-cyan-50 p-6">
            <div className="text-center">
              <h3 className="text-sm text-gray-900 mb-2">Looking to Join Our Team?</h3>
              <p className="text-sm text-gray-600 mb-4">
                Apply for a position on our careers page to create an account and join the Mediloop family!
              </p>
              <Button
                onClick={() => navigate("/careers")}
                variant="outline"
                className="border-teal-600 text-teal-600 hover:bg-teal-50"
              >
                View Open Positions
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}