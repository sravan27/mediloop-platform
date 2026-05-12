// Doctor Referral Letter Screen - Streamlined Version
import { useState } from 'react';
import { 
  ChevronLeft, 
  User, 
  Download,
  Mail,
  CheckCircle2,
  Search,
  Edit
} from 'lucide-react';
import { Button } from '../ui/button';
import { Label } from '../ui/label';

interface DoctorReferralLetterScreenProps {
  darkMode: boolean;
  onNavigate: (screen: string) => void;
}

const mockPatients = [
  { id: 'ML-PAT-1234', name: 'Sarah Anderson', dob: '1985-03-15', gender: 'Female' },
  { id: 'ML-PAT-5678', name: 'John Smith', dob: '1972-08-22', gender: 'Male' },
  { id: 'ML-PAT-9012', name: 'Emma Wilson', dob: '1990-11-30', gender: 'Female' }
];

const letterTypes = [
  { id: 'specialist', name: 'Specialist Referral', icon: '🩺', reason: 'Further evaluation' },
  { id: 'cardiology', name: 'Cardiology', icon: '🫀', reason: 'Cardiac evaluation' },
  { id: 'radiology', name: 'Radiology', icon: '🦴', reason: 'Radiological examination' },
  { id: 'blood-test', name: 'Blood Test', icon: '💉', reason: 'Laboratory investigation' }
];

export function DoctorReferralLetterScreen({ darkMode, onNavigate }: DoctorReferralLetterScreenProps) {
  const [step, setStep] = useState<'select-patient' | 'fill-details' | 'preview'>('select-patient');
  const [selectedPatient, setSelectedPatient] = useState<typeof mockPatients[0] | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [formData, setFormData] = useState({
    letterType: '',
    reason: '',
    notes: ''
  });

  const filteredPatients = mockPatients.filter(p =>
    p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.id.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handlePatientSelect = (patient: typeof mockPatients[0]) => {
    setSelectedPatient(patient);
    setStep('fill-details');
  };

  const cardStyle = {
    background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
    boxShadow: darkMode ? '0 4px 12px rgba(0, 0, 0, 0.3)' : '0 4px 12px rgba(0, 0, 0, 0.08)',
    border: darkMode ? '1px solid rgba(255, 255, 255, 0.1)' : 'none'
  };

  return (
    <div className="pt-8 pb-28 px-5">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <button 
          onClick={() => onNavigate('doctor-dashboard')}
          className="p-2 rounded-xl transition-all hover:scale-110"
          style={cardStyle}
        >
          <ChevronLeft className="w-6 h-6" style={{ color: darkMode ? 'white' : 'rgb(75, 85, 99)' }} />
        </button>
        <div>
          <h2 className="text-xl font-semibold" style={{ color: darkMode ? 'white' : 'inherit' }}>
            Referral Letter
          </h2>
          <p className="text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
            {step === 'select-patient' && 'Select patient'}
            {step === 'fill-details' && 'Fill details'}
            {step === 'preview' && 'Preview & send'}
          </p>
        </div>
      </div>

      {/* Step 1: Select Patient */}
      {step === 'select-patient' && (
        <div className="space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5" 
              style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }} />
            <input
              type="text"
              placeholder="Search patient..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-11 pr-4 py-3 rounded-xl border"
              style={{
                background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
                color: darkMode ? 'white' : 'inherit',
                borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)'
              }}
            />
          </div>

          <div className="space-y-3">
            {filteredPatients.map((patient) => (
              <button
                key={patient.id}
                onClick={() => handlePatientSelect(patient)}
                className="w-full p-4 rounded-2xl transition-all hover:scale-[1.02]"
                style={cardStyle}
              >
                <div className="flex items-center gap-3">
                  <div 
                    className="w-12 h-12 rounded-full flex items-center justify-center"
                    style={{ background: 'linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212))' }}
                  >
                    <User className="w-6 h-6 text-white" />
                  </div>
                  <div className="flex-1 text-left">
                    <p className="font-medium" style={{ color: darkMode ? 'white' : 'inherit' }}>
                      {patient.name}
                    </p>
                    <p className="text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
                      {patient.id} • {patient.gender}
                    </p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Step 2: Fill Details */}
      {step === 'fill-details' && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl" style={{
            background: darkMode ? 'rgba(20, 184, 166, 0.1)' : 'rgba(20, 184, 166, 0.08)',
            border: '1px solid rgba(20, 184, 166, 0.3)'
          }}>
            <p className="text-sm" style={{ color: darkMode ? 'white' : 'inherit' }}>
              <strong>Patient:</strong> {selectedPatient?.name}
            </p>
          </div>

          <div>
            <Label className="mb-2 block" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
              Letter Type
            </Label>
            <div className="grid grid-cols-2 gap-2">
              {letterTypes.map((type) => (
                <button
                  key={type.id}
                  onClick={() => setFormData({ ...formData, letterType: type.id, reason: type.reason })}
                  className="p-3 rounded-xl text-left transition-all"
                  style={{
                    background: formData.letterType === type.id 
                      ? 'linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))'
                      : darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
                    color: formData.letterType === type.id ? 'white' : darkMode ? 'white' : 'inherit',
                    border: darkMode && formData.letterType !== type.id ? '1px solid rgba(255, 255, 255, 0.1)' : 'none'
                  }}
                >
                  <span className="text-xl">{type.icon}</span>
                  <p className="text-xs mt-1">{type.name}</p>
                </button>
              ))}
            </div>
          </div>

          <div>
            <Label className="mb-2 block" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
              Reason *
            </Label>
            <input
              type="text"
              value={formData.reason}
              onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
              placeholder="Enter reason..."
              className="w-full p-3 rounded-xl border"
              style={{
                background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
                color: darkMode ? 'white' : 'inherit',
                borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)'
              }}
            />
          </div>

          <div>
            <Label className="mb-2 block" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
              Clinical Notes
            </Label>
            <textarea
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              placeholder="Include relevant medical history..."
              rows={4}
              className="w-full p-3 rounded-xl border resize-none"
              style={{
                background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
                color: darkMode ? 'white' : 'inherit',
                borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)'
              }}
            />
          </div>

          <div className="grid grid-cols-2 gap-3 pt-4">
            <Button variant="outline" className="rounded-xl" onClick={() => setStep('select-patient')}>
              Back
            </Button>
            <Button
              className="rounded-xl"
              disabled={!formData.reason}
              onClick={() => setStep('preview')}
              style={{
                background: formData.reason 
                  ? 'linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))'
                  : darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)',
                color: formData.reason ? 'white' : darkMode ? 'rgb(107, 114, 128)' : 'rgb(156, 163, 175)'
              }}
            >
              Preview
            </Button>
          </div>
        </div>
      )}

      {/* Step 3: Preview */}
      {step === 'preview' && (
        <div className="space-y-4">
          <div className="p-6 rounded-2xl" style={cardStyle}>
            <div className="border-b pb-4 mb-4" style={{ borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)' }}>
              <h3 className="font-semibold" style={{ color: darkMode ? 'white' : 'inherit' }}>
                Dr. Emily Watson
              </h3>
              <p className="text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
                General Practitioner
              </p>
            </div>

            <div className="mb-4">
              <p className="text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
                {new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
              </p>
            </div>

            <div className="mb-4">
              <p className="text-sm font-semibold" style={{ color: darkMode ? 'white' : 'inherit' }}>
                RE: {selectedPatient?.name} - {selectedPatient?.id}
              </p>
            </div>

            <div className="space-y-3 text-sm" style={{ color: darkMode ? 'white' : 'inherit' }}>
              <p>I am referring the above patient for <strong>{formData.reason}</strong>.</p>
              {formData.notes && (
                <>
                  <p className="font-semibold mt-4">Clinical Details:</p>
                  <p style={{ whiteSpace: 'pre-wrap' }}>{formData.notes}</p>
                </>
              )}
              <p className="mt-4">Thank you for your attention.</p>
              <div className="mt-6 pt-4" style={{ borderTop: darkMode ? '1px solid rgba(255, 255, 255, 0.1)' : '1px solid rgb(229, 231, 235)' }}>
                <p className="font-semibold">Dr. Emily Watson</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" className="rounded-xl" onClick={() => alert('Download PDF')}>
              <Download className="w-4 h-4 mr-2" />Download
            </Button>
            <Button variant="outline" className="rounded-xl" onClick={() => alert('Email sent')}>
              <Mail className="w-4 h-4 mr-2" />Email
            </Button>
          </div>

          <div className="p-4 rounded-2xl" style={{
            background: 'rgba(34, 197, 94, 0.1)',
            border: '1px solid rgba(34, 197, 94, 0.3)'
          }}>
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5" style={{ color: 'rgb(34, 197, 94)' }} />
              <div>
                <p className="text-sm font-medium" style={{ color: darkMode ? 'white' : 'inherit' }}>
                  Letter Ready
                </p>
                <p className="text-xs" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
                  Download or email this referral letter
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Button variant="outline" className="rounded-xl" onClick={() => setStep('fill-details')}>
              <Edit className="w-4 h-4 mr-2" />Edit
            </Button>
            <Button
              className="rounded-xl"
              onClick={() => {
                setStep('select-patient');
                setSelectedPatient(null);
                setFormData({ letterType: '', reason: '', notes: '' });
              }}
              style={{
                background: 'linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))',
                color: 'white'
              }}
            >
              New Letter
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
