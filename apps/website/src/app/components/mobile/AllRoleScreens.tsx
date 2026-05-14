// This file contains all Doctor, Pharmacist, and additional Patient screen components
// These are placeholder screens ready to be connected to your backend API

import { useState } from 'react';
import { Calendar, Users, Pill, FileText, Video, User, Clock, Phone, Search, ChevronLeft, Camera, CheckCircle2, Settings, BarChart3, PenTool, Send, Package, MapPin, Activity, Heart, Stethoscope, Building2, Lock, Trash2, Edit, Plus, Minus, ShoppingCart, AlertCircle, X, HelpCircle, MessageSquare, Gift, Share2, Copy, Trophy, Star, Bell, ShieldCheck, FileImage } from 'lucide-react';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Separator } from '../ui/separator';
import { LoyaltyReferralSection } from './LoyaltyReferralComponents';
import { DigitalSignatureStampScreen } from './DigitalSignatureStampScreen';
import { MedicalImageryViewer } from './MedicalImageryViewer';
import { ProfileHeader, ProfileMenuGroup, RewardCard } from './ProfileComponents';

type ScreenType = string;

interface ScreenProps {
  darkMode: boolean;
  onNavigate: (screen: ScreenType) => void;
}

// Reusable Screen Header Component
export function ScreenHeader({ title, onBack, darkMode }: { title: string; onBack: () => void; darkMode: boolean }) {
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
// DOCTOR SCREENS
// ================================================================

export function DoctorAppointmentsScreen({ darkMode, onNavigate }: ScreenProps) {
  const appointments = [
    { time: '09:00', patient: 'John Smith', type: 'In-person', reason: 'Annual Checkup' },
    { time: '10:00', patient: 'Emma Wilson', type: 'Video', reason: 'Follow-up', upcoming: true },
    { time: '14:00', patient: 'Robert Lee', type: 'In-person', reason: 'Lab Results' },
  ];

  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Appointments" onBack={() => onNavigate('doctor-dashboard')} darkMode={darkMode} />
      <div className="space-y-4">
        {appointments.map((apt, i) => (
          <div key={i} className="p-5 rounded-3xl" style={{
            background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
            boxShadow: darkMode ? '0 8px 16px rgba(0, 0, 0, 0.3)' : '0 8px 16px rgba(0, 0, 0, 0.08)'
          }}>
            <div className="flex justify-between mb-3">
              <div>
                <p className="font-medium" style={{ color: darkMode ? 'white' : 'inherit' }}>{apt.patient}</p>
                <p className="text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
                  {apt.time} • {apt.type}
                </p>
              </div>
              {apt.upcoming && <Badge style={{ background: 'rgba(239, 68, 68, 0.2)', color: 'rgb(239, 68, 68)' }}>In 15 min</Badge>}
            </div>
            <p className="text-sm mb-3" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>{apt.reason}</p>
            <div className="flex gap-2">
              {apt.type === 'Video' && apt.upcoming && (
                <Button className="flex-1 rounded-xl" style={{
                  background: 'linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))',
                  color: 'white'
                }} onClick={() => onNavigate('doctor-video-call')}>
                  <Video className="w-4 h-4 mr-2" />Start Call
                </Button>
              )}
              <Button variant="outline" className="flex-1 rounded-xl" onClick={() => onNavigate('doctor-patient-detail')}>
                View Details
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DoctorPatientsScreen({ darkMode, onNavigate }: ScreenProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const patients = [
    { name: 'John Smith', age: 45, condition: 'Diabetes Type 2' },
    { name: 'Emma Wilson', age: 32, condition: 'Hypertension' },
    { name: 'Robert Lee', age: 58, condition: 'High Cholesterol' },
  ];

  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="My Patients" onBack={() => onNavigate('doctor-dashboard')} darkMode={darkMode} />
      
      {/* Search Bar */}
      <div className="mb-6">
        <div className="flex items-center gap-3 p-4 rounded-2xl" style={{
          background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
          boxShadow: darkMode ? '0 4px 12px rgba(0, 0, 0, 0.3)' : '0 4px 12px rgba(0, 0, 0, 0.08)'
        }}>
          <Search className="w-5 h-5" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }} />
          <input 
            type="text" 
            placeholder="Search patients..." 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="flex-1 bg-transparent outline-none"
            style={{ color: darkMode ? 'white' : 'inherit' }}
          />
        </div>
      </div>

      <div className="space-y-4">
        {patients.map((p, i) => (
          <div key={i} className="p-5 rounded-3xl cursor-pointer" style={{
            background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
            boxShadow: darkMode ? '0 8px 16px rgba(0, 0, 0, 0.3)' : '0 8px 16px rgba(0, 0, 0, 0.08)'
          }} onClick={() => onNavigate('doctor-patient-detail')}>
            <p className="font-medium mb-1" style={{ color: darkMode ? 'white' : 'inherit' }}>{p.name}</p>
            <p className="text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
              {p.age} years • {p.condition}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DoctorPrescriptionsListScreen({ darkMode, onNavigate }: ScreenProps) {
  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Prescriptions" onBack={() => onNavigate('doctor-dashboard')} darkMode={darkMode} />
      <div className="text-center py-12">
        <Pill className="w-16 h-16 mx-auto mb-4" style={{ color: 'rgb(20, 184, 166)' }} />
        <p className="mb-6" style={{ color: darkMode ? 'white' : 'inherit' }}>Prescription history will appear here</p>
        <Button className="rounded-xl" style={{
          background: 'linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))',
          color: 'white'
        }} onClick={() => onNavigate('doctor-write-prescription')}>
          <Plus className="w-4 h-4 mr-2" />Write New Prescription
        </Button>
      </div>
    </div>
  );
}

// ENHANCED DOCTOR SETTINGS SCREEN - Now uses reusable components
export function DoctorProfileSettingsScreen({ darkMode, onNavigate }: ScreenProps) {
  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Profile & Settings" onBack={() => onNavigate('doctor-dashboard')} darkMode={darkMode} />
      
      {/* Profile Header - Using Reusable Component */}
      <ProfileHeader
        darkMode={darkMode}
        avatarFallback="EW"
        name="Dr. Emily Watson"
        subtitle="General Practitioner"
        userId="ID: ML-DOC-5824"
        onEditProfile={() => onNavigate('doctor-edit-profile')}
      />

      {/* Professional Settings - Using Grouped Component */}
      <ProfileMenuGroup
        darkMode={darkMode}
        title="Professional Settings"
        items={[
          { icon: Calendar, label: 'Manage Availability', color: 'rgb(20, 184, 166)', screen: 'doctor-availability' as ScreenType },
          { icon: PenTool, label: 'Digital Signature', color: 'rgb(59, 130, 246)', screen: 'doctor-signature' as ScreenType },
          { icon: BarChart3, label: 'Analytics & Statistics', color: 'rgb(168, 85, 247)', screen: 'doctor-analytics' as ScreenType }
        ]}
        onNavigate={onNavigate}
      />

      {/* Rewards - Using Reusable Component */}
      <RewardCard darkMode={darkMode} onNavigate={onNavigate} />

      {/* Settings - Using Grouped Component */}
      <ProfileMenuGroup
        darkMode={darkMode}
        title="Settings"
        items={[
          { icon: Bell, label: 'Notifications', screen: 'notifications-settings' as ScreenType },
          { icon: ShieldCheck, label: 'Privacy & Security', screen: 'privacy-settings' as ScreenType },
          { icon: Lock, label: 'Change Password', color: 'rgb(251, 146, 60)', screen: 'doctor-change-password' as ScreenType }
        ]}
        onNavigate={onNavigate}
      />

      {/* Support - Using Grouped Component */}
      <ProfileMenuGroup
        darkMode={darkMode}
        title="Support"
        items={[
          { icon: HelpCircle, label: 'Help Center', screen: 'help-center' as ScreenType },
          { icon: MessageSquare, label: 'Contact Support', screen: 'contact-support' as ScreenType }
        ]}
        onNavigate={onNavigate}
      />
    </div>
  );
}

export function DoctorPatientDetailScreen({ darkMode, onNavigate }: ScreenProps) {
  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Patient Details" onBack={() => onNavigate('doctor-patients')} darkMode={darkMode} />
      
      {/* Patient Info */}
      <div className="mb-6 p-5 rounded-3xl" style={{
        background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
        boxShadow: darkMode ? '0 8px 16px rgba(0, 0, 0, 0.3)' : '0 8px 16px rgba(0, 0, 0, 0.08)'
      }}>
        <p className="font-medium mb-2 text-lg" style={{ color: darkMode ? 'white' : 'inherit' }}>John Smith</p>
        <p className="text-sm mb-4" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
          45 years old • Male<br/>
          CNS: 1234 5678 9012
        </p>
        
        <div className="grid grid-cols-2 gap-3 mb-4">
          <div className="p-3 rounded-xl" style={{ background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgb(249, 250, 251)' }}>
            <p className="text-xs mb-1" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Last Visit</p>
            <p className="text-sm font-medium" style={{ color: darkMode ? 'white' : 'inherit' }}>Dec 15, 2024</p>
          </div>
          <div className="p-3 rounded-xl" style={{ background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgb(249, 250, 251)' }}>
            <p className="text-xs mb-1" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Condition</p>
            <p className="text-sm font-medium" style={{ color: darkMode ? 'white' : 'inherit' }}>Diabetes Type 2</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 mb-3">
          <Button className="rounded-xl" style={{
            background: 'linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))',
            color: 'white'
          }} onClick={() => onNavigate('doctor-write-prescription')}>
            <Pill className="w-4 h-4 mr-2" />Prescribe
          </Button>
          <Button variant="outline" className="rounded-xl" onClick={() => onNavigate('doctor-consultation-notes')}>
            <FileText className="w-4 h-4 mr-2" />Notes
          </Button>
        </div>
        
        {/* Medical Imagery Access */}
        <Button 
          variant="outline" 
          className="w-full rounded-xl" 
          onClick={() => onNavigate('doctor-patient-imagery')}
          style={{
            borderColor: darkMode ? 'rgba(99, 102, 241, 0.3)' : 'rgba(99, 102, 241, 0.2)',
            color: darkMode ? 'rgb(99, 102, 241)' : 'rgb(99, 102, 241)'
          }}
        >
          <FileImage className="w-4 h-4 mr-2" />View Medical Imagery
        </Button>
      </div>

      {/* Medical History */}
      <h3 className="text-lg mb-3" style={{ color: darkMode ? 'white' : 'inherit' }}>Medical History</h3>
      <div className="space-y-3">
        {['Hypertension (2019)', 'Appendectomy (2015)', 'Seasonal Allergies'].map((item, i) => (
          <div key={i} className="p-4 rounded-3xl" style={{
            background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
            boxShadow: darkMode ? '0 4px 12px rgba(0, 0, 0, 0.3)' : '0 4px 12px rgba(0, 0, 0, 0.08)'
          }}>
            <p className="text-sm" style={{ color: darkMode ? 'white' : 'inherit' }}>{item}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

// ENHANCED DOCTOR WRITE PRESCRIPTION WITH AUTOCOMPLETE
export function DoctorWritePrescriptionScreen({ darkMode, onNavigate }: ScreenProps) {
  const [medications, setMedications] = useState<Array<{
    name: string;
    dose: string;
    frequency: string;
    duration: string;
  }>>([]);
  const [currentMed, setCurrentMed] = useState({ name: '', dose: '', frequency: '', duration: '' });
  const [searchQuery, setSearchQuery] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);

  // Mock medication database (will be replaced by API call)
  const medicationDatabase = [
    'Amoxicillin 500mg',
    'Ibuprofen 400mg',
    'Metformin 500mg',
    'Lisinopril 10mg',
    'Atorvastatin 20mg',
    'Omeprazole 20mg',
    'Levothyroxine 50mcg',
    'Amlodipine 5mg'
  ];

  const filteredMeds = medicationDatabase.filter(med => 
    med.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const addMedication = () => {
    if (currentMed.name && currentMed.dose && currentMed.frequency) {
      setMedications([...medications, currentMed]);
      setCurrentMed({ name: '', dose: '', frequency: '', duration: '' });
      setSearchQuery('');
    }
  };

  const removeMedication = (index: number) => {
    setMedications(medications.filter((_, i) => i !== index));
  };

  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Write Prescription" onBack={() => onNavigate('doctor-patient-detail')} darkMode={darkMode} />
      
      {/* Patient Info Banner */}
      <div className="mb-6 p-4 rounded-2xl" style={{
        background: 'rgba(20, 184, 166, 0.1)',
        border: `1px solid ${darkMode ? 'rgba(20, 184, 166, 0.2)' : 'rgba(20, 184, 166, 0.3)'}`
      }}>
        <p className="text-sm font-medium" style={{ color: darkMode ? 'white' : 'inherit' }}>Prescription for: John Smith</p>
        <p className="text-xs" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>45 years • CNS: 1234 5678 9012</p>
      </div>

      {/* Medication Search with Autocomplete */}
      <div className="mb-6">
        <Label className="mb-2 block" style={{ color: darkMode ? 'white' : 'inherit' }}>Search Medication</Label>
        <div className="relative">
          <div className="flex items-center gap-3 p-4 rounded-2xl" style={{
            background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
            boxShadow: darkMode ? '0 4px 12px rgba(0, 0, 0, 0.3)' : '0 4px 12px rgba(0, 0, 0, 0.08)'
          }}>
            <Search className="w-5 h-5" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }} />
            <input 
              type="text" 
              placeholder="Type medication name..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setShowSuggestions(true);
              }}
              onFocus={() => setShowSuggestions(true)}
              className="flex-1 bg-transparent outline-none"
              style={{ color: darkMode ? 'white' : 'inherit' }}
            />
          </div>
          
          {/* Autocomplete Suggestions */}
          {showSuggestions && searchQuery && filteredMeds.length > 0 && (
            <div className="absolute top-full left-0 right-0 mt-2 rounded-2xl overflow-hidden z-10" style={{
              background: darkMode ? 'rgba(15, 23, 42, 0.98)' : 'white',
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.2)',
              border: darkMode ? '1px solid rgba(255, 255, 255, 0.1)' : '1px solid rgb(229, 231, 235)',
              maxHeight: '200px',
              overflowY: 'auto'
            }}>
              {filteredMeds.map((med, i) => (
                <button
                  key={i}
                  className="w-full p-3 text-left hover:bg-opacity-80 transition-colors"
                  style={{
                    background: darkMode ? 'transparent' : 'white',
                    color: darkMode ? 'white' : 'inherit',
                    borderBottom: i < filteredMeds.length - 1 ? `1px solid ${darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgb(243, 244, 246)'}` : 'none'
                  }}
                  onClick={() => {
                    setCurrentMed({ ...currentMed, name: med });
                    setSearchQuery(med);
                    setShowSuggestions(false);
                  }}
                >
                  {med}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Medication Details Form */}
      {searchQuery && (
        <div className="mb-6 p-5 rounded-3xl space-y-4" style={{
          background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
          boxShadow: darkMode ? '0 8px 16px rgba(0, 0, 0, 0.3)' : '0 8px 16px rgba(0, 0, 0, 0.08)'
        }}>
          <div>
            <Label className="mb-2 block text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Dosage</Label>
            <input 
              type="text" 
              placeholder="e.g., 500mg"
              value={currentMed.dose}
              onChange={(e) => setCurrentMed({ ...currentMed, dose: e.target.value })}
              className="w-full p-3 rounded-xl bg-transparent border"
              style={{ 
                color: darkMode ? 'white' : 'inherit',
                borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)'
              }}
            />
          </div>
          
          <div>
            <Label className="mb-2 block text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Frequency</Label>
            <input 
              type="text" 
              placeholder="e.g., 3 times daily"
              value={currentMed.frequency}
              onChange={(e) => setCurrentMed({ ...currentMed, frequency: e.target.value })}
              className="w-full p-3 rounded-xl bg-transparent border"
              style={{ 
                color: darkMode ? 'white' : 'inherit',
                borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)'
              }}
            />
          </div>
          
          <div>
            <Label className="mb-2 block text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Duration</Label>
            <input 
              type="text" 
              placeholder="e.g., 7 days"
              value={currentMed.duration}
              onChange={(e) => setCurrentMed({ ...currentMed, duration: e.target.value })}
              className="w-full p-3 rounded-xl bg-transparent border"
              style={{ 
                color: darkMode ? 'white' : 'inherit',
                borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)'
              }}
            />
          </div>

          <Button 
            className="w-full rounded-xl" 
            variant="outline"
            onClick={addMedication}
          >
            <Plus className="w-4 h-4 mr-2" />Add Medication
          </Button>
        </div>
      )}

      {/* Added Medications List */}
      {medications.length > 0 && (
        <>
          <h3 className="text-lg mb-3" style={{ color: darkMode ? 'white' : 'inherit' }}>Prescription Items ({medications.length})</h3>
          <div className="space-y-3 mb-6">
            {medications.map((med, i) => (
              <div key={i} className="p-4 rounded-3xl" style={{
                background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
                boxShadow: darkMode ? '0 4px 12px rgba(0, 0, 0, 0.3)' : '0 4px 12px rgba(0, 0, 0, 0.08)'
              }}>
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <p className="font-medium mb-1" style={{ color: darkMode ? 'white' : 'inherit' }}>{med.name}</p>
                    <p className="text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
                      {med.dose} • {med.frequency} • {med.duration}
                    </p>
                  </div>
                  <button onClick={() => removeMedication(i)}>
                    <X className="w-5 h-5" style={{ color: 'rgb(239, 68, 68)' }} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Send to Pharmacy */}
          <Button className="w-full rounded-xl py-4" style={{
            background: 'linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))',
            color: 'white',
            boxShadow: '0 8px 24px rgba(20, 184, 166, 0.4)'
          }}>
            <Send className="w-5 h-5 mr-2" />Send to Patient's Pharmacy
          </Button>
        </>
      )}
    </div>
  );
}

export function DoctorConsultationNotesScreen({ darkMode, onNavigate }: ScreenProps) {
  const [notes, setNotes] = useState('');
  
  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Consultation Notes" onBack={() => onNavigate('doctor-appointments')} darkMode={darkMode} />
      
      <div className="mb-4 p-4 rounded-2xl" style={{
        background: 'rgba(20, 184, 166, 0.1)',
        border: `1px solid ${darkMode ? 'rgba(20, 184, 166, 0.2)' : 'rgba(20, 184, 166, 0.3)'}`
      }}>
        <p className="text-sm font-medium" style={{ color: darkMode ? 'white' : 'inherit' }}>John Smith • Dec 29, 2024</p>
        <p className="text-xs" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Annual Checkup • 09:00 AM</p>
      </div>

      <textarea 
        placeholder="Add consultation notes, observations, diagnoses, treatment plans..."
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        className="w-full h-80 p-4 rounded-3xl border resize-none"
        style={{
          background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
          color: darkMode ? 'white' : 'inherit',
          borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)'
        }}
      />
      
      <Button className="w-full mt-4 rounded-xl py-4" style={{
        background: 'linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))',
        color: 'white'
      }}>
        <CheckCircle2 className="w-5 h-5 mr-2" />Save Notes
      </Button>
    </div>
  );
}

export function DoctorVideoCallScreen({ darkMode, onNavigate }: ScreenProps) {
  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Video Consultation" onBack={() => onNavigate('doctor-appointments')} darkMode={darkMode} />
      
      <div className="text-center py-20">
        <div className="w-32 h-32 mx-auto mb-8 rounded-full flex items-center justify-center" style={{
          background: 'linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))',
          boxShadow: '0 20px 40px rgba(20, 184, 166, 0.4)'
        }}>
          <Video className="w-16 h-16 text-white" />
        </div>
        
        <p className="text-xl mb-2" style={{ color: darkMode ? 'white' : 'inherit' }}>Video Call with Emma Wilson</p>
        <p className="text-sm mb-8" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
          Secure end-to-end encrypted consultation
        </p>
        
        <Button className="rounded-xl px-12 py-4 text-lg" style={{
          background: 'linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))',
          color: 'white',
          boxShadow: '0 8px 24px rgba(20, 184, 166, 0.4)'
        }}>
          <Video className="w-6 h-6 mr-3" />Start Video Call
        </Button>
      </div>
    </div>
  );
}

export function DoctorAvailabilityScreen({ darkMode, onNavigate }: ScreenProps) {
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
  
  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Manage Availability" onBack={() => onNavigate('doctor-profile-settings')} darkMode={darkMode} />
      
      <div className="space-y-4">
        {days.map((day) => (
          <div key={day} className="p-5 rounded-3xl" style={{
            background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
            boxShadow: darkMode ? '0 8px 16px rgba(0, 0, 0, 0.3)' : '0 8px 16px rgba(0, 0, 0, 0.08)'
          }}>
            <p className="font-medium mb-3" style={{ color: darkMode ? 'white' : 'inherit' }}>{day}</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs mb-1 block" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Start</Label>
                <input 
                  type="time" 
                  defaultValue="09:00"
                  className="w-full p-2 rounded-xl border text-sm"
                  style={{
                    background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgb(249, 250, 251)',
                    color: darkMode ? 'white' : 'inherit',
                    borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)'
                  }}
                />
              </div>
              <div>
                <Label className="text-xs mb-1 block" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>End</Label>
                <input 
                  type="time" 
                  defaultValue="17:00"
                  className="w-full p-2 rounded-xl border text-sm"
                  style={{
                    background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgb(249, 250, 251)',
                    color: darkMode ? 'white' : 'inherit',
                    borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)'
                  }}
                />
              </div>
            </div>
          </div>
        ))}
        
        <Button className="w-full rounded-xl py-4 mt-6" style={{
          background: 'linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))',
          color: 'white'
        }}>
          Save Availability
        </Button>
      </div>
    </div>
  );
}

export function DoctorAnalyticsScreen({ darkMode, onNavigate }: ScreenProps) {
  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Analytics" onBack={() => onNavigate('doctor-profile-settings')} darkMode={darkMode} />
      
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          {[
            { label: 'Total Patients', value: '284', color: 'rgb(20, 184, 166)' },
            { label: 'This Month', value: '42', color: 'rgb(59, 130, 246)' },
            { label: 'Prescriptions', value: '156', color: 'rgb(168, 85, 247)' },
            { label: 'Video Calls', value: '89', color: 'rgb(251, 146, 60)' }
          ].map((stat, i) => (
            <div key={i} className="p-5 rounded-3xl text-center" style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
              boxShadow: darkMode ? '0 8px 16px rgba(0, 0, 0, 0.3)' : '0 8px 16px rgba(0, 0, 0, 0.08)'
            }}>
              <p className="text-4xl font-bold mb-2" style={{ color: stat.color }}>{stat.value}</p>
              <p className="text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>{stat.label}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function DoctorSignatureScreen({ darkMode, onNavigate }: ScreenProps) {
  // Use the comprehensive Digital Signature & Stamp Screen
  return <DigitalSignatureStampScreen darkMode={darkMode} onNavigate={onNavigate} />;
}

// ================================================================
// PHARMACIST SCREENS  
// ================================================================

export function PharmacistOrdersScreen({ darkMode, onNavigate }: ScreenProps) {
  const orders = [
    { id: 'RX-1247', patient: 'Emma Wilson', items: 2, status: 'Pending', urgent: true },
    { id: 'RX-1248', patient: 'Robert Lee', items: 1, status: 'Preparing', urgent: false },
    { id: 'RX-1249', patient: 'Lisa Brown', items: 3, status: 'Ready', urgent: false },
  ];

  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Orders" onBack={() => onNavigate('pharmacist-dashboard')} darkMode={darkMode} />
      <div className="space-y-4">
        {orders.map((order) => (
          <div key={order.id} className="p-5 rounded-3xl cursor-pointer transition-all hover:scale-[1.02]" style={{
            background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
            boxShadow: darkMode ? '0 8px 16px rgba(0, 0, 0, 0.3)' : '0 8px 16px rgba(0, 0, 0, 0.08)'
          }} onClick={() => onNavigate('pharmacist-order-detail')}>
            <div className="flex justify-between mb-3">
              <div>
                <p className="font-medium" style={{ color: darkMode ? 'white' : 'inherit' }}>{order.patient}</p>
                <p className="text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
                  {order.id} • {order.items} items
                </p>
              </div>
              {order.urgent && <Badge style={{ background: 'rgba(239, 68, 68, 0.2)', color: 'rgb(239, 68, 68)', border: 'none' }}>Urgent</Badge>}
            </div>
            <Badge style={{ 
              background: order.status === 'Ready' ? 'rgba(34, 197, 94, 0.2)' : 'rgba(251, 191, 36, 0.2)',
              color: order.status === 'Ready' ? 'rgb(34, 197, 94)' : 'rgb(251, 191, 36)',
              border: 'none'
            }}>{order.status}</Badge>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PharmacistPrescriptionsScreen({ darkMode, onNavigate }: ScreenProps) {
  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Prescriptions" onBack={() => onNavigate('pharmacist-dashboard')} darkMode={darkMode} />
      <div className="text-center py-12">
        <FileText className="w-16 h-16 mx-auto mb-4" style={{ color: 'rgb(20, 184, 166)' }} />
        <p style={{ color: darkMode ? 'white' : 'inherit' }}>Incoming prescriptions will appear here</p>
      </div>
    </div>
  );
}

// ENHANCED PHARMACIST INVENTORY (Like Products Page)
export function PharmacistInventoryScreen({ darkMode, onNavigate }: ScreenProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'prescription' | 'parapharmacy'>('all');
  
  // Mock inventory (will be replaced by API call to medical databank)
  const inventory = [
    { name: 'Amoxicillin 500mg', category: 'Antibiotic', stock: 245, type: 'prescription', status: 'In Stock' },
    { name: 'Ibuprofen 400mg', category: 'Painkiller', stock: 89, type: 'prescription', status: 'Low Stock' },
    { name: 'Metformin 500mg', category: 'Diabetes', stock: 412, type: 'prescription', status: 'In Stock' },
    { name: 'Vitamin D3 1000 IU', category: 'Supplement', stock: 0, type: 'parapharmacy', status: 'Out of Stock' },
    { name: 'Hand Sanitizer 500ml', category: 'Hygiene', stock: 156, type: 'parapharmacy', status: 'In Stock' },
  ];

  const filteredInventory = inventory.filter(item => {
    const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = filterType === 'all' || item.type === filterType;
    return matchesSearch && matchesType;
  });

  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Inventory" onBack={() => onNavigate('pharmacist-dashboard')} darkMode={darkMode} />
      
      {/* Search Bar */}
      <div className="mb-4">
        <div className="flex items-center gap-3 p-4 rounded-2xl" style={{
          background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
          boxShadow: darkMode ? '0 4px 12px rgba(0, 0, 0, 0.3)' : '0 4px 12px rgba(0, 0, 0, 0.08)'
        }}>
          <Search className="w-5 h-5" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }} />
          <input 
            type="text" 
            placeholder="Search medications..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="flex-1 bg-transparent outline-none"
            style={{ color: darkMode ? 'white' : 'inherit' }}
          />
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex gap-2 mb-6">
        {[
          { id: 'all' as const, label: 'All' },
          { id: 'prescription' as const, label: 'Prescription' },
          { id: 'parapharmacy' as const, label: 'Parapharmacy' }
        ].map((filter) => (
          <button
            key={filter.id}
            onClick={() => setFilterType(filter.id)}
            className="flex-1 py-2 px-4 rounded-xl text-sm transition-all"
            style={{
              background: filterType === filter.id 
                ? 'linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))'
                : darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgb(243, 244, 246)',
              color: filterType === filter.id ? 'white' : darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)',
              border: 'none',
              fontWeight: filterType === filter.id ? '600' : '400'
            }}
          >
            {filter.label}
          </button>
        ))}
      </div>

      {/* Inventory List */}
      <div className="space-y-4">
        {filteredInventory.map((item, i) => (
          <div key={i} className="p-5 rounded-3xl" style={{
            background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
            boxShadow: darkMode ? '0 8px 16px rgba(0, 0, 0, 0.3)' : '0 8px 16px rgba(0, 0, 0, 0.08)'
          }}>
            <div className="flex justify-between items-start mb-2">
              <div>
                <p className="font-medium mb-1" style={{ color: darkMode ? 'white' : 'inherit' }}>{item.name}</p>
                <p className="text-xs mb-1" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
                  {item.category}
                </p>
                <p className="text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
                  Stock: <span style={{ 
                    color: item.stock === 0 ? 'rgb(239, 68, 68)' : item.stock < 100 ? 'rgb(251, 191, 36)' : 'rgb(34, 197, 94)',
                    fontWeight: '600'
                  }}>{item.stock}</span> units
                </p>
              </div>
              <Badge style={{
                background: item.status === 'Out of Stock' 
                  ? 'rgba(239, 68, 68, 0.2)' 
                  : item.status === 'Low Stock' 
                    ? 'rgba(251, 191, 36, 0.2)' 
                    : 'rgba(34, 197, 94, 0.2)',
                color: item.status === 'Out of Stock' 
                  ? 'rgb(239, 68, 68)' 
                  : item.status === 'Low Stock' 
                    ? 'rgb(251, 191, 36)' 
                    : 'rgb(34, 197, 94)',
                border: 'none'
              }}>
                {item.status}
              </Badge>
            </div>
            <Badge className="text-xs" style={{
              background: item.type === 'prescription' ? 'rgba(168, 85, 247, 0.2)' : 'rgba(59, 130, 246, 0.2)',
              color: item.type === 'prescription' ? 'rgb(168, 85, 247)' : 'rgb(59, 130, 246)',
              border: 'none'
            }}>
              {item.type === 'prescription' ? 'Prescription Required' : 'Parapharmacy'}
            </Badge>
          </div>
        ))}
      </div>
    </div>
  );
}

// ENHANCED PHARMACIST SETTINGS - Now uses reusable components
export function PharmacistProfileSettingsScreen({ darkMode, onNavigate }: ScreenProps) {
  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Profile & Settings" onBack={() => onNavigate('pharmacist-dashboard')} darkMode={darkMode} />
      
      {/* Profile Header - Using Reusable Component */}
      <ProfileHeader
        darkMode={darkMode}
        avatarFallback="AM"
        name="Alex Martinez"
        subtitle="Pharmacist"
        userId="ID: ML-PHARM-3291"
        onEditProfile={() => onNavigate('pharmacist-edit-profile')}
      />

      {/* Pharmacy Operations - Using Grouped Component */}
      <ProfileMenuGroup
        darkMode={darkMode}
        title="Pharmacy Operations"
        items={[
          { icon: Package, label: 'Manage Inventory', color: 'rgb(20, 184, 166)', screen: 'pharmacist-inventory' as ScreenType },
          { icon: BarChart3, label: 'Sales Analytics', color: 'rgb(168, 85, 247)', screen: 'pharmacist-analytics' as ScreenType }
        ]}
        onNavigate={onNavigate}
      />

      {/* Rewards - Using Reusable Component */}
      <RewardCard darkMode={darkMode} onNavigate={onNavigate} />

      {/* Settings - Using Grouped Component */}
      <ProfileMenuGroup
        darkMode={darkMode}
        title="Settings"
        items={[
          { icon: Bell, label: 'Notifications', screen: 'notifications-settings' as ScreenType },
          { icon: ShieldCheck, label: 'Privacy & Security', screen: 'privacy-settings' as ScreenType },
          { icon: Lock, label: 'Change Password', color: 'rgb(251, 146, 60)', screen: 'pharmacist-change-password' as ScreenType }
        ]}
        onNavigate={onNavigate}
      />

      {/* Support - Using Grouped Component */}
      <ProfileMenuGroup
        darkMode={darkMode}
        title="Support"
        items={[
          { icon: HelpCircle, label: 'Help Center', screen: 'help-center' as ScreenType },
          { icon: MessageSquare, label: 'Contact Support', screen: 'contact-support' as ScreenType }
        ]}
        onNavigate={onNavigate}
      />
    </div>
  );
}

export function PharmacistOrderDetailScreen({ darkMode, onNavigate }: ScreenProps) {
  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Order Details" onBack={() => onNavigate('pharmacist-orders')} darkMode={darkMode} />
      
      {/* Order Header */}
      <div className="mb-6 p-5 rounded-3xl" style={{
        background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
        boxShadow: darkMode ? '0 8px 16px rgba(0, 0, 0, 0.3)' : '0 8px 16px rgba(0, 0, 0, 0.08)'
      }}>
        <div className="flex justify-between items-start mb-4">
          <div>
            <p className="text-lg font-medium mb-1" style={{ color: darkMode ? 'white' : 'inherit' }}>RX-1247</p>
            <p className="text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Emma Wilson</p>
            <p className="text-xs mt-1" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>CNS: 9876 5432 1098</p>
          </div>
          <Badge style={{ background: 'rgba(239, 68, 68, 0.2)', color: 'rgb(239, 68, 68)', border: 'none' }}>Urgent</Badge>
        </div>

        {/* Prescribed By */}
        <div className="p-3 rounded-xl mb-4" style={{ background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgb(249, 250, 251)' }}>
          <p className="text-xs mb-1" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Prescribed by</p>
          <p className="text-sm font-medium" style={{ color: darkMode ? 'white' : 'inherit' }}>Dr. Emily Watson</p>
          <p className="text-xs" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Dec 29, 2024 • 10:30 AM</p>
        </div>

        <Button className="w-full rounded-xl" style={{
          background: 'linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))',
          color: 'white'
        }} onClick={() => onNavigate('pharmacist-prepare-order')}>
          <Package className="w-4 h-4 mr-2" />Start Preparing Order
        </Button>
      </div>

      {/* Prescription Items */}
      <h3 className="text-lg mb-3" style={{ color: darkMode ? 'white' : 'inherit' }}>Prescription Items (2)</h3>
      <div className="space-y-3">
        {[
          { name: 'Amoxicillin 500mg', dose: '1 tablet', frequency: '3 times daily', duration: '7 days' },
          { name: 'Ibuprofen 400mg', dose: '1 tablet', frequency: 'As needed', duration: '14 days' }
        ].map((item, i) => (
          <div key={i} className="p-4 rounded-3xl" style={{
            background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
            boxShadow: darkMode ? '0 4px 12px rgba(0, 0, 0, 0.3)' : '0 4px 12px rgba(0, 0, 0, 0.08)'
          }}>
            <p className="font-medium mb-2" style={{ color: darkMode ? 'white' : 'inherit' }}>{item.name}</p>
            <p className="text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
              {item.dose} • {item.frequency} • {item.duration}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

// ENHANCED PHARMACIST PREPARE ORDER (With Stock Checking & Cart)
export function PharmacistPrepareOrderScreen({ darkMode, onNavigate }: ScreenProps) {
  const [cart, setCart] = useState<Array<{name: string; quantity: number; stock: number}>>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showInventory, setShowInventory] = useState(false);

  // Mock inventory database (will be API call)
  const inventory = [
    { name: 'Amoxicillin 500mg x30', stock: 245, inStock: true },
    { name: 'Ibuprofen 400mg x20', stock: 89, inStock: true },
    { name: 'Metformin 500mg x60', stock: 0, inStock: false },
  ];

  const prescriptionItems = [
    { name: 'Amoxicillin 500mg x30', required: true },
    { name: 'Ibuprofen 400mg x20', required: true }
  ];

  const addToCart = (item: {name: string; stock: number}) => {
    const existing = cart.find(c => c.name === item.name);
    if (existing) {
      setCart(cart.map(c => c.name === item.name ? { ...c, quantity: c.quantity + 1 } : c));
    } else {
      setCart([...cart, { name: item.name, quantity: 1, stock: item.stock }]);
    }
  };

  const updateQuantity = (name: string, delta: number) => {
    setCart(cart.map(item => 
      item.name === name 
        ? { ...item, quantity: Math.max(0, Math.min(item.stock, item.quantity + delta)) }
        : item
    ).filter(item => item.quantity > 0));
  };

  const allItemsInCart = prescriptionItems.every(item => 
    cart.some(cartItem => cartItem.name === item.name && cartItem.quantity > 0)
  );

  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Prepare Order" onBack={() => onNavigate('pharmacist-order-detail')} darkMode={darkMode} />
      
      {/* Order Info */}
      <div className="mb-4 p-4 rounded-2xl" style={{
        background: 'rgba(20, 184, 166, 0.1)',
        border: `1px solid ${darkMode ? 'rgba(20, 184, 166, 0.2)' : 'rgba(20, 184, 166, 0.3)'}`
      }}>
        <p className="text-sm font-medium" style={{ color: darkMode ? 'white' : 'inherit' }}>Order: RX-1247 • Emma Wilson</p>
      </div>

      {/* Prescription Items Checklist */}
      <h3 className="text-lg mb-3" style={{ color: darkMode ? 'white' : 'inherit' }}>Required Items</h3>
      <div className="space-y-3 mb-6">
        {prescriptionItems.map((item, i) => {
          const inCart = cart.find(c => c.name === item.name);
          const stockItem = inventory.find(inv => inv.name === item.name);
          
          return (
            <div key={i} className="p-4 rounded-3xl flex items-center justify-between" style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
              boxShadow: darkMode ? '0 4px 12px rgba(0, 0, 0, 0.3)' : '0 4px 12px rgba(0, 0, 0, 0.08)'
            }}>
              <div className="flex-1">
                <p className="font-medium mb-1" style={{ color: darkMode ? 'white' : 'inherit' }}>{item.name}</p>
                {stockItem && (
                  <p className="text-xs" style={{ 
                    color: stockItem.inStock ? 'rgb(34, 197, 94)' : 'rgb(239, 68, 68)' 
                  }}>
                    {stockItem.inStock ? `${stockItem.stock} in stock` : 'Out of stock'}
                  </p>
                )}
              </div>
              {inCart ? (
                <CheckCircle2 className="w-6 h-6" style={{ color: 'rgb(34, 197, 94)' }} />
              ) : stockItem?.inStock ? (
                <button
                  onClick={() => addToCart(stockItem)}
                  className="px-4 py-2 rounded-xl text-sm"
                  style={{
                    background: 'linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))',
                    color: 'white',
                    border: 'none'
                  }}
                >
                  Add
                </button>
              ) : (
                <AlertCircle className="w-6 h-6" style={{ color: 'rgb(239, 68, 68)' }} />
              )}
            </div>
          );
        })}
      </div>

      {/* Check Stock Button */}
      <Button 
        variant="outline" 
        className="w-full rounded-xl mb-6"
        onClick={() => setShowInventory(!showInventory)}
      >
        <Search className="w-4 h-4 mr-2" />
        {showInventory ? 'Hide' : 'Check'} Stock Inventory
      </Button>

      {/* Stock Inventory Search (Like Products Page) */}
      {showInventory && (
        <div className="mb-6 p-5 rounded-3xl" style={{
          background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
          boxShadow: darkMode ? '0 8px 16px rgba(0, 0, 0, 0.3)' : '0 8px 16px rgba(0, 0, 0, 0.08)'
        }}>
          <h4 className="text-sm font-medium mb-3" style={{ color: darkMode ? 'white' : 'inherit' }}>Search Inventory</h4>
          <div className="flex items-center gap-3 p-3 rounded-xl mb-4" style={{
            background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgb(249, 250, 251)'
          }}>
            <Search className="w-5 h-5" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }} />
            <input 
              type="text" 
              placeholder="Search medications..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex-1 bg-transparent outline-none text-sm"
              style={{ color: darkMode ? 'white' : 'inherit' }}
            />
          </div>

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {inventory.filter(item => item.name.toLowerCase().includes(searchQuery.toLowerCase())).map((item, i) => (
              <div key={i} className="p-3 rounded-xl flex items-center justify-between" style={{
                background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgb(243, 244, 246)'
              }}>
                <div className="flex-1">
                  <p className="text-sm font-medium" style={{ color: darkMode ? 'white' : 'inherit' }}>{item.name}</p>
                  <p className="text-xs" style={{ color: item.inStock ? 'rgb(34, 197, 94)' : 'rgb(239, 68, 68)' }}>
                    {item.inStock ? `${item.stock} units` : 'Out of stock'}
                  </p>
                </div>
                {item.inStock && !cart.find(c => c.name === item.name) && (
                  <button
                    onClick={() => addToCart(item)}
                    className="px-3 py-1 rounded-lg text-xs"
                    style={{
                      background: 'linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))',
                      color: 'white',
                      border: 'none'
                    }}
                  >
                    Add
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Cart */}
      {cart.length > 0 && (
        <>
          <h3 className="text-lg mb-3 flex items-center gap-2" style={{ color: darkMode ? 'white' : 'inherit' }}>
            <ShoppingCart className="w-5 h-5" />
            Cart ({cart.length})
          </h3>
          <div className="space-y-3 mb-6">
            {cart.map((item, i) => (
              <div key={i} className="p-4 rounded-3xl" style={{
                background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
                boxShadow: darkMode ? '0 4px 12px rgba(0, 0, 0, 0.3)' : '0 4px 12px rgba(0, 0, 0, 0.08)'
              }}>
                <div className="flex items-center justify-between mb-2">
                  <p className="font-medium" style={{ color: darkMode ? 'white' : 'inherit' }}>{item.name}</p>
                  <button onClick={() => setCart(cart.filter((_, idx) => idx !== i))}>
                    <X className="w-5 h-5" style={{ color: 'rgb(239, 68, 68)' }} />
                  </button>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => updateQuantity(item.name, -1)}
                    className="w-8 h-8 rounded-lg flex items-center justify-center"
                    style={{
                      background: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(243, 244, 246)',
                      border: 'none'
                    }}
                  >
                    <Minus className="w-4 h-4" style={{ color: darkMode ? 'white' : 'inherit' }} />
                  </button>
                  <span className="font-medium" style={{ color: darkMode ? 'white' : 'inherit' }}>{item.quantity}</span>
                  <button
                    onClick={() => updateQuantity(item.name, 1)}
                    className="w-8 h-8 rounded-lg flex items-center justify-center"
                    style={{
                      background: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(243, 244, 246)',
                      border: 'none'
                    }}
                    disabled={item.quantity >= item.stock}
                  >
                    <Plus className="w-4 h-4" style={{ color: darkMode ? 'white' : 'inherit' }} />
                  </button>
                  <span className="text-xs ml-auto" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
                    {item.stock} available
                  </span>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Mark as Ready Button */}
      <Button 
        className="w-full rounded-xl py-4" 
        disabled={!allItemsInCart}
        style={{
          background: allItemsInCart 
            ? 'linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))' 
            : darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)',
          color: allItemsInCart ? 'white' : darkMode ? 'rgb(107, 114, 128)' : 'rgb(156, 163, 175)',
          boxShadow: allItemsInCart ? '0 8px 24px rgba(20, 184, 166, 0.4)' : 'none',
          opacity: allItemsInCart ? 1 : 0.5,
          cursor: allItemsInCart ? 'pointer' : 'not-allowed'
        }}
        onClick={() => allItemsInCart && onNavigate('pharmacist-delivery')}
      >
        <CheckCircle2 className="w-5 h-5 mr-2" />
        Mark as Ready & Proceed to Delivery
      </Button>
    </div>
  );
}

export function PharmacistScanQRScreen({ darkMode, onNavigate }: ScreenProps) {
  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Scan QR Code" onBack={() => onNavigate('pharmacist-dashboard')} darkMode={darkMode} />
      
      <div className="text-center py-20">
        <div className="w-32 h-32 mx-auto mb-8 rounded-3xl flex items-center justify-center" style={{
          background: 'linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))',
          boxShadow: '0 20px 40px rgba(20, 184, 166, 0.4)'
        }}>
          <Camera className="w-16 h-16 text-white" />
        </div>
        
        <p className="text-xl mb-2" style={{ color: darkMode ? 'white' : 'inherit' }}>Scan Patient Card</p>
        <p className="text-sm mb-8 px-6" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
          Position the CNS (Luxembourg) or Carte Vitale (France) QR code within the frame
        </p>
        
        {/* Camera Viewfinder Frame */}
        <div className="mx-auto w-64 h-64 rounded-3xl border-4 border-dashed flex items-center justify-center" style={{
          borderColor: 'rgb(20, 184, 166)',
          background: darkMode ? 'rgba(255, 255, 255, 0.02)' : 'rgba(20, 184, 166, 0.05)'
        }}>
          <p className="text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Camera Feed</p>
        </div>
      </div>
    </div>
  );
}

export function PharmacistDeliveryScreen({ darkMode, onNavigate }: ScreenProps) {
  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Arrange Delivery" onBack={() => onNavigate('pharmacist-prepare-order')} darkMode={darkMode} />
      
      <div className="mb-4 p-4 rounded-2xl" style={{
        background: 'rgba(20, 184, 166, 0.1)',
        border: `1px solid ${darkMode ? 'rgba(20, 184, 166, 0.2)' : 'rgba(20, 184, 166, 0.3)'}`
      }}>
        <p className="text-sm font-medium" style={{ color: darkMode ? 'white' : 'inherit' }}>Order: RX-1247 • Emma Wilson</p>
        <p className="text-xs mt-1" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>2 items prepared and ready</p>
      </div>

      <div className="space-y-4">
        <button className="w-full p-6 rounded-3xl flex items-center gap-4 transition-all hover:scale-[1.02]" style={{
          background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
          boxShadow: darkMode ? '0 8px 16px rgba(0, 0, 0, 0.3)' : '0 8px 16px rgba(0, 0, 0, 0.08)',
          border: 'none'
        }}>
          <div className="w-12 h-12 rounded-full flex items-center justify-center" style={{
            background: 'rgba(59, 130, 246, 0.2)'
          }}>
            <Package className="w-6 h-6" style={{ color: 'rgb(59, 130, 246)' }} />
          </div>
          <div className="flex-1 text-left">
            <p className="font-medium mb-1" style={{ color: darkMode ? 'white' : 'inherit' }}>Customer Pickup</p>
            <p className="text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
              Patient will collect from pharmacy
            </p>
          </div>
          <ChevronLeft className="w-6 h-6 rotate-180" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }} />
        </button>

        <button className="w-full p-6 rounded-3xl flex items-center gap-4 transition-all hover:scale-[1.02]" style={{
          background: 'linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))',
          boxShadow: '0 8px 24px rgba(20, 184, 166, 0.4)',
          border: 'none'
        }}>
          <div className="w-12 h-12 rounded-full flex items-center justify-center bg-white bg-opacity-20">
            <MapPin className="w-6 h-6 text-white" />
          </div>
          <div className="flex-1 text-left">
            <p className="font-medium mb-1 text-white">Home Delivery</p>
            <p className="text-sm text-white text-opacity-90">
              Arrange delivery via external driver
            </p>
          </div>
          <ChevronLeft className="w-6 h-6 rotate-180 text-white" />
        </button>
      </div>
    </div>
  );
}

export function PharmacistHistoryScreen({ darkMode, onNavigate }: ScreenProps) {
  const history = [
    { id: 'RX-1245', patient: 'John Doe', date: 'Dec 28, 2024', items: 3, method: 'Delivery' },
    { id: 'RX-1244', patient: 'Jane Smith', date: 'Dec 27, 2024', items: 1, method: 'Pickup' },
  ];

  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Order History" onBack={() => onNavigate('pharmacist-dashboard')} darkMode={darkMode} />
      
      <div className="space-y-4">
        {history.map((order) => (
          <div key={order.id} className="p-5 rounded-3xl" style={{
            background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
            boxShadow: darkMode ? '0 8px 16px rgba(0, 0, 0, 0.3)' : '0 8px 16px rgba(0, 0, 0, 0.08)'
          }}>
            <div className="flex justify-between mb-2">
              <div>
                <p className="font-medium" style={{ color: darkMode ? 'white' : 'inherit' }}>{order.patient}</p>
                <p className="text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
                  {order.id} • {order.items} items
                </p>
              </div>
              <Badge style={{ background: 'rgba(34, 197, 94, 0.2)', color: 'rgb(34, 197, 94)', border: 'none' }}>Completed</Badge>
            </div>
            <p className="text-xs" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
              {order.date} • {order.method}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

// ================================================================
// PATIENT ADDITIONAL SCREENS
// ================================================================

export function PatientSelectGPScreen({ darkMode, onNavigate }: ScreenProps) {
  const [selectedGP, setSelectedGP] = useState<string | null>(null);
  const doctors = [
    { id: '1', name: 'Dr. Emily Watson', specialty: 'General Practitioner', distance: '2.3 km', rating: 4.8 },
    { id: '2', name: 'Dr. Michael Chen', specialty: 'Family Medicine', distance: '3.8 km', rating: 4.9 },
    { id: '3', name: 'Dr. Sarah Johnson', specialty: 'General Practitioner', distance: '5.1 km', rating: 4.7 },
  ];

  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Select Your GP" onBack={() => onNavigate('profile')} darkMode={darkMode} />
      
      <p className="text-sm mb-6" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
        Choose your default general practitioner for consultations
      </p>

      <div className="space-y-4">
        {doctors.map((doc) => (
          <div key={doc.id} className="p-5 rounded-3xl cursor-pointer transition-all hover:scale-[1.02]" style={{
            background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
            boxShadow: darkMode ? '0 8px 16px rgba(0, 0, 0, 0.3)' : '0 8px 16px rgba(0, 0, 0, 0.08)',
            border: selectedGP === doc.id ? '2px solid rgb(20, 184, 166)' : 'none'
          }} onClick={() => setSelectedGP(doc.id)}>
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full flex items-center justify-center" style={{
                background: 'rgba(20, 184, 166, 0.2)'
              }}>
                <Stethoscope className="w-6 h-6" style={{ color: 'rgb(20, 184, 166)' }} />
              </div>
              <div className="flex-1">
                <p className="font-medium mb-1" style={{ color: darkMode ? 'white' : 'inherit' }}>{doc.name}</p>
                <p className="text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
                  {doc.specialty} • {doc.distance}
                </p>
                <div className="flex items-center gap-1 mt-1">
                  <span className="text-xs" style={{ color: 'rgb(251, 191, 36)' }}>★</span>
                  <span className="text-xs" style={{ color: darkMode ? 'white' : 'inherit' }}>{doc.rating}</span>
                </div>
              </div>
              {selectedGP === doc.id && (
                <CheckCircle2 className="w-6 h-6" style={{ color: 'rgb(20, 184, 166)' }} />
              )}
            </div>
          </div>
        ))}
      </div>

      {selectedGP && (
        <Button className="w-full rounded-xl py-4 mt-6" style={{
          background: 'linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))',
          color: 'white',
          boxShadow: '0 8px 24px rgba(20, 184, 166, 0.4)'
        }} onClick={() => onNavigate('profile')}>
          Confirm Selection
        </Button>
      )}
    </div>
  );
}

export function PatientSelectPharmacyScreen({ darkMode, onNavigate }: ScreenProps) {
  const [selectedPharmacy, setSelectedPharmacy] = useState<string | null>(null);
  const pharmacies = [
    { id: '1', name: 'Central Pharmacy', address: '123 Main St, Luxembourg', distance: '1.2 km', open: true },
    { id: '2', name: 'Health Plus Pharmacy', address: '456 Oak Ave, Luxembourg', distance: '2.5 km', open: true },
    { id: '3', name: 'Quick Meds Pharmacy', address: '789 Pine Rd, Luxembourg', distance: '3.9 km', open: false },
  ];

  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Select Default Pharmacy" onBack={() => onNavigate('profile')} darkMode={darkMode} />
      
      <p className="text-sm mb-6" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
        Choose your preferred pharmacy for prescription deliveries
      </p>

      <div className="space-y-4">
        {pharmacies.map((pharmacy) => (
          <div key={pharmacy.id} className="p-5 rounded-3xl cursor-pointer transition-all hover:scale-[1.02]" style={{
            background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
            boxShadow: darkMode ? '0 8px 16px rgba(0, 0, 0, 0.3)' : '0 8px 16px rgba(0, 0, 0, 0.08)',
            border: selectedPharmacy === pharmacy.id ? '2px solid rgb(20, 184, 166)' : 'none'
          }} onClick={() => setSelectedPharmacy(pharmacy.id)}>
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full flex items-center justify-center" style={{
                background: 'rgba(20, 184, 166, 0.2)'
              }}>
                <Building2 className="w-6 h-6" style={{ color: 'rgb(20, 184, 166)' }} />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <p className="font-medium" style={{ color: darkMode ? 'white' : 'inherit' }}>{pharmacy.name}</p>
                  {pharmacy.open && (
                    <Badge className="text-xs" style={{ background: 'rgba(34, 197, 94, 0.2)', color: 'rgb(34, 197, 94)', border: 'none' }}>
                      Open
                    </Badge>
                  )}
                </div>
                <p className="text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
                  {pharmacy.address}
                </p>
                <p className="text-xs mt-1" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
                  {pharmacy.distance} away
                </p>
              </div>
              {selectedPharmacy === pharmacy.id && (
                <CheckCircle2 className="w-6 h-6" style={{ color: 'rgb(20, 184, 166)' }} />
              )}
            </div>
          </div>
        ))}
      </div>

      {selectedPharmacy && (
        <Button className="w-full rounded-xl py-4 mt-6" style={{
          background: 'linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))',
          color: 'white',
          boxShadow: '0 8px 24px rgba(20, 184, 166, 0.4)'
        }} onClick={() => onNavigate('profile')}>
          Confirm Selection
        </Button>
      )}
    </div>
  );
}
