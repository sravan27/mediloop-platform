import { useAuth, UserRole } from "./AuthContext";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { User, ChevronDown, Stethoscope, Pill, Briefcase, Check, LogOut } from "lucide-react";

const roleIcons: Record<UserRole, React.ReactNode> = {
  patient: <User className="w-4 h-4" />,
  doctor: <Stethoscope className="w-4 h-4" />,
  pharmacist: <Pill className="w-4 h-4" />,
  candidate: <Briefcase className="w-4 h-4" />,
};

const roleLabels: Record<UserRole, string> = {
  patient: "Patient Portal",
  doctor: "Doctor Portal",
  pharmacist: "Pharmacist Portal",
  candidate: "Candidate Portal",
};

// Get all accessible roles (including implicit patient access for doctor/pharmacist)
function getAccessibleRoles(userRoles: UserRole[]): UserRole[] {
  const accessible = new Set(userRoles);
  
  // Doctors and Pharmacists implicitly have patient access
  if (userRoles.includes('doctor') || userRoles.includes('pharmacist')) {
    accessible.add('patient');
  }
  
  return Array.from(accessible);
}

export function RoleSwitcher() {
  const { user, switchRole, logout } = useAuth();

  if (!user) return null;

  const accessibleRoles = getAccessibleRoles(user.roles);
  
  // Don't show switcher if user only has one accessible role
  if (accessibleRoles.length <= 1) {
    return null;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button 
          variant="ghost" 
          className="flex items-center gap-2 text-gray-700 hover:text-teal-600 hover:bg-teal-50"
        >
          {roleIcons[user.activeRole]}
          <span>{user.name}</span>
          <ChevronDown className="w-4 h-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="text-xs text-gray-500">
          Signed in as {user.email}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs text-gray-500">
          Switch Portal
        </DropdownMenuLabel>
        {accessibleRoles.map((role) => (
          <DropdownMenuItem
            key={role}
            onClick={() => switchRole(role)}
            className="flex items-center justify-between cursor-pointer"
          >
            <div className="flex items-center gap-2">
              {roleIcons[role]}
              <span>{roleLabels[role]}</span>
            </div>
            {user.activeRole === role && (
              <Check className="w-4 h-4 text-teal-600" />
            )}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={logout}
          className="flex items-center gap-2 cursor-pointer text-red-600 focus:text-red-600"
        >
          <LogOut className="w-4 h-4" />
          <span>Log out</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
