import { useState } from 'react';
import { AlertCircle, FileText, X, Send, CheckCircle } from 'lucide-react';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from './ui/dialog';
import { Label } from './ui/label';
import { Input } from './ui/input';
import { Textarea } from './ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Badge } from './ui/badge';

interface ReportSafetyConcernDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ReportSafetyConcernDialog({ open, onOpenChange }: ReportSafetyConcernDialogProps) {
  const [formData, setFormData] = useState({
    concernType: '',
    severity: '',
    name: '',
    email: '',
    phone: '',
    patientId: '',
    incidentDate: '',
    location: '',
    description: '',
    actionsTaken: '',
    witnessInfo: '',
    attachments: null as File[] | null,
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const concernTypes = [
    { value: 'adverse_reaction', label: 'Adverse Drug Reaction' },
    { value: 'medication_error', label: 'Medication Error' },
    { value: 'provider_concern', label: 'Healthcare Provider Concern' },
    { value: 'data_privacy', label: 'Data Privacy Breach' },
    { value: 'technical_issue', label: 'Technical Safety Issue' },
    { value: 'quality_care', label: 'Quality of Care Concern' },
    { value: 'delivery_issue', label: 'Medication Delivery Issue' },
    { value: 'billing_fraud', label: 'Billing or Fraud Concern' },
    { value: 'other', label: 'Other Safety Concern' },
  ];

  const severityLevels = [
    { value: 'critical', label: 'Critical - Immediate danger', color: 'bg-red-600' },
    { value: 'high', label: 'High - Serious concern', color: 'bg-orange-500' },
    { value: 'medium', label: 'Medium - Moderate concern', color: 'bg-yellow-500' },
    { value: 'low', label: 'Low - Minor concern', color: 'bg-green-500' },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      // 1. Submit to Supabase backend for compliance record
      const response = await fetch('/api/safety-reports', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...formData,
          submittedAt: new Date().toISOString(),
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to submit report');
      }

      // 2. Also create a high-priority Freshdesk ticket
      await createFreshdeskTicket();

      setIsSuccess(true);
      
      // Reset form after 3 seconds
      setTimeout(() => {
        setIsSuccess(false);
        setFormData({
          concernType: '',
          severity: '',
          name: '',
          email: '',
          phone: '',
          patientId: '',
          incidentDate: '',
          location: '',
          description: '',
          actionsTaken: '',
          witnessInfo: '',
          attachments: null,
        });
        onOpenChange(false);
      }, 3000);
    } catch (error) {
      console.error('Error submitting safety report:', error);
      alert('Failed to submit report. Please try again or contact safety@mediloop.com directly.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const createFreshdeskTicket = async () => {
    // Create a high-priority ticket in Freshdesk
    try {
      await fetch('/api/freshdesk/create-ticket', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          subject: `SAFETY CONCERN: ${concernTypes.find(t => t.value === formData.concernType)?.label || 'Unspecified'}`,
          description: `
            **SAFETY REPORT - ${formData.severity?.toUpperCase()} PRIORITY**
            
            **Type:** ${concernTypes.find(t => t.value === formData.concernType)?.label}
            **Severity:** ${severityLevels.find(s => s.value === formData.severity)?.label}
            **Incident Date:** ${formData.incidentDate}
            **Location:** ${formData.location}
            
            **Description:**
            ${formData.description}
            
            **Actions Taken:**
            ${formData.actionsTaken || 'None specified'}
            
            **Witness Information:**
            ${formData.witnessInfo || 'None provided'}
            
            **Reporter:**
            Name: ${formData.name}
            Email: ${formData.email}
            Phone: ${formData.phone}
            Patient ID: ${formData.patientId || 'Not provided'}
          `,
          email: formData.email,
          priority: formData.severity === 'critical' ? 4 : formData.severity === 'high' ? 3 : 2,
          status: 2,
          tags: ['safety', 'urgent', formData.concernType],
        }),
      });
    } catch (error) {
      console.error('Error creating Freshdesk ticket:', error);
      // Continue even if Freshdesk fails - report is still in database
    }
  };

  const handleInputChange = (field: string, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  if (isSuccess) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader className="sr-only">
            <DialogTitle>Report Submitted</DialogTitle>
            <DialogDescription>
              Your safety concern report has been successfully submitted
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mb-6">
              <CheckCircle className="w-12 h-12 text-green-600" />
            </div>
            <h3 className="text-2xl mb-3 text-gray-900">Report Submitted Successfully</h3>
            <p className="text-gray-600 mb-6 max-w-sm">
              Thank you for reporting this concern. Our safety team has been notified and will review your report within 24 hours.
            </p>
            <Badge className="bg-teal-600 text-white px-4 py-2">
              Reference ID: SR-{Date.now().toString().slice(-8)}
            </Badge>
            <p className="text-sm text-gray-500 mt-4">
              You will receive an email confirmation shortly.
            </p>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-12 h-12 bg-red-100 rounded-xl flex items-center justify-center">
              <AlertCircle className="w-6 h-6 text-red-600" />
            </div>
            <div>
              <DialogTitle className="text-2xl">Report a Safety Concern</DialogTitle>
              <DialogDescription>
                Help us maintain the highest safety standards
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
          <p className="text-sm text-red-800">
            <strong>Emergency?</strong> If this is a life-threatening emergency, please call <strong>112</strong> (Luxembourg) or <strong>15</strong> (France) immediately.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Concern Type */}
          <div className="space-y-2">
            <Label htmlFor="concernType">
              Type of Concern <span className="text-red-500">*</span>
            </Label>
            <Select
              value={formData.concernType}
              onValueChange={(value) => handleInputChange('concernType', value)}
              required
            >
              <SelectTrigger>
                <SelectValue placeholder="Select concern type" />
              </SelectTrigger>
              <SelectContent>
                {concernTypes.map((type) => (
                  <SelectItem key={type.value} value={type.value}>
                    {type.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Severity */}
          <div className="space-y-2">
            <Label htmlFor="severity">
              Severity Level <span className="text-red-500">*</span>
            </Label>
            <Select
              value={formData.severity}
              onValueChange={(value) => handleInputChange('severity', value)}
              required
            >
              <SelectTrigger>
                <SelectValue placeholder="Select severity level" />
              </SelectTrigger>
              <SelectContent>
                {severityLevels.map((level) => (
                  <SelectItem key={level.value} value={level.value}>
                    <div className="flex items-center gap-2">
                      <div className={`w-3 h-3 rounded-full ${level.color}`} />
                      {level.label}
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Contact Information */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="name">
                Your Name <span className="text-red-500">*</span>
              </Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => handleInputChange('name', e.target.value)}
                placeholder="Full name"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">
                Email <span className="text-red-500">*</span>
              </Label>
              <Input
                id="email"
                type="email"
                value={formData.email}
                onChange={(e) => handleInputChange('email', e.target.value)}
                placeholder="your@email.com"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="phone">Phone Number</Label>
              <Input
                id="phone"
                type="tel"
                value={formData.phone}
                onChange={(e) => handleInputChange('phone', e.target.value)}
                placeholder="+352 123 456 789"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="patientId">Patient ID (if applicable)</Label>
              <Input
                id="patientId"
                value={formData.patientId}
                onChange={(e) => handleInputChange('patientId', e.target.value)}
                placeholder="e.g., ML-123456"
              />
            </div>
          </div>

          {/* Incident Details */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="incidentDate">
                Incident Date <span className="text-red-500">*</span>
              </Label>
              <Input
                id="incidentDate"
                type="date"
                value={formData.incidentDate}
                onChange={(e) => handleInputChange('incidentDate', e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="location">Location</Label>
              <Input
                id="location"
                value={formData.location}
                onChange={(e) => handleInputChange('location', e.target.value)}
                placeholder="e.g., Luxembourg City, Home delivery"
              />
            </div>
          </div>

          {/* Description */}
          <div className="space-y-2">
            <Label htmlFor="description">
              Detailed Description <span className="text-red-500">*</span>
            </Label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) => handleInputChange('description', e.target.value)}
              placeholder="Please provide a detailed description of the safety concern, including what happened, when, and any relevant circumstances..."
              rows={5}
              required
            />
            <p className="text-xs text-gray-500">
              Be as specific as possible. Include medication names, provider names, or any other relevant details.
            </p>
          </div>

          {/* Actions Taken */}
          <div className="space-y-2">
            <Label htmlFor="actionsTaken">Actions Already Taken</Label>
            <Textarea
              id="actionsTaken"
              value={formData.actionsTaken}
              onChange={(e) => handleInputChange('actionsTaken', e.target.value)}
              placeholder="Have you already contacted a doctor, stopped medication, or taken any other actions?"
              rows={3}
            />
          </div>

          {/* Witness Information */}
          <div className="space-y-2">
            <Label htmlFor="witnessInfo">Witness Information (if applicable)</Label>
            <Textarea
              id="witnessInfo"
              value={formData.witnessInfo}
              onChange={(e) => handleInputChange('witnessInfo', e.target.value)}
              placeholder="Names and contact information of any witnesses"
              rows={2}
            />
          </div>

          {/* Privacy Notice */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div className="flex gap-3">
              <FileText className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
              <div className="text-sm text-blue-900">
                <p className="mb-2">
                  <strong>Privacy & Confidentiality:</strong>
                </p>
                <p className="text-blue-800">
                  Your report will be handled confidentially in accordance with GDPR and healthcare privacy regulations. 
                  Information will only be shared with relevant safety team members and regulatory authorities as required by law.
                </p>
              </div>
            </div>
          </div>

          {/* Submit Buttons */}
          <div className="flex gap-3 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="flex-1"
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="flex-1 bg-red-600 hover:bg-red-700 text-white"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                  Submitting...
                </>
              ) : (
                <>
                  <Send className="w-4 h-4 mr-2" />
                  Submit Report
                </>
              )}
            </Button>
          </div>

          <p className="text-xs text-gray-500 text-center">
            Our safety team will review your report within 24 hours and contact you if additional information is needed.
          </p>
        </form>
      </DialogContent>
    </Dialog>
  );
}