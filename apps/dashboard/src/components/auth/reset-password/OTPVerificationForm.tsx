import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { useNavigate } from "react-router-dom";
import { RotateCw } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  authClientV2,
  isRateLimitError,
} from "@/lib/authClientV2";

const OTP_LENGTH = 6;
const RESEND_COOLDOWN = 60;

/**
 * Email OTP step for `/reset-password?email=` — uses Neon backend OTP endpoints
 * (no Supabase).
 */
export const OTPVerificationForm = ({ email }: { email: string }) => {
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [codeRequested, setCodeRequested] = useState(false);
  const navigate = useNavigate();
  const { toast } = useToast();

  const requestCode = async () => {
    if (!email?.trim()) return;
    try {
      await authClientV2.requestPasswordResetOTP({ email: email.trim() });
      setCodeRequested(true);
      toast({
        title: "Code sent",
        description: "If an account exists for this email, a reset code was sent.",
      });
    } catch (e: unknown) {
      let msg = e instanceof Error ? e.message : "Could not send code.";
      if (isRateLimitError(e) && e.retryAfter) {
        msg = `${msg} Try again in ~${e.retryAfter}s.`;
      }
      toast({ variant: "destructive", title: "Error", description: msg });
    }
  };

  useEffect(() => {
    void requestCode();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- initial send only
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval>;
    if (resendCooldown > 0) {
      timer = setInterval(() => {
        setResendCooldown((current) => {
          if (current <= 1) {
            clearInterval(timer);
            return 0;
          }
          return current - 1;
        });
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const handleResend = async () => {
    if (resendCooldown > 0 || isSubmitting) return;
    setResendCooldown(RESEND_COOLDOWN);
    await requestCode();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.length !== OTP_LENGTH || !/^\d{6}$/.test(otp)) {
      toast({
        variant: "destructive",
        title: "Invalid code",
        description: `Enter the ${OTP_LENGTH}-digit code from your email.`,
      });
      return;
    }
    if (password.length < 8) {
      toast({
        variant: "destructive",
        title: "Password too short",
        description: "Use at least 8 characters.",
      });
      return;
    }
    if (password !== confirmPassword) {
      toast({
        variant: "destructive",
        title: "Mismatch",
        description: "Password and confirmation must match.",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      await authClientV2.resetPasswordWithOTP({
        email: email.trim(),
        otp,
        newPassword: password,
      });
      toast({
        title: "Password updated",
        description: "You can sign in with your new password.",
      });
      navigate("/login", { replace: true });
    } catch (err: unknown) {
      let msg = err instanceof Error ? err.message : "Reset failed.";
      if (isRateLimitError(err) && err.retryAfter) {
        msg = `${msg} Try again in ~${err.retryAfter}s.`;
      }
      toast({ variant: "destructive", title: "Error", description: msg });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {!codeRequested && (
        <p className="text-sm text-muted-foreground">
          Sending a verification code to your email…
        </p>
      )}
      <div className="space-y-2">
        <Label>Verification code</Label>
        <InputOTP
          maxLength={OTP_LENGTH}
          value={otp}
          onChange={setOtp}
          disabled={isSubmitting}
        >
          <InputOTPGroup>
            {Array.from({ length: OTP_LENGTH }).map((_, i) => (
              <InputOTPSlot key={i} index={i} />
            ))}
          </InputOTPGroup>
        </InputOTP>
      </div>

      <div className="space-y-2">
        <Label>New password</Label>
        <Input
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={isSubmitting}
        />
      </div>
      <div className="space-y-2">
        <Label>Confirm password</Label>
        <Input
          type="password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          disabled={isSubmitting}
        />
      </div>

      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? "Updating…" : "Reset password"}
      </Button>

      <Button
        type="button"
        variant="outline"
        className="w-full"
        onClick={handleResend}
        disabled={resendCooldown > 0 || isSubmitting}
      >
        {resendCooldown > 0 ? (
          `Resend code (${resendCooldown}s)`
        ) : (
          <span className="inline-flex items-center justify-center gap-2">
            <RotateCw className="h-4 w-4" />
            Resend code
          </span>
        )}
      </Button>
    </form>
  );
};
