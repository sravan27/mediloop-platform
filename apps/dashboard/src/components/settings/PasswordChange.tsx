import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { authClientV2 } from "@/lib/authClientV2";

/**
 * Slice 8 — Supabase → Neon migration of in-app password change.
 *
 * Previously this form did:
 *   1. `supabase.auth.getUser()` to check the user's auth_method (OTP vs password)
 *   2. `supabase.auth.updateUser({ password })`
 *   3. `supabase.rpc('update_auth_method')` to flip the method
 *
 * All three calls targeted a Supabase project that no longer exists. Even on
 * Supabase, step 2 quietly skipped current-password verification — anyone
 * with a live session could rotate the password without proving they knew
 * the old one. The new V2 path goes through `POST /api/auth/change-password`
 * (see `backend/modules/auth/routes/accountManagement.ts`), which:
 *   - Requires a valid Bearer JWT (drift-checked against `auth.users`).
 *   - Re-verifies the current password against the bcrypt hash.
 *   - Validates the new password against the shared strength policy.
 *   - Revokes ALL of the user's refresh tokens on success.
 *
 * The `isOtpUser` toggle is gone: V2 only supports password auth. Anyone who
 * signed up via OTP-only on the legacy stack lost that account when the
 * Supabase project was decommissioned.
 */
const PasswordChange = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (newPassword !== confirmPassword) {
      toast({
        variant: "destructive",
        title: "Passwords don't match",
        description: "Please ensure your new password and confirmation match.",
      });
      return;
    }

    if (currentPassword === newPassword) {
      toast({
        variant: "destructive",
        title: "Choose a different password",
        description: "New password must differ from your current password.",
      });
      return;
    }

    setIsLoading(true);
    try {
      await authClientV2.changePassword({ currentPassword, newPassword });

      toast({
        title: "Password updated",
        description:
          "Your password has been changed. Please sign in again with your new password.",
      });

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");

      // The backend revokes all refresh tokens on a successful change and
      // `authClientV2.changePassword` clears local storage. Send the user to
      // the login page so they can re-authenticate.
      navigate("/login", { replace: true });
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : "Failed to update password";
      toast({
        variant: "destructive",
        title: "Could not change password",
        description: message,
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 max-w-md">
      <div className="space-y-2 text-left">
        <Label htmlFor="current-password">Current Password</Label>
        <Input
          id="current-password"
          type="password"
          autoComplete="current-password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          required
        />
      </div>

      <div className="space-y-2 text-left">
        <Label htmlFor="new-password">New Password</Label>
        <Input
          id="new-password"
          type="password"
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          required
        />
      </div>

      <div className="space-y-2 text-left">
        <Label htmlFor="confirm-password">Confirm New Password</Label>
        <Input
          id="confirm-password"
          type="password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          required
        />
      </div>

      <div className="flex justify-start">
        <Button type="submit" disabled={isLoading}>
          {isLoading ? "Updating..." : "Update Password"}
        </Button>
      </div>
    </form>
  );
};

export default PasswordChange;
