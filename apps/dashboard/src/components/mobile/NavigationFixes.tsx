// COMPREHENSIVE FIXES FOR NAVIGATION ISSUES
// This file contains all the fixes needed for doctor/pharmacist navigation

import { Home, Calendar, Pill, Package, User, Users, Heart, AlertCircle, Activity, Settings, HelpCircle, MessageSquare, LogOut, X, Camera, Stethoscope, Building2 } from 'lucide-react';
import { Avatar, AvatarImage, AvatarFallback } from '../ui/avatar';
import { Button } from '../ui/button';
import { Separator } from '../ui/separator';
import mediloopLogo from 'figma:asset/d42e637aed9b95bedc02c3e1d6cca97f04e824fc.png';

type ScreenType = string;
type UserRole = 'patient' | 'doctor' | 'pharmacist';

// ================================================================
// FIXED NOTIFICATION BADGE - NO BORDER, SHOWS NUMBER
// ================================================================

export function NotificationBadge({ count, darkMode }: { count: number; darkMode: boolean }) {
  if (count === 0) return null;
  
  return (
    <span 
      className="absolute -top-1 -right-1 w-5 h-5 flex items-center justify-center text-xs font-bold rounded-full" 
      style={{ 
        background: 'rgb(239, 68, 68)',
        color: 'white',
        border: 'none',
        boxShadow: '0 2px 8px rgba(239, 68, 68, 0.4)'
      }}
    >
      {count > 9 ? '9+' : count}
    </span>
  );
}

// ================================================================
// ROLE-BASED NAVIGATION MENU
// ================================================================

interface MenuButtonProps {
  icon: any;
  label: string;
  onClick: () => void;
}

function MenuButton({ icon: Icon, label, onClick }: MenuButtonProps) {
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-gray-100 transition-colors text-left"
    >
      <Icon className="w-5 h-5 text-gray-600" />
      <span className="text-sm text-gray-700">{label}</span>
    </button>
  );
}

export function RoleBasedNavigationMenu({ 
  userRole, 
  onNavigate, 
  onClose 
}: { 
  userRole: UserRole; 
  onNavigate: (screen: ScreenType) => void; 
  onClose: () => void;
}) {
  // Different menu items per role
  const getMenuItems = () => {
    if (userRole === 'doctor') {
      return {
        main: [
          { icon: Home, label: 'Dashboard', screen: 'doctor-dashboard' },
          { icon: Calendar, label: 'Appointments', screen: 'doctor-appointments' },
          { icon: Users, label: 'My Patients', screen: 'doctor-patients' },
          { icon: Pill, label: 'Prescriptions', screen: 'doctor-prescriptions' },
        ],
        secondary: [
          { icon: Activity, label: 'Analytics', screen: 'doctor-analytics' },
          { icon: Calendar, label: 'Availability', screen: 'doctor-availability' },
        ],
        settings: [
          { icon: Settings, label: 'Profile & Settings', screen: 'doctor-profile-settings' },
          { icon: HelpCircle, label: 'Help Center', screen: 'help-center' },
          { icon: MessageSquare, label: 'Contact Support', screen: 'contact-support' },
        ]
      };
    } else if (userRole === 'pharmacist') {
      return {
        main: [
          { icon: Home, label: 'Dashboard', screen: 'pharmacist-dashboard' },
          { icon: Package, label: 'Orders', screen: 'pharmacist-orders' },
          { icon: Pill, label: 'Inventory', screen: 'pharmacist-inventory' },
          { icon: Camera, label: 'Scan QR', screen: 'pharmacist-scan-qr' },
        ],
        secondary: [
          { icon: Activity, label: 'Order History', screen: 'pharmacist-history' },
        ],
        settings: [
          { icon: Settings, label: 'Profile & Settings', screen: 'pharmacist-profile-settings' },
          { icon: HelpCircle, label: 'Help Center', screen: 'help-center' },
          { icon: MessageSquare, label: 'Contact Support', screen: 'contact-support' },
        ]
      };
    } else {
      // Patient menu
      return {
        main: [
          { icon: Home, label: 'Home', screen: 'home' },
          { icon: Calendar, label: 'All Appointments', screen: 'all-appointments' },
          { icon: Pill, label: 'All Prescriptions', screen: 'all-prescriptions' },
          { icon: Package, label: 'All Orders', screen: 'all-orders' },
        ],
        secondary: [
          { icon: Heart, label: 'Medical History', screen: 'medical-history' },
          { icon: AlertCircle, label: 'Allergies', screen: 'allergies' },
          { icon: Activity, label: 'Connected Devices', screen: 'connected-devices' },
        ],
        settings: [
          { icon: Settings, label: 'Settings', screen: 'notifications-settings' },
          { icon: HelpCircle, label: 'Help Center', screen: 'help-center' },
          { icon: MessageSquare, label: 'Contact Support', screen: 'contact-support' },
        ]
      };
    }
  };

  const menuItems = getMenuItems();

  // Get user info based on role
  const getUserInfo = () => {
    if (userRole === 'doctor') {
      return { name: 'Dr. Emily Watson', email: 'emily.watson@mediloop.lu', avatar: 'EW' };
    } else if (userRole === 'pharmacist') {
      return { name: 'Alex Martinez', email: 'alex.martinez@mediloop.lu', avatar: 'AM' };
    } else {
      return { name: 'Sarah Anderson', email: 'sarah@email.com', avatar: 'SA' };
    }
  };

  const userInfo = getUserInfo();

  return (
    <div className="h-full flex flex-col bg-gradient-to-b from-white to-gray-50">
      {/* Menu Header */}
      <div className="p-6 pb-4" style={{
        background: 'linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212))'
      }}>
        <div className="flex items-center justify-between mb-4">
          <img src={mediloopLogo} alt="Mediloop" className="h-8 w-auto brightness-0 invert" />
          <button onClick={onClose} className="p-2 rounded-full bg-white/20 hover:bg-white/30 transition-colors">
            <X className="w-5 h-5 text-white" />
          </button>
        </div>
        <div className="flex items-center gap-3 mt-4">
          <Avatar className="h-12 w-12 ring-2 ring-white/50">
            <AvatarFallback style={{ background: 'white', color: 'rgb(20, 184, 166)' }}>
              {userInfo.avatar}
            </AvatarFallback>
          </Avatar>
          <div>
            <p className="text-white text-sm font-medium">{userInfo.name}</p>
            <p className="text-white/80 text-xs">{userInfo.email}</p>
          </div>
        </div>
      </div>

      {/* Menu Items */}
      <div className="flex-1 overflow-y-auto p-4">
        <div className="space-y-1">
          {menuItems.main.map((item, i) => (
            <MenuButton 
              key={i} 
              icon={item.icon} 
              label={item.label} 
              onClick={() => { onNavigate(item.screen as ScreenType); onClose(); }} 
            />
          ))}
          
          <Separator className="my-3" />
          
          {menuItems.secondary.map((item, i) => (
            <MenuButton 
              key={i} 
              icon={item.icon} 
              label={item.label} 
              onClick={() => { onNavigate(item.screen as ScreenType); onClose(); }} 
            />
          ))}
          
          <Separator className="my-3" />
          
          {menuItems.settings.map((item, i) => (
            <MenuButton 
              key={i} 
              icon={item.icon} 
              label={item.label} 
              onClick={() => { onNavigate(item.screen as ScreenType); onClose(); }} 
            />
          ))}
        </div>
      </div>

      {/* Menu Footer */}
      <div className="p-4 border-t border-gray-200">
        <Button variant="destructive" className="w-full">
          <LogOut className="w-4 h-4 mr-2" />
          Sign Out
        </Button>
      </div>
    </div>
  );
}
