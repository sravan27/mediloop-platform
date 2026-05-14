import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Eye, EyeOff, Lock, Mail, ArrowRight, User as UserIcon, Sparkles, Stethoscope, Pill } from "lucide-react";
import { toast } from "sonner";
import { useAuth, UserRole } from "./AuthContext";
import { motion } from "motion/react";
import loginImage from "figma:asset/2011b486c26a794c45bc6d7d903a8efd0d9cc205.png";
import signupImage from "figma:asset/f50e906d527fbc7c2a56b0ce9d1a34780f387d29.png";

export default function AuthPage({ initialMode = "login" }: { initialMode?: "login" | "signup" }) {
  const navigate = useNavigate();
  const { signIn, signup } = useAuth();
  const [mode, setMode] = useState<"login" | "signup">(initialMode);
  const [isFlipping, setIsFlipping] = useState(false);
  
  // Login state
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  
  // Signup state
  const [signupData, setSignupData] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
    role: "patient" as UserRole,
  });
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  
  const [isLoading, setIsLoading] = useState(false);

  const handleFlip = () => {
    setIsFlipping(true);
    setTimeout(() => {
      setMode(mode === "login" ? "signup" : "login");
      setIsFlipping(false);
    }, 300);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!loginEmail || !loginPassword) {
      toast.error("Please fill in all fields");
      return;
    }

    setIsLoading(true);

    try {
      const response = await signIn(loginEmail, loginPassword);
      
      if (response.ok) {
        toast.success("Welcome back! 🎉");
        
        const fromJobApplication = localStorage.getItem('mediloop_post_login_action');
        
        if (fromJobApplication === 'candidate_portal') {
          localStorage.removeItem('mediloop_post_login_action');
          navigate("/recruitment/dashboard");
        } else {
          navigate("/");
        }
      } else {
        toast.error("Invalid email or password. Please try again.");
      }
    } catch (error) {
      console.error("Login error:", error);
      toast.error("An error occurred. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!signupData.name || !signupData.email || !signupData.password || !signupData.confirmPassword) {
      toast.error("Please fill in all fields");
      return;
    }

    if (signupData.password !== signupData.confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }

    if (signupData.password.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }

    setIsLoading(true);

    try {
      await signup(signupData.email, signupData.password, signupData.name, signupData.role);
      toast.success("Account created successfully! Please sign in.");
      handleFlip();
      setSignupData({
        name: "",
        email: "",
        password: "",
        confirmPassword: "",
        role: "patient",
      });
    } catch (error) {
      console.error("Signup error:", error);
      toast.error("An error occurred. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-50 via-white to-blue-50 flex items-center justify-center p-4 overflow-hidden">
      <div className="w-full max-w-6xl grid lg:grid-cols-2 gap-8 items-center">
        {/* Left side - Image with slide transition */}
        <div className="hidden lg:block relative">
          <motion.div
            key={mode}
            initial={{ opacity: 0, x: -30 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 30 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
          >
            <img 
              src={mode === "login" ? loginImage : signupImage}
              alt={mode === "login" ? "Healthcare Professional" : "Join Mediloop"}
              className="w-full h-auto rounded-3xl shadow-2xl"
            />
          </motion.div>
        </div>

        {/* Right side - Flipping Card Container */}
        <div className="w-full max-w-md mx-auto perspective-1000">
          <div className="relative" style={{ perspective: "1000px" }}>
            <motion.div
              animate={{ rotateY: isFlipping ? 90 : 0 }}
              transition={{ duration: 0.3, ease: "easeInOut" }}
              style={{ transformStyle: "preserve-3d" }}
            >
              {mode === "login" ? (
                <LoginCard
                  email={loginEmail}
                  setEmail={setLoginEmail}
                  password={loginPassword}
                  setPassword={setLoginPassword}
                  showPassword={showLoginPassword}
                  setShowPassword={setShowLoginPassword}
                  isLoading={isLoading}
                  onSubmit={handleLogin}
                  onSwitchMode={handleFlip}
                  navigate={navigate}
                />
              ) : (
                <SignupCard
                  formData={signupData}
                  setFormData={setSignupData}
                  showPassword={showSignupPassword}
                  setShowPassword={setShowSignupPassword}
                  showConfirmPassword={showConfirmPassword}
                  setShowConfirmPassword={setShowConfirmPassword}
                  isLoading={isLoading}
                  onSubmit={handleSignup}
                  onSwitchMode={handleFlip}
                  navigate={navigate}
                />
              )}
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  );
}

function LoginCard({ 
  email, 
  setEmail, 
  password, 
  setPassword, 
  showPassword, 
  setShowPassword, 
  isLoading, 
  onSubmit, 
  onSwitchMode,
  navigate
}: any) {
  return (
    <>
      <div className="text-center mb-8">
        <motion.div 
          className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-teal-500 to-cyan-500 rounded-2xl mb-4"
          initial={{ scale: 0, rotate: -180 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 200, damping: 15 }}
        >
          <Lock className="w-8 h-8 text-white" />
        </motion.div>
        <motion.h1 
          className="text-4xl text-gray-900 mb-2"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          Welcome Back
        </motion.h1>
        <motion.p 
          className="text-gray-600"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
        >
          Sign in to your Mediloop account
        </motion.p>
      </div>

      <Card className="rounded-3xl border-gray-200 shadow-xl p-8">
        <form onSubmit={onSubmit} className="space-y-6">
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
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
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
              onClick={onSwitchMode}
              className="text-teal-600 hover:text-teal-700 hover:underline font-medium"
              disabled={isLoading}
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

      <Card className="mt-6 rounded-3xl border-blue-200 bg-gradient-to-br from-blue-50 to-cyan-50 p-6">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 bg-blue-500 rounded-xl flex items-center justify-center flex-shrink-0">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="font-semibold text-gray-900 mb-1">New to Mediloop?</h3>
            <p className="text-sm text-gray-600">
              Access consultations, prescriptions, and health management all in one place
            </p>
          </div>
        </div>
      </Card>
    </>
  );
}

function SignupCard({ 
  formData, 
  setFormData, 
  showPassword, 
  setShowPassword, 
  showConfirmPassword, 
  setShowConfirmPassword, 
  isLoading, 
  onSubmit, 
  onSwitchMode,
  navigate
}: any) {
  const roles = [
    { value: "patient", label: "Patient", icon: <UserIcon className="w-4 h-4" />, color: "from-blue-500 to-blue-600" },
    { value: "doctor", label: "Doctor", icon: <Stethoscope className="w-4 h-4" />, color: "from-green-500 to-green-600" },
    { value: "pharmacist", label: "Pharmacist", icon: <Pill className="w-4 h-4" />, color: "from-purple-500 to-purple-600" },
  ];

  return (
    <>
      <div className="text-center mb-8">
        <motion.div 
          className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-teal-500 to-cyan-500 rounded-2xl mb-4"
          initial={{ scale: 0, rotate: -180 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 200, damping: 15 }}
        >
          <UserIcon className="w-8 h-8 text-white" />
        </motion.div>
        <motion.h1 
          className="text-4xl text-gray-900 mb-2"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          Join Mediloop
        </motion.h1>
        <motion.p 
          className="text-gray-600"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
        >
          Create your account to get started
        </motion.p>
      </div>

      <Card className="rounded-3xl border-gray-200 shadow-xl p-8">
        <form onSubmit={onSubmit} className="space-y-5">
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
            <Label htmlFor="signup-email">Email</Label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <Input
                id="signup-email"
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
            <Label>I am a</Label>
            <div className="grid grid-cols-3 gap-2">
              {roles.map((role) => (
                <button
                  key={role.value}
                  type="button"
                  onClick={() => setFormData({ ...formData, role: role.value as UserRole })}
                  className={`p-3 rounded-xl border-2 transition-all ${
                    formData.role === role.value
                      ? `border-teal-500 bg-gradient-to-br ${role.color} text-white shadow-lg scale-105`
                      : "border-gray-200 bg-white text-gray-700 hover:border-teal-300"
                  }`}
                  disabled={isLoading}
                >
                  <div className="flex flex-col items-center gap-1">
                    {role.icon}
                    <span className="text-xs">{role.label}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="signup-password">Password</Label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <Input
                id="signup-password"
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
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="confirm-password">Confirm Password</Label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <Input
                id="confirm-password"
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
                {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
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
              onClick={onSwitchMode}
              className="text-teal-600 hover:text-teal-700 hover:underline font-medium"
              disabled={isLoading}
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

      <Card className="mt-6 rounded-3xl border-teal-200 bg-gradient-to-br from-teal-50 to-cyan-50 p-6">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 bg-teal-500 rounded-xl flex items-center justify-center flex-shrink-0">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="font-semibold text-gray-900 mb-1">Join thousands of users</h3>
            <p className="text-sm text-gray-600">
              Experience seamless healthcare management with Mediloop
            </p>
          </div>
        </div>
      </Card>
    </>
  );
}