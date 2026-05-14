
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader, Eye, EyeOff, AlertCircle } from "lucide-react";
import { usePasswordSignupV2 } from "../hooks/usePasswordSignupV2";
import { useIsOnline } from "@/providers/OnlineProvider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface SignupFieldsV2Props {
  email: string;
  onSuccess: () => void;
  onBack: () => void;
}

type DoctorWorkplaceKind = "cabinet" | "clinic";

export const SignupFieldsV2 = ({ email, onSuccess, onBack }: SignupFieldsV2Props) => {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState("patient");
  // Slice 9a — when a doctor signs up, ask whether they're starting a solo
  // cabinet (default) or running a multi-doctor clinic. Drives tenant_type
  // server-side. Pharmacist always implies tenant_type='pharmacy'.
  const [doctorWorkplaceKind, setDoctorWorkplaceKind] =
    useState<DoctorWorkplaceKind>("cabinet");
  const [workplaceName, setWorkplaceName] = useState("");
  const [pharmacyName, setPharmacyName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const { isLoading, error, signup } = usePasswordSignupV2();
  const isOnline = useIsOnline();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (password !== confirmPassword) {
      return;
    }

    const options: Parameters<typeof signup>[4] = {};
    if (role === "doctor") {
      options.workplaceKind = doctorWorkplaceKind;
      if (workplaceName.trim()) options.workplaceName = workplaceName.trim();
    } else if (role === "pharmacist") {
      options.workplaceKind = "pharmacy";
      if (pharmacyName.trim()) options.pharmacyName = pharmacyName.trim();
    }

    const result = await signup(email, password, fullName, role, options);
    if (result.success) {
      onSuccess();
    }
  };

  const passwordsMatch = password === confirmPassword;
  const canSubmit =
    Boolean(email) &&
    Boolean(password) &&
    Boolean(confirmPassword) &&
    Boolean(fullName) &&
    passwordsMatch &&
    !isLoading &&
    isOnline;

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="fullName">Full Name</Label>
        <Input
          id="fullName"
          type="text"
          placeholder="Enter your full name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          required
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="role">Account Type</Label>
        <Select value={role} onValueChange={setRole}>
          <SelectTrigger>
            <SelectValue placeholder="Select account type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="patient">Patient</SelectItem>
            <SelectItem value="doctor">Doctor</SelectItem>
            <SelectItem value="pharmacist">Pharmacist</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {role === "doctor" && (
        <>
          <div className="space-y-2">
            <Label htmlFor="workplaceKind">My practice is a</Label>
            <Select
              value={doctorWorkplaceKind}
              onValueChange={(v) =>
                setDoctorWorkplaceKind(v as DoctorWorkplaceKind)
              }
            >
              <SelectTrigger id="workplaceKind">
                <SelectValue placeholder="Select your practice type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="cabinet">
                  Solo private cabinet (just me)
                </SelectItem>
                <SelectItem value="clinic">
                  Clinic (multiple doctors)
                </SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              You can invite other doctors later if you start a clinic.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="workplaceName">
              {doctorWorkplaceKind === "clinic" ? "Clinic name" : "Cabinet name"}
              <span className="text-muted-foreground"> (optional)</span>
            </Label>
            <Input
              id="workplaceName"
              type="text"
              placeholder={
                doctorWorkplaceKind === "clinic"
                  ? "e.g. Centre Médical Limpertsberg"
                  : "e.g. Dr. Dupont's Cabinet"
              }
              value={workplaceName}
              onChange={(e) => setWorkplaceName(e.target.value)}
            />
          </div>
        </>
      )}

      {role === "pharmacist" && (
        <div className="space-y-2">
          <Label htmlFor="pharmacyName">
            Pharmacy name<span className="text-muted-foreground"> (optional)</span>
          </Label>
          <Input
            id="pharmacyName"
            type="text"
            placeholder="e.g. Pharmacie du Centre"
            value={pharmacyName}
            onChange={(e) => setPharmacyName(e.target.value)}
          />
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="password">Password</Label>
        <div className="relative">
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            placeholder="Create a password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="pr-10"
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
            onClick={() => setShowPassword(!showPassword)}
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="confirmPassword">Confirm Password</Label>
        <div className="relative">
          <Input
            id="confirmPassword"
            type={showConfirmPassword ? "text" : "password"}
            placeholder="Confirm your password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
            className="pr-10"
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
            onClick={() => setShowConfirmPassword(!showConfirmPassword)}
          >
            {showConfirmPassword ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </Button>
        </div>
        {confirmPassword && !passwordsMatch && (
          <p className="text-sm text-red-600">Passwords do not match</p>
        )}
      </div>

      {error && (
        <div className="flex items-center space-x-2 text-sm text-red-600 bg-red-50 p-3 rounded-md">
          <AlertCircle className="h-4 w-4" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={onBack}
          disabled={isLoading}
          className="flex-1"
        >
          Back
        </Button>
        <Button
          type="submit"
          disabled={!canSubmit}
          className="flex-1"
        >
          {isLoading ? (
            <>
              <Loader className="mr-2 h-4 w-4 animate-spin" />
              Creating Account...
            </>
          ) : (
            "Create Account"
          )}
        </Button>
      </div>
    </form>
  );
};
