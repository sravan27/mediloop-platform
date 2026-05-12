// Reusable Profile Components for Patient, Doctor, and Pharmacist
// This enables faster development and consistent UX across all user roles

import { ReactNode } from 'react';
import { ChevronRight, Edit, FileText } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';
import { Button } from '../ui/button';
import { Separator } from '../ui/separator';
import { LucideIcon } from 'lucide-react';

export type ScreenType = string;

interface ProfileHeaderProps {
  darkMode: boolean;
  avatarUrl?: string;
  avatarFallback: string;
  name: string;
  subtitle: string;
  userId: string;
  onEditProfile: () => void;
}

export function ProfileHeader({ 
  darkMode, 
  avatarUrl, 
  avatarFallback, 
  name, 
  subtitle, 
  userId, 
  onEditProfile 
}: ProfileHeaderProps) {
  return (
    <div 
      className="bg-white p-6 rounded-3xl mb-6"
      style={{
        boxShadow: darkMode ? '0 12px 24px rgba(0, 0, 0, 0.3)' : '0 12px 24px rgba(0, 0, 0, 0.08)',
        background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white'
      }}
    >
      <div className="flex items-center gap-4 mb-4">
        <Avatar className="h-20 w-20 ring-4 ring-teal-50">
          {avatarUrl && <AvatarImage src={avatarUrl} />}
          <AvatarFallback>{avatarFallback}</AvatarFallback>
        </Avatar>
        <div className="flex-1">
          <h3 className="text-lg font-semibold" style={{ color: darkMode ? 'white' : 'inherit' }}>{name}</h3>
          <p className="text-sm text-muted-foreground" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>{subtitle}</p>
          <p className="text-xs text-muted-foreground mt-1" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>{userId}</p>
        </div>
      </div>
      <Button 
        variant="outline" 
        className="w-full rounded-xl"
        onClick={onEditProfile}
        style={{
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.05)',
          borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : undefined,
          color: darkMode ? 'white' : undefined
        }}
      >
        <Edit className="w-4 h-4 mr-2" />
        Edit Profile
      </Button>
    </div>
  );
}

interface CNSCardProps {
  darkMode: boolean;
  cnsNumber: string;
  validUntil: string;
}

export function CNSCard({ darkMode, cnsNumber, validUntil }: CNSCardProps) {
  return (
    <div 
      className="p-6 rounded-3xl mb-6 overflow-hidden transition-all hover:scale-[1.02]"
      style={{
        background: 'linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212))',
        boxShadow: '0 20px 40px rgba(20, 184, 166, 0.3)'
      }}
    >
      <div className="flex items-center justify-between mb-3">
        <div>
          <p className="text-white/80 text-xs mb-1">CNS Number</p>
          <p className="text-white text-xl font-semibold">{cnsNumber}</p>
        </div>
        <div className="w-12 h-12 bg-white/20 backdrop-blur-sm rounded-xl flex items-center justify-center">
          <FileText className="w-6 h-6 text-white" />
        </div>
      </div>
      <p className="text-white/80 text-xs">Valid until: {validUntil}</p>
    </div>
  );
}

interface ProfileMenuItemData {
  icon: LucideIcon;
  label: string;
  color?: string;
  screen: ScreenType;
  badge?: string;
}

interface ProfileMenuGroupProps {
  darkMode: boolean;
  title: string;
  items: ProfileMenuItemData[];
  onNavigate: (screen: ScreenType) => void;
}

export function ProfileMenuGroup({ darkMode, title, items, onNavigate }: ProfileMenuGroupProps) {
  return (
    <div className="mb-6">
      <h3 className="text-lg mb-4" style={{ color: darkMode ? 'white' : 'inherit' }}>{title}</h3>
      <div 
        className="bg-white rounded-3xl overflow-hidden"
        style={{
          boxShadow: darkMode ? '0 12px 24px rgba(0, 0, 0, 0.3)' : '0 12px 24px rgba(0, 0, 0, 0.08)',
          background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white'
        }}
      >
        {items.map((item, i, arr) => (
          <div key={item.label}>
            <button
              onClick={() => onNavigate(item.screen)}
              className="w-full flex items-center justify-between p-5 hover:bg-gray-50 transition-colors"
              style={{
                backgroundColor: darkMode ? 'transparent' : undefined,
                minHeight: '72px' // Ensure consistent height
              }}
              onMouseEnter={(e) => {
                if (darkMode) e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.05)';
              }}
              onMouseLeave={(e) => {
                if (darkMode) e.currentTarget.style.backgroundColor = 'transparent';
              }}
            >
              <div className="flex items-center gap-3">
                <div 
                  className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0"
                  style={{
                    backgroundColor: item.color ? `${item.color}20` : (darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgb(249, 250, 251)')
                  }}
                >
                  <item.icon className="w-6 h-6" style={{ color: item.color || (darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)') }} />
                </div>
                <span className="text-sm font-medium" style={{ color: darkMode ? 'white' : 'inherit' }}>{item.label}</span>
              </div>
              <ChevronRight className="w-5 h-5 text-muted-foreground flex-shrink-0" style={{ color: darkMode ? 'rgb(148, 163, 184)' : undefined }} />
            </button>
            {i < arr.length - 1 && <Separator style={{ backgroundColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : undefined }} />}
          </div>
        ))}
      </div>
    </div>
  );
}

interface RewardCardProps {
  darkMode: boolean;
  onNavigate: (screen: ScreenType) => void;
}

export function RewardCard({ darkMode, onNavigate }: RewardCardProps) {
  return (
    <div className="mb-6">
      <h3 className="text-lg mb-4" style={{ color: darkMode ? 'white' : 'inherit' }}>Rewards</h3>
      <button
        onClick={() => onNavigate('rewards')}
        className="w-full p-6 rounded-3xl overflow-hidden transition-all hover:scale-[1.02]"
        style={{
          background: 'linear-gradient(135deg, rgb(168, 85, 247), rgb(139, 92, 246))',
          boxShadow: '0 20px 40px rgba(168, 85, 247, 0.3)'
        }}
      >
        <div className="flex items-center justify-between">
          <div className="text-left">
            <p className="text-white text-lg font-semibold mb-1">Loyalty & Referrals</p>
            <p className="text-white/80 text-sm">Earn points and invite friends</p>
          </div>
          <ChevronRight className="w-6 h-6 text-white" />
        </div>
      </button>
    </div>
  );
}