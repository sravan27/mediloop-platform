// Digital Signature & Stamp Management Screen for Doctors
import { useState, useRef, useEffect } from 'react';
import { ChevronLeft, Save, Trash2, Edit, Download, Upload, Check, X, PenTool, Stamp } from 'lucide-react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';

interface SignatureStampScreenProps {
  darkMode: boolean;
  onNavigate: (screen: string) => void;
}

type StampShape = 'circular' | 'rectangular';

export function DigitalSignatureStampScreen({ darkMode, onNavigate }: SignatureStampScreenProps) {
  const [activeTab, setActiveTab] = useState<'signature' | 'stamp'>('signature');
  const [isDrawing, setIsDrawing] = useState(false);
  const [signatureExists, setSignatureExists] = useState(false);
  const [stampShape, setStampShape] = useState<StampShape>('circular');
  
  // Signature canvas
  const signatureCanvasRef = useRef<HTMLCanvasElement>(null);
  const [signatureContext, setSignatureContext] = useState<CanvasRenderingContext2D | null>(null);
  
  // Doctor info for stamp
  const [doctorInfo, setDoctorInfo] = useState({
    name: 'Dr. Emily Watson',
    professionalId: 'MD-LUX-2024-8472',
    address: '15 Avenue de la Liberté, L-1931 Luxembourg',
    date: new Date().toLocaleDateString('en-GB')
  });

  // Initialize signature canvas
  useEffect(() => {
    if (signatureCanvasRef.current) {
      const canvas = signatureCanvasRef.current;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.strokeStyle = darkMode ? '#ffffff' : '#000000';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        setSignatureContext(ctx);
        
        // Clear canvas
        ctx.fillStyle = darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
    }
  }, [darkMode, activeTab]);

  // Drawing handlers
  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    setIsDrawing(true);
    const canvas = signatureCanvasRef.current;
    if (!canvas || !signatureContext) return;

    const rect = canvas.getBoundingClientRect();
    const x = 'touches' in e ? e.touches[0].clientX - rect.left : e.clientX - rect.left;
    const y = 'touches' in e ? e.touches[0].clientY - rect.top : e.clientY - rect.top;

    signatureContext.beginPath();
    signatureContext.moveTo(x, y);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !signatureContext || !signatureCanvasRef.current) return;
    
    const canvas = signatureCanvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const x = 'touches' in e ? e.touches[0].clientX - rect.left : e.clientX - rect.left;
    const y = 'touches' in e ? e.touches[0].clientY - rect.top : e.clientY - rect.top;

    signatureContext.lineTo(x, y);
    signatureContext.stroke();
  };

  const stopDrawing = () => {
    if (isDrawing) {
      setIsDrawing(false);
      setSignatureExists(true);
    }
  };

  const clearSignature = () => {
    if (!signatureCanvasRef.current || !signatureContext) return;
    const canvas = signatureCanvasRef.current;
    signatureContext.fillStyle = darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white';
    signatureContext.fillRect(0, 0, canvas.width, canvas.height);
    setSignatureExists(false);
  };

  const saveSignature = () => {
    if (!signatureCanvasRef.current) return;
    const dataUrl = signatureCanvasRef.current.toDataURL('image/png');
    // In real app, upload to backend
    console.log('Signature saved:', dataUrl);
    alert('✅ Signature saved successfully!');
  };

  const downloadSignature = () => {
    if (!signatureCanvasRef.current) return;
    const dataUrl = signatureCanvasRef.current.toDataURL('image/png');
    const link = document.createElement('a');
    link.download = 'signature.png';
    link.href = dataUrl;
    link.click();
  };

  // Generate stamp preview
  const StampPreview = ({ shape }: { shape: StampShape }) => {
    const isCircular = shape === 'circular';
    
    return (
      <div className="flex justify-center mb-6">
        <div 
          className="relative flex items-center justify-center p-6"
          style={{
            width: isCircular ? '280px' : '320px',
            height: isCircular ? '280px' : '180px',
            border: '3px solid rgb(20, 184, 166)',
            borderRadius: isCircular ? '50%' : '12px',
            background: darkMode ? 'rgba(20, 184, 166, 0.05)' : 'rgba(20, 184, 166, 0.02)'
          }}
        >
          <div className="text-center">
            <p 
              className="font-bold mb-2"
              style={{ 
                color: 'rgb(20, 184, 166)',
                fontSize: isCircular ? '14px' : '16px'
              }}
            >
              {doctorInfo.name}
            </p>
            <p 
              className="text-xs mb-2"
              style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}
            >
              ID: {doctorInfo.professionalId}
            </p>
            {!isCircular && (
              <p 
                className="text-xs mb-2"
                style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}
              >
                {doctorInfo.address}
              </p>
            )}
            <p 
              className="text-xs font-semibold"
              style={{ color: 'rgb(6, 182, 212)' }}
            >
              {doctorInfo.date}
            </p>
            {isCircular && (
              <>
                <div 
                  className="absolute top-0 left-1/2 -translate-x-1/2 text-[10px] font-semibold"
                  style={{ 
                    color: 'rgb(20, 184, 166)',
                    transform: 'translateX(-50%) translateY(20px)'
                  }}
                >
                  MEDILOOP
                </div>
                <div 
                  className="absolute bottom-0 left-1/2 -translate-x-1/2 text-[10px] font-semibold"
                  style={{ 
                    color: 'rgb(20, 184, 166)',
                    transform: 'translateX(-50%) translateY(-20px)'
                  }}
                >
                  CERTIFIED PRACTITIONER
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="pt-8 pb-28 px-5">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <button 
          onClick={() => onNavigate('doctor-profile-settings')}
          className="p-2 rounded-xl transition-all hover:scale-110"
          style={{
            background: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'white',
            boxShadow: darkMode ? '0 4px 12px rgba(0, 0, 0, 0.3)' : '0 4px 12px rgba(0, 0, 0, 0.08)'
          }}
        >
          <ChevronLeft className="w-6 h-6" style={{ color: darkMode ? 'white' : 'rgb(75, 85, 99)' }} />
        </button>
        <h2 className="text-xl font-semibold" style={{ color: darkMode ? 'white' : 'inherit' }}>
          Digital Signature & Stamps
        </h2>
      </div>

      {/* Tab Selector */}
      <div className="flex gap-3 mb-6">
        <button
          onClick={() => setActiveTab('signature')}
          className="flex-1 py-3 px-4 rounded-xl font-semibold transition-all"
          style={activeTab === 'signature' ? {
            background: 'linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212))',
            color: 'white',
            boxShadow: '0 8px 20px rgba(20, 184, 166, 0.4)'
          } : {
            background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
            color: darkMode ? 'white' : 'inherit',
            boxShadow: darkMode ? '0 4px 12px rgba(0, 0, 0, 0.3)' : '0 4px 12px rgba(0, 0, 0, 0.08)'
          }}
        >
          <PenTool className="w-4 h-4 inline mr-2" />
          Signature
        </button>
        <button
          onClick={() => setActiveTab('stamp')}
          className="flex-1 py-3 px-4 rounded-xl font-semibold transition-all"
          style={activeTab === 'stamp' ? {
            background: 'linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212))',
            color: 'white',
            boxShadow: '0 8px 20px rgba(20, 184, 166, 0.4)'
          } : {
            background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
            color: darkMode ? 'white' : 'inherit',
            boxShadow: darkMode ? '0 4px 12px rgba(0, 0, 0, 0.3)' : '0 4px 12px rgba(0, 0, 0, 0.08)'
          }}
        >
          <Stamp className="w-4 h-4 inline mr-2" />
          Stamp
        </button>
      </div>

      {/* Signature Tab */}
      {activeTab === 'signature' && (
        <div>
          <div 
            className="p-4 rounded-3xl mb-4"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
              boxShadow: darkMode ? '0 8px 16px rgba(0, 0, 0, 0.3)' : '0 8px 16px rgba(0, 0, 0, 0.08)'
            }}
          >
            <Label className="mb-3" style={{ color: darkMode ? 'white' : 'inherit' }}>
              Draw your signature below:
            </Label>
            <canvas
              ref={signatureCanvasRef}
              width={320}
              height={200}
              className="w-full rounded-xl border-2 border-dashed cursor-crosshair touch-none"
              style={{
                borderColor: darkMode ? 'rgb(148, 163, 184)' : 'rgb(209, 213, 219)',
                background: darkMode ? 'rgba(255, 255, 255, 0.03)' : 'white'
              }}
              onMouseDown={startDrawing}
              onMouseMove={draw}
              onMouseUp={stopDrawing}
              onMouseLeave={stopDrawing}
              onTouchStart={startDrawing}
              onTouchMove={draw}
              onTouchEnd={stopDrawing}
            />
            
            <div className="flex gap-3 mt-4">
              <Button
                variant="outline"
                className="flex-1 rounded-xl"
                onClick={clearSignature}
              >
                <Trash2 className="w-4 h-4 mr-2" />
                Clear
              </Button>
              <Button
                className="flex-1 rounded-xl"
                style={{
                  background: 'linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212))',
                  color: 'white'
                }}
                onClick={saveSignature}
                disabled={!signatureExists}
              >
                <Save className="w-4 h-4 mr-2" />
                Save
              </Button>
            </div>
          </div>

          {signatureExists && (
            <Button
              variant="outline"
              className="w-full rounded-xl"
              onClick={downloadSignature}
            >
              <Download className="w-4 h-4 mr-2" />
              Download Signature
            </Button>
          )}

          <div 
            className="p-4 rounded-2xl mt-4"
            style={{
              background: darkMode ? 'rgba(34, 197, 94, 0.1)' : 'rgba(34, 197, 94, 0.08)',
              border: '1px solid rgba(34, 197, 94, 0.3)'
            }}
          >
            <p className="text-sm" style={{ color: darkMode ? 'white' : 'inherit' }}>
              ✅ <strong>Your signature will be automatically added to all prescriptions</strong> you create, ensuring authenticity and compliance.
            </p>
          </div>
        </div>
      )}

      {/* Stamp Tab */}
      {activeTab === 'stamp' && (
        <div>
          {/* Stamp Shape Selector */}
          <div className="mb-6">
            <Label className="mb-3 block" style={{ color: darkMode ? 'white' : 'inherit' }}>
              Select Stamp Shape:
            </Label>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => setStampShape('circular')}
                className="p-4 rounded-xl transition-all"
                style={stampShape === 'circular' ? {
                  background: 'linear-gradient(135deg, rgba(20, 184, 166, 0.2), rgba(6, 182, 212, 0.2))',
                  border: '2px solid rgb(20, 184, 166)',
                  boxShadow: '0 4px 12px rgba(20, 184, 166, 0.3)'
                } : {
                  background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
                  border: '2px solid transparent',
                  boxShadow: darkMode ? '0 4px 12px rgba(0, 0, 0, 0.3)' : '0 4px 12px rgba(0, 0, 0, 0.08)'
                }}
              >
                <div className="w-20 h-20 mx-auto mb-2 rounded-full border-4 flex items-center justify-center"
                  style={{ borderColor: 'rgb(20, 184, 166)' }}
                >
                  <Stamp className="w-8 h-8" style={{ color: 'rgb(20, 184, 166)' }} />
                </div>
                <p className="text-sm font-medium" style={{ color: darkMode ? 'white' : 'inherit' }}>
                  Circular
                </p>
              </button>

              <button
                onClick={() => setStampShape('rectangular')}
                className="p-4 rounded-xl transition-all"
                style={stampShape === 'rectangular' ? {
                  background: 'linear-gradient(135deg, rgba(20, 184, 166, 0.2), rgba(6, 182, 212, 0.2))',
                  border: '2px solid rgb(20, 184, 166)',
                  boxShadow: '0 4px 12px rgba(20, 184, 166, 0.3)'
                } : {
                  background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
                  border: '2px solid transparent',
                  boxShadow: darkMode ? '0 4px 12px rgba(0, 0, 0, 0.3)' : '0 4px 12px rgba(0, 0, 0, 0.08)'
                }}
              >
                <div className="w-24 h-16 mx-auto mb-2 rounded-lg border-4 flex items-center justify-center"
                  style={{ borderColor: 'rgb(20, 184, 166)' }}
                >
                  <Stamp className="w-8 h-8" style={{ color: 'rgb(20, 184, 166)' }} />
                </div>
                <p className="text-sm font-medium" style={{ color: darkMode ? 'white' : 'inherit' }}>
                  Rectangular
                </p>
              </button>
            </div>
          </div>

          {/* Doctor Info Form */}
          <div 
            className="p-5 rounded-3xl mb-6"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
              boxShadow: darkMode ? '0 8px 16px rgba(0, 0, 0, 0.3)' : '0 8px 16px rgba(0, 0, 0, 0.08)'
            }}
          >
            <h3 className="mb-4 font-semibold" style={{ color: darkMode ? 'white' : 'inherit' }}>
              Stamp Information
            </h3>
            
            <div className="space-y-4">
              <div>
                <Label className="mb-2" style={{ color: darkMode ? 'white' : 'inherit' }}>Doctor Name</Label>
                <Input
                  value={doctorInfo.name}
                  onChange={(e) => setDoctorInfo({ ...doctorInfo, name: e.target.value })}
                  className="rounded-xl"
                />
              </div>
              
              <div>
                <Label className="mb-2" style={{ color: darkMode ? 'white' : 'inherit' }}>Professional ID</Label>
                <Input
                  value={doctorInfo.professionalId}
                  onChange={(e) => setDoctorInfo({ ...doctorInfo, professionalId: e.target.value })}
                  className="rounded-xl"
                />
              </div>
              
              <div>
                <Label className="mb-2" style={{ color: darkMode ? 'white' : 'inherit' }}>Practice Address</Label>
                <Input
                  value={doctorInfo.address}
                  onChange={(e) => setDoctorInfo({ ...doctorInfo, address: e.target.value })}
                  className="rounded-xl"
                />
              </div>
            </div>
          </div>

          {/* Stamp Preview */}
          <div 
            className="p-5 rounded-3xl mb-6"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
              boxShadow: darkMode ? '0 8px 16px rgba(0, 0, 0, 0.3)' : '0 8px 16px rgba(0, 0, 0, 0.08)'
            }}
          >
            <h3 className="mb-4 font-semibold text-center" style={{ color: darkMode ? 'white' : 'inherit' }}>
              Stamp Preview
            </h3>
            <StampPreview shape={stampShape} />
          </div>

          {/* Save Button */}
          <Button
            className="w-full rounded-xl py-3"
            style={{
              background: 'linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212))',
              color: 'white',
              boxShadow: '0 8px 20px rgba(20, 184, 166, 0.4)'
            }}
            onClick={() => {
              // In real app, save to backend
              alert('✅ Stamp saved successfully! It will be automatically added to your prescriptions.');
            }}
          >
            <Save className="w-4 h-4 mr-2" />
            Save Stamp
          </Button>

          <div 
            className="p-4 rounded-2xl mt-4"
            style={{
              background: darkMode ? 'rgba(34, 197, 94, 0.1)' : 'rgba(34, 197, 94, 0.08)',
              border: '1px solid rgba(34, 197, 94, 0.3)'
            }}
          >
            <p className="text-sm" style={{ color: darkMode ? 'white' : 'inherit' }}>
              ✅ <strong>Your stamp will be automatically added to all prescriptions</strong>, along with today's date and your signature, ensuring full compliance with medical regulations.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
