// Additional screens for Doctor and Pharmacist roles
// Edit Profile, Change Password, Close Account screens

import { useState, useRef } from 'react';
import { CheckCircle2, Lock, Trash2, AlertCircle, Edit, ChevronLeft, Camera, Upload } from 'lucide-react';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Label } from '../ui/label';

type ScreenType = string;

interface ScreenProps {
  darkMode: boolean;
  onNavigate: (screen: ScreenType) => void;
}

// Reusable Screen Header Component
function ScreenHeader({ title, onBack, darkMode }: { title: string; onBack: () => void; darkMode: boolean }) {
  return (
    <div className="flex items-center gap-4 mb-6">
      <button 
        onClick={onBack}
        className="p-2 rounded-xl transition-all hover:scale-110"
        style={{
          background: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'white',
          boxShadow: darkMode ? '0 4px 12px rgba(0, 0, 0, 0.3)' : '0 4px 12px rgba(0, 0, 0, 0.08)'
        }}
      >
        <ChevronLeft className="w-6 h-6" style={{ color: darkMode ? 'white' : 'rgb(75, 85, 99)' }} />
      </button>
      <h2 className="text-xl font-semibold" style={{ color: darkMode ? 'white' : 'inherit' }}>{title}</h2>
    </div>
  );
}

// ================================================================
// DOCTOR ADDITIONAL SCREENS
// ================================================================

export function DoctorEditProfileScreen({ darkMode, onNavigate }: ScreenProps) {
  const [formData, setFormData] = useState({
    firstName: 'Emily',
    lastName: 'Watson',
    specialty: 'General Practitioner',
    phone: '+352 123 456 789',
    email: 'emily.watson@mediloop.lu'
  });
  const [profileImage, setProfileImage] = useState('https://images.unsplash.com/photo-1559839734-2b71ea197ec2?w=150&h=150&fit=crop');
  const [showPhotoOptions, setShowPhotoOptions] = useState(false);
  const profileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const handleProfileImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        setProfileImage(e.target?.result as string);
        setShowPhotoOptions(false);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCameraCapture = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        setProfileImage(e.target?.result as string);
        setShowPhotoOptions(false);
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Edit Profile" onBack={() => onNavigate('doctor-profile-settings')} darkMode={darkMode} />
      
      <div className="space-y-4">
        {/* Profile Picture Section */}
        <div className="flex justify-center mb-6">
          <div className="relative">
            <div 
              className="w-24 h-24 rounded-full overflow-hidden"
              style={{
                background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
                boxShadow: darkMode ? '0 8px 16px rgba(0, 0, 0, 0.3)' : '0 8px 16px rgba(0, 0, 0, 0.08)'
              }}
            >
              <img src={profileImage} alt="Profile" className="w-full h-full object-cover" />
            </div>
            <button 
              onClick={() => setShowPhotoOptions(!showPhotoOptions)}
              className="absolute bottom-0 right-0 p-2 rounded-full text-white"
              style={{
                background: 'linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212))',
                boxShadow: '0 4px 12px rgba(20, 184, 166, 0.4)'
              }}
            >
              <Camera className="w-4 h-4" />
            </button>
            
            {/* Photo Options Menu */}
            {showPhotoOptions && (
              <div 
                className="absolute top-full right-0 mt-2 rounded-2xl overflow-hidden z-10"
                style={{
                  background: darkMode ? 'rgba(17, 24, 39, 0.95)' : 'white',
                  boxShadow: '0 8px 24px rgba(0, 0, 0, 0.12)',
                  minWidth: '180px',
                  border: darkMode ? '1px solid rgba(255, 255, 255, 0.1)' : 'none'
                }}
              >
                <input
                  ref={profileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleProfileImageUpload}
                  className="hidden"
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="user"
                  onChange={handleCameraCapture}
                  className="hidden"
                />
                <button
                  onClick={() => profileInputRef.current?.click()}
                  className="w-full flex items-center gap-3 px-4 py-3 transition-colors"
                  style={{ color: darkMode ? 'white' : 'inherit' }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgb(249, 250, 251)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'transparent';
                  }}
                >
                  <Upload className="w-4 h-4 text-teal-600" />
                  <span className="text-sm">Upload Photo</span>
                </button>
                <div style={{ height: '1px', background: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)' }} />
                <button
                  onClick={() => cameraInputRef.current?.click()}
                  className="w-full flex items-center gap-3 px-4 py-3 transition-colors"
                  style={{ color: darkMode ? 'white' : 'inherit' }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgb(249, 250, 251)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'transparent';
                  }}
                >
                  <Camera className="w-4 h-4 text-teal-600" />
                  <span className="text-sm">Take Photo</span>
                </button>
              </div>
            )}
          </div>
        </div>

        <div>
          <Label className="mb-2 block" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>First Name</Label>
          <input 
            type="text" 
            value={formData.firstName}
            onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
            className="w-full p-3 rounded-xl border"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
              color: darkMode ? 'white' : 'inherit',
              borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)'
            }}
          />
        </div>

        <div>
          <Label className="mb-2 block" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Last Name</Label>
          <input 
            type="text" 
            value={formData.lastName}
            onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
            className="w-full p-3 rounded-xl border"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
              color: darkMode ? 'white' : 'inherit',
              borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)'
            }}
          />
        </div>

        <div>
          <Label className="mb-2 block" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Specialty</Label>
          <input 
            type="text" 
            value={formData.specialty}
            onChange={(e) => setFormData({ ...formData, specialty: e.target.value })}
            className="w-full p-3 rounded-xl border"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
              color: darkMode ? 'white' : 'inherit',
              borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)'
            }}
          />
        </div>

        <div>
          <Label className="mb-2 block" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Phone</Label>
          <input 
            type="tel" 
            value={formData.phone}
            onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
            className="w-full p-3 rounded-xl border"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
              color: darkMode ? 'white' : 'inherit',
              borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)'
            }}
          />
        </div>

        <div>
          <Label className="mb-2 block" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Email</Label>
          <input 
            type="email" 
            value={formData.email}
            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            className="w-full p-3 rounded-xl border"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
              color: darkMode ? 'white' : 'inherit',
              borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)'
            }}
          />
        </div>

        <Button className="w-full rounded-xl py-4 mt-6" style={{
          background: 'linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))',
          color: 'white',
          boxShadow: '0 8px 24px rgba(20, 184, 166, 0.4)'
        }}>
          <CheckCircle2 className="w-5 h-5 mr-2" />Save Changes
        </Button>
      </div>
    </div>
  );
}

export function DoctorChangePasswordScreen({ darkMode, onNavigate }: ScreenProps) {
  const [passwords, setPasswords] = useState({
    current: '',
    new: '',
    confirm: ''
  });

  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Change Password" onBack={() => onNavigate('doctor-profile-settings')} darkMode={darkMode} />
      
      <div className="mb-6 p-4 rounded-2xl" style={{
        background: 'rgba(251, 146, 60, 0.1)',
        border: `1px solid ${darkMode ? 'rgba(251, 146, 60, 0.2)' : 'rgba(251, 146, 60, 0.3)'}`
      }}>
        <div className="flex gap-3">
          <Lock className="w-5 h-5 flex-shrink-0 mt-0.5" style={{ color: 'rgb(251, 146, 60)' }} />
          <p className="text-sm" style={{ color: darkMode ? 'white' : 'inherit' }}>
            Choose a strong password with at least 8 characters, including uppercase, lowercase, numbers, and symbols.
          </p>
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <Label className="mb-2 block" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Current Password</Label>
          <input 
            type="password" 
            value={passwords.current}
            onChange={(e) => setPasswords({ ...passwords, current: e.target.value })}
            className="w-full p-3 rounded-xl border"
            placeholder="Enter current password"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
              color: darkMode ? 'white' : 'inherit',
              borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)'
            }}
          />
        </div>

        <div>
          <Label className="mb-2 block" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>New Password</Label>
          <input 
            type="password" 
            value={passwords.new}
            onChange={(e) => setPasswords({ ...passwords, new: e.target.value })}
            className="w-full p-3 rounded-xl border"
            placeholder="Enter new password"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
              color: darkMode ? 'white' : 'inherit',
              borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)'
            }}
          />
        </div>

        <div>
          <Label className="mb-2 block" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Confirm New Password</Label>
          <input 
            type="password" 
            value={passwords.confirm}
            onChange={(e) => setPasswords({ ...passwords, confirm: e.target.value })}
            className="w-full p-3 rounded-xl border"
            placeholder="Confirm new password"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
              color: darkMode ? 'white' : 'inherit',
              borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)'
            }}
          />
        </div>

        <Button className="w-full rounded-xl py-4 mt-6" style={{
          background: 'linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))',
          color: 'white',
          boxShadow: '0 8px 24px rgba(20, 184, 166, 0.4)'
        }}>
          Update Password
        </Button>
      </div>
    </div>
  );
}

export function DoctorCloseAccountScreen({ darkMode, onNavigate }: ScreenProps) {
  const [confirmText, setConfirmText] = useState('');
  const [understand, setUnderstand] = useState(false);

  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Close Account" onBack={() => onNavigate('doctor-profile-settings')} darkMode={darkMode} />
      
      <div className="mb-6 p-5 rounded-3xl" style={{
        background: 'rgba(239, 68, 68, 0.1)',
        border: '2px solid rgba(239, 68, 68, 0.3)'
      }}>
        <div className="flex gap-3 mb-4">
          <AlertCircle className="w-6 h-6 flex-shrink-0" style={{ color: 'rgb(239, 68, 68)' }} />
          <div>
            <p className="font-medium mb-2" style={{ color: 'rgb(239, 68, 68)' }}>Warning: This action is permanent!</p>
            <p className="text-sm" style={{ color: darkMode ? 'white' : 'inherit' }}>
              Closing your account will:
            </p>
          </div>
        </div>
        <ul className="text-sm space-y-2 ml-9" style={{ color: darkMode ? 'white' : 'inherit' }}>
          <li>• Delete all your patient records and medical history</li>
          <li>• Cancel all upcoming appointments</li>
          <li>• Remove your prescriptions and consultation notes</li>
          <li>• Permanently delete your profile and settings</li>
          <li>• This action cannot be undone</li>
        </ul>
      </div>

      <div className="space-y-4">
        <div className="flex items-start gap-3 p-4 rounded-2xl" style={{
          background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgb(249, 250, 251)'
        }}>
          <input 
            type="checkbox" 
            checked={understand}
            onChange={(e) => setUnderstand(e.target.checked)}
            className="mt-1"
          />
          <label className="text-sm" style={{ color: darkMode ? 'white' : 'inherit' }}>
            I understand that this action is permanent and cannot be reversed
          </label>
        </div>

        <div>
          <Label className="mb-2 block" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
            Type <span className="font-bold">DELETE</span> to confirm
          </Label>
          <input 
            type="text" 
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            className="w-full p-3 rounded-xl border"
            placeholder="Type DELETE"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
              color: darkMode ? 'white' : 'inherit',
              borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)'
            }}
          />
        </div>

        <Button 
          className="w-full rounded-xl py-4 mt-6" 
          disabled={!understand || confirmText !== 'DELETE'}
          style={{
            background: understand && confirmText === 'DELETE' 
              ? 'rgb(239, 68, 68)' 
              : darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)',
            color: understand && confirmText === 'DELETE' ? 'white' : darkMode ? 'rgb(107, 114, 128)' : 'rgb(156, 163, 175)',
            opacity: understand && confirmText === 'DELETE' ? 1 : 0.5,
            cursor: understand && confirmText === 'DELETE' ? 'pointer' : 'not-allowed'
          }}
        >
          <Trash2 className="w-5 h-5 mr-2" />Permanently Close Account
        </Button>

        <Button 
          variant="outline" 
          className="w-full rounded-xl" 
          onClick={() => onNavigate('doctor-profile-settings')}
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}

// ================================================================
// PHARMACIST ADDITIONAL SCREENS
// ================================================================

export function PharmacistEditProfileScreen({ darkMode, onNavigate }: ScreenProps) {
  const [formData, setFormData] = useState({
    firstName: 'Alex',
    lastName: 'Martinez',
    pharmacy: 'Central Pharmacy',
    phone: '+352 987 654 321',
    email: 'alex.martinez@mediloop.lu'
  });
  const [profileImage, setProfileImage] = useState('https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?w=150&h=150&fit=crop');
  const [showPhotoOptions, setShowPhotoOptions] = useState(false);
  const profileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const handleProfileImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        setProfileImage(e.target?.result as string);
        setShowPhotoOptions(false);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCameraCapture = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        setProfileImage(e.target?.result as string);
        setShowPhotoOptions(false);
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Edit Profile" onBack={() => onNavigate('pharmacist-profile-settings')} darkMode={darkMode} />
      
      <div className="space-y-4">
        {/* Profile Picture Section */}
        <div className="flex justify-center mb-6">
          <div className="relative">
            <div 
              className="w-24 h-24 rounded-full overflow-hidden"
              style={{
                background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
                boxShadow: darkMode ? '0 8px 16px rgba(0, 0, 0, 0.3)' : '0 8px 16px rgba(0, 0, 0, 0.08)'
              }}
            >
              <img src={profileImage} alt="Profile" className="w-full h-full object-cover" />
            </div>
            <button 
              onClick={() => setShowPhotoOptions(!showPhotoOptions)}
              className="absolute bottom-0 right-0 p-2 rounded-full text-white"
              style={{
                background: 'linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212))',
                boxShadow: '0 4px 12px rgba(20, 184, 166, 0.4)'
              }}
            >
              <Camera className="w-4 h-4" />
            </button>
            
            {/* Photo Options Menu */}
            {showPhotoOptions && (
              <div 
                className="absolute top-full right-0 mt-2 rounded-2xl overflow-hidden z-10"
                style={{
                  background: darkMode ? 'rgba(17, 24, 39, 0.95)' : 'white',
                  boxShadow: '0 8px 24px rgba(0, 0, 0, 0.12)',
                  minWidth: '180px',
                  border: darkMode ? '1px solid rgba(255, 255, 255, 0.1)' : 'none'
                }}
              >
                <input
                  ref={profileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleProfileImageUpload}
                  className="hidden"
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="user"
                  onChange={handleCameraCapture}
                  className="hidden"
                />
                <button
                  onClick={() => profileInputRef.current?.click()}
                  className="w-full flex items-center gap-3 px-4 py-3 transition-colors"
                  style={{ color: darkMode ? 'white' : 'inherit' }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgb(249, 250, 251)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'transparent';
                  }}
                >
                  <Upload className="w-4 h-4 text-teal-600" />
                  <span className="text-sm">Upload Photo</span>
                </button>
                <div style={{ height: '1px', background: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)' }} />
                <button
                  onClick={() => cameraInputRef.current?.click()}
                  className="w-full flex items-center gap-3 px-4 py-3 transition-colors"
                  style={{ color: darkMode ? 'white' : 'inherit' }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgb(249, 250, 251)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'transparent';
                  }}
                >
                  <Camera className="w-4 h-4 text-teal-600" />
                  <span className="text-sm">Take Photo</span>
                </button>
              </div>
            )}
          </div>
        </div>

        <div>
          <Label className="mb-2 block" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>First Name</Label>
          <input 
            type="text" 
            value={formData.firstName}
            onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
            className="w-full p-3 rounded-xl border"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
              color: darkMode ? 'white' : 'inherit',
              borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)'
            }}
          />
        </div>

        <div>
          <Label className="mb-2 block" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Last Name</Label>
          <input 
            type="text" 
            value={formData.lastName}
            onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
            className="w-full p-3 rounded-xl border"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
              color: darkMode ? 'white' : 'inherit',
              borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)'
            }}
          />
        </div>

        <div>
          <Label className="mb-2 block" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Pharmacy</Label>
          <input 
            type="text" 
            value={formData.pharmacy}
            onChange={(e) => setFormData({ ...formData, pharmacy: e.target.value })}
            className="w-full p-3 rounded-xl border"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
              color: darkMode ? 'white' : 'inherit',
              borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)'
            }}
          />
        </div>

        <div>
          <Label className="mb-2 block" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Phone</Label>
          <input 
            type="tel" 
            value={formData.phone}
            onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
            className="w-full p-3 rounded-xl border"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
              color: darkMode ? 'white' : 'inherit',
              borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)'
            }}
          />
        </div>

        <div>
          <Label className="mb-2 block" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Email</Label>
          <input 
            type="email" 
            value={formData.email}
            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            className="w-full p-3 rounded-xl border"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
              color: darkMode ? 'white' : 'inherit',
              borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)'
            }}
          />
        </div>

        <Button className="w-full rounded-xl py-4 mt-6" style={{
          background: 'linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))',
          color: 'white',
          boxShadow: '0 8px 24px rgba(20, 184, 166, 0.4)'
        }}>
          <CheckCircle2 className="w-5 h-5 mr-2" />Save Changes
        </Button>
      </div>
    </div>
  );
}

export function PharmacistChangePasswordScreen({ darkMode, onNavigate }: ScreenProps) {
  const [passwords, setPasswords] = useState({
    current: '',
    new: '',
    confirm: ''
  });

  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Change Password" onBack={() => onNavigate('pharmacist-profile-settings')} darkMode={darkMode} />
      
      <div className="mb-6 p-4 rounded-2xl" style={{
        background: 'rgba(251, 146, 60, 0.1)',
        border: `1px solid ${darkMode ? 'rgba(251, 146, 60, 0.2)' : 'rgba(251, 146, 60, 0.3)'}`
      }}>
        <div className="flex gap-3">
          <Lock className="w-5 h-5 flex-shrink-0 mt-0.5" style={{ color: 'rgb(251, 146, 60)' }} />
          <p className="text-sm" style={{ color: darkMode ? 'white' : 'inherit' }}>
            Choose a strong password with at least 8 characters, including uppercase, lowercase, numbers, and symbols.
          </p>
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <Label className="mb-2 block" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Current Password</Label>
          <input 
            type="password" 
            value={passwords.current}
            onChange={(e) => setPasswords({ ...passwords, current: e.target.value })}
            className="w-full p-3 rounded-xl border"
            placeholder="Enter current password"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
              color: darkMode ? 'white' : 'inherit',
              borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)'
            }}
          />
        </div>

        <div>
          <Label className="mb-2 block" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>New Password</Label>
          <input 
            type="password" 
            value={passwords.new}
            onChange={(e) => setPasswords({ ...passwords, new: e.target.value })}
            className="w-full p-3 rounded-xl border"
            placeholder="Enter new password"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
              color: darkMode ? 'white' : 'inherit',
              borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)'
            }}
          />
        </div>

        <div>
          <Label className="mb-2 block" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Confirm New Password</Label>
          <input 
            type="password" 
            value={passwords.confirm}
            onChange={(e) => setPasswords({ ...passwords, confirm: e.target.value })}
            className="w-full p-3 rounded-xl border"
            placeholder="Confirm new password"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
              color: darkMode ? 'white' : 'inherit',
              borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)'
            }}
          />
        </div>

        <Button className="w-full rounded-xl py-4 mt-6" style={{
          background: 'linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))',
          color: 'white',
          boxShadow: '0 8px 24px rgba(20, 184, 166, 0.4)'
        }}>
          Update Password
        </Button>
      </div>
    </div>
  );
}

export function PharmacistCloseAccountScreen({ darkMode, onNavigate }: ScreenProps) {
  const [confirmText, setConfirmText] = useState('');
  const [understand, setUnderstand] = useState(false);

  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Close Account" onBack={() => onNavigate('pharmacist-profile-settings')} darkMode={darkMode} />
      
      <div className="mb-6 p-5 rounded-3xl" style={{
        background: 'rgba(239, 68, 68, 0.1)',
        border: '2px solid rgba(239, 68, 68, 0.3)'
      }}>
        <div className="flex gap-3 mb-4">
          <AlertCircle className="w-6 h-6 flex-shrink-0" style={{ color: 'rgb(239, 68, 68)' }} />
          <div>
            <p className="font-medium mb-2" style={{ color: 'rgb(239, 68, 68)' }}>Warning: This action is permanent!</p>
            <p className="text-sm" style={{ color: darkMode ? 'white' : 'inherit' }}>
              Closing your account will:
            </p>
          </div>
        </div>
        <ul className="text-sm space-y-2 ml-9" style={{ color: darkMode ? 'white' : 'inherit' }}>
          <li>• Delete all your order history</li>
          <li>• Remove your inventory management data</li>
          <li>• Cancel all pending prescriptions</li>
          <li>• Permanently delete your profile and settings</li>
          <li>• This action cannot be undone</li>
        </ul>
      </div>

      <div className="space-y-4">
        <div className="flex items-start gap-3 p-4 rounded-2xl" style={{
          background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgb(249, 250, 251)'
        }}>
          <input 
            type="checkbox" 
            checked={understand}
            onChange={(e) => setUnderstand(e.target.checked)}
            className="mt-1"
          />
          <label className="text-sm" style={{ color: darkMode ? 'white' : 'inherit' }}>
            I understand that this action is permanent and cannot be reversed
          </label>
        </div>

        <div>
          <Label className="mb-2 block" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
            Type <span className="font-bold">DELETE</span> to confirm
          </Label>
          <input 
            type="text" 
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            className="w-full p-3 rounded-xl border"
            placeholder="Type DELETE"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
              color: darkMode ? 'white' : 'inherit',
              borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)'
            }}
          />
        </div>

        <Button 
          className="w-full rounded-xl py-4 mt-6" 
          disabled={!understand || confirmText !== 'DELETE'}
          style={{
            background: understand && confirmText === 'DELETE' 
              ? 'rgb(239, 68, 68)' 
              : darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)',
            color: understand && confirmText === 'DELETE' ? 'white' : darkMode ? 'rgb(107, 114, 128)' : 'rgb(156, 163, 175)',
            opacity: understand && confirmText === 'DELETE' ? 1 : 0.5,
            cursor: understand && confirmText === 'DELETE' ? 'pointer' : 'not-allowed'
          }}
        >
          <Trash2 className="w-5 h-5 mr-2" />Permanently Close Account
        </Button>

        <Button 
          variant="outline" 
          className="w-full rounded-xl" 
          onClick={() => onNavigate('pharmacist-profile-settings')}
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}
