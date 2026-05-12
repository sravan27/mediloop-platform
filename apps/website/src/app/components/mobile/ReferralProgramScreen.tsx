// Referral Program Details Screen
import { useState } from 'react';
import { ChevronLeft, Gift, Share2, Copy, Users, CheckCircle2, Clock, Star, Mail, MessageCircle } from 'lucide-react';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';
import { Separator } from '../ui/separator';
import { toast } from 'sonner@2.0.3';

interface ReferralProgramScreenProps {
  darkMode: boolean;
  onNavigate: (screen: string) => void;
  userRole: 'patient' | 'doctor' | 'pharmacist';
  userName: string;
}

export function ReferralProgramScreen({ darkMode, onNavigate, userRole, userName }: ReferralProgramScreenProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Generate referral code based on role and name
  const getReferralCode = () => {
    const prefix = userRole === 'doctor' ? 'DR' : userRole === 'pharmacist' ? 'PH' : 'PT';
    const nameCode = userName.replace(/[^A-Z]/g, '').toUpperCase().substring(0, 5);
    return `${prefix}-${nameCode}2024`;
  };

  const referralCode = getReferralCode();
  const referralLink = `https://mediloop.lu/join?ref=${referralCode}`;

  // Sample referral data
  const referralStats = {
    totalReferred: 12,
    subscribed: 5,
    pending: 7,
    pointsEarned: 2500,
    tier: 'Gold'
  };

  const referredUsers = [
    { id: '1', name: 'John Smith', status: 'subscribed', date: '2024-12-28', points: 500 },
    { id: '2', name: 'Sarah Lee', status: 'subscribed', date: '2024-12-20', points: 500 },
    { id: '3', name: 'Michael Chen', status: 'pending', date: '2024-12-18', points: 0 },
    { id: '4', name: 'Emma Wilson', status: 'subscribed', date: '2024-12-15', points: 500 },
    { id: '5', name: 'David Brown', status: 'pending', date: '2024-12-10', points: 0 },
  ];

  const handleCopyCode = () => {
    navigator.clipboard.writeText(referralCode);
    setCopiedCode(true);
    toast.success('Referral code copied to clipboard!', {
      duration: 2000,
      style: {
        background: darkMode ? 'rgb(31, 41, 55)' : 'white',
        color: darkMode ? 'white' : 'rgb(17, 24, 39)',
        border: `1px solid ${darkMode ? 'rgb(55, 65, 81)' : 'rgb(229, 231, 235)'}`
      }
    });
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleShareLink = () => {
    if (navigator.share) {
      navigator.share({
        title: 'Join Mediloop',
        text: `Join Mediloop with my referral code ${referralCode} and we both earn rewards!`,
        url: referralLink
      }).catch(() => {
        // Fallback to copying link
        navigator.clipboard.writeText(referralLink);
        setCopiedLink(true);
        toast.success('Referral link copied to clipboard!', {
          duration: 2000,
          style: {
            background: darkMode ? 'rgb(31, 41, 55)' : 'white',
            color: darkMode ? 'white' : 'rgb(17, 24, 39)',
            border: `1px solid ${darkMode ? 'rgb(55, 65, 81)' : 'rgb(229, 231, 235)'}`
          }
        });
        setTimeout(() => setCopiedLink(false), 2000);
      });
    } else {
      navigator.clipboard.writeText(referralLink);
      setCopiedLink(true);
      toast.success('Referral link copied to clipboard!', {
        duration: 2000,
        style: {
          background: darkMode ? 'rgb(31, 41, 55)' : 'white',
          color: darkMode ? 'white' : 'rgb(17, 24, 39)',
          border: `1px solid ${darkMode ? 'rgb(55, 65, 81)' : 'rgb(229, 231, 235)'}`
        }
      });
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const handleShareEmail = () => {
    const subject = 'Join Mediloop - Healthcare Made Simple';
    const body = `Hi!\n\nI've been using Mediloop for my healthcare needs and it's amazing! You should check it out.\n\nUse my referral code: ${referralCode}\nOr click this link: ${referralLink}\n\nWe both get rewards when you subscribe!\n\nBest regards`;
    window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  const getBackScreen = () => {
    if (userRole === 'doctor') return 'doctor-profile-settings';
    if (userRole === 'pharmacist') return 'pharmacist-profile-settings';
    return 'profile';
  };

  return (
    <div className="pt-8 pb-28 px-5">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <button 
          onClick={() => onNavigate(getBackScreen())}
          className="p-2 rounded-xl transition-all hover:scale-110"
          style={{
            background: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'white',
            boxShadow: darkMode ? '0 4px 12px rgba(0, 0, 0, 0.3)' : '0 4px 12px rgba(0, 0, 0, 0.08)'
          }}
        >
          <ChevronLeft className="w-6 h-6" style={{ color: darkMode ? 'white' : 'rgb(75, 85, 99)' }} />
        </button>
        <h2 className="text-xl font-semibold" style={{ color: darkMode ? 'white' : 'inherit' }}>
          Refer & Earn
        </h2>
      </div>

      {/* Referral Stats Card */}
      <div 
        className="p-6 rounded-3xl mb-6"
        style={{
          background: darkMode 
            ? 'linear-gradient(135deg, rgba(168, 85, 247, 0.2), rgba(236, 72, 153, 0.2))' 
            : 'linear-gradient(135deg, rgba(168, 85, 247, 0.1), rgba(236, 72, 153, 0.1))',
          boxShadow: darkMode ? '0 12px 24px rgba(0, 0, 0, 0.4)' : '0 12px 24px rgba(168, 85, 247, 0.2)'
        }}
      >
        <div className="text-center mb-4">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-full mb-3"
            style={{
              background: 'linear-gradient(135deg, rgb(168, 85, 247), rgb(236, 72, 153))',
              boxShadow: '0 8px 16px rgba(168, 85, 247, 0.4)'
            }}
          >
            <Gift className="w-10 h-10 text-white" />
          </div>
          <h3 className="text-sm mb-2" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
            Total Referral Earnings
          </h3>
          <p className="text-4xl font-bold mb-1" style={{ color: darkMode ? 'white' : 'inherit' }}>
            {referralStats.pointsEarned.toLocaleString()}
          </p>
          <p className="text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
            points earned • {referralStats.tier} Tier
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div 
            className="p-3 rounded-2xl text-center"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white'
            }}
          >
            <p className="text-xs mb-1" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
              Referred
            </p>
            <p className="text-2xl font-bold" style={{ color: 'rgb(168, 85, 247)' }}>
              {referralStats.totalReferred}
            </p>
          </div>
          <div 
            className="p-3 rounded-2xl text-center"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white'
            }}
          >
            <p className="text-xs mb-1" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
              Subscribed
            </p>
            <p className="text-2xl font-bold" style={{ color: 'rgb(34, 197, 94)' }}>
              {referralStats.subscribed}
            </p>
          </div>
          <div 
            className="p-3 rounded-2xl text-center"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white'
            }}
          >
            <p className="text-xs mb-1" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
              Pending
            </p>
            <p className="text-2xl font-bold" style={{ color: 'rgb(251, 146, 60)' }}>
              {referralStats.pending}
            </p>
          </div>
        </div>
      </div>

      {/* Referral Code Section */}
      <div 
        className="p-6 rounded-3xl mb-6"
        style={{
          background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
          boxShadow: darkMode ? '0 8px 16px rgba(0, 0, 0, 0.3)' : '0 8px 16px rgba(0, 0, 0, 0.08)'
        }}
      >
        <h3 className="mb-3 font-semibold" style={{ color: darkMode ? 'white' : 'inherit' }}>
          Your Referral Code
        </h3>
        
        <div className="p-4 rounded-2xl mb-4" style={{
          background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgb(249, 250, 251)',
          border: '2px dashed rgb(168, 85, 247)'
        }}>
          <div className="flex items-center justify-between">
            <span className="font-mono font-bold text-2xl" style={{ 
              color: 'rgb(168, 85, 247)' 
            }}>{referralCode}</span>
            <button 
              className="p-3 rounded-xl transition-all hover:scale-110"
              style={{
                background: copiedCode 
                  ? 'rgba(34, 197, 94, 0.2)' 
                  : 'rgba(168, 85, 247, 0.2)'
              }}
              onClick={handleCopyCode}
            >
              {copiedCode ? (
                <CheckCircle2 className="w-5 h-5" style={{ color: 'rgb(34, 197, 94)' }} />
              ) : (
                <Copy className="w-5 h-5" style={{ color: 'rgb(168, 85, 247)' }} />
              )}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Button
            variant="outline"
            className="rounded-xl"
            onClick={handleCopyCode}
          >
            <Copy className="w-4 h-4 mr-2" />
            Copy Code
          </Button>
          <Button
            className="rounded-xl"
            style={{
              background: 'linear-gradient(135deg, rgb(168, 85, 247), rgb(236, 72, 153))',
              color: 'white'
            }}
            onClick={handleShareLink}
          >
            <Share2 className="w-4 h-4 mr-2" />
            Share Link
          </Button>
        </div>
      </div>

      {/* Share Options */}
      <div className="mb-6">
        <h3 className="mb-3 font-semibold" style={{ color: darkMode ? 'white' : 'inherit' }}>
          Share Via
        </h3>
        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={handleShareEmail}
            className="p-4 rounded-2xl transition-all hover:scale-105"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
              boxShadow: darkMode ? '0 4px 12px rgba(0, 0, 0, 0.3)' : '0 4px 12px rgba(0, 0, 0, 0.08)'
            }}
          >
            <Mail className="w-6 h-6 mx-auto mb-2" style={{ color: 'rgb(59, 130, 246)' }} />
            <p className="text-sm font-medium" style={{ color: darkMode ? 'white' : 'inherit' }}>
              Email
            </p>
          </button>
          <button
            onClick={handleShareLink}
            className="p-4 rounded-2xl transition-all hover:scale-105"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
              boxShadow: darkMode ? '0 4px 12px rgba(0, 0, 0, 0.3)' : '0 4px 12px rgba(0, 0, 0, 0.08)'
            }}
          >
            <MessageCircle className="w-6 h-6 mx-auto mb-2" style={{ color: 'rgb(34, 197, 94)' }} />
            <p className="text-sm font-medium" style={{ color: darkMode ? 'white' : 'inherit' }}>
              Message
            </p>
          </button>
        </div>
      </div>

      {/* Reward Info */}
      <div 
        className="p-4 rounded-2xl mb-6"
        style={{
          background: darkMode ? 'rgba(34, 197, 94, 0.1)' : 'rgba(34, 197, 94, 0.08)',
          border: '1px solid rgba(34, 197, 94, 0.3)'
        }}
      >
        <div className="flex items-start gap-3">
          <Star className="w-5 h-5 flex-shrink-0 mt-0.5" style={{ color: 'rgb(34, 197, 94)' }} />
          <div>
            <p className="text-sm font-semibold mb-1" style={{ color: darkMode ? 'white' : 'inherit' }}>
              Earn 500 points for each referral!
            </p>
            <p className="text-xs" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
              You get points when your friend subscribes to any Mediloop plan. They also get a special welcome bonus!
            </p>
          </div>
        </div>
      </div>

      {/* Referral History */}
      <div className="mb-6">
        <h3 className="mb-3 font-semibold" style={{ color: darkMode ? 'white' : 'inherit' }}>
          Referral Activity
        </h3>
        <div 
          className="rounded-3xl overflow-hidden"
          style={{
            background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
            boxShadow: darkMode ? '0 8px 16px rgba(0, 0, 0, 0.3)' : '0 8px 16px rgba(0, 0, 0, 0.08)'
          }}
        >
          {referredUsers.map((user, index) => (
            <div key={user.id}>
              <div className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div 
                      className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0"
                      style={{
                        background: user.status === 'subscribed' 
                          ? 'rgba(34, 197, 94, 0.2)' 
                          : 'rgba(251, 146, 60, 0.2)'
                      }}
                    >
                      {user.status === 'subscribed' ? (
                        <CheckCircle2 className="w-5 h-5" style={{ color: 'rgb(34, 197, 94)' }} />
                      ) : (
                        <Clock className="w-5 h-5" style={{ color: 'rgb(251, 146, 60)' }} />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate" style={{ color: darkMode ? 'white' : 'inherit' }}>
                        {user.name}
                      </p>
                      <p className="text-xs" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
                        {user.date}
                      </p>
                    </div>
                  </div>
                  
                  {user.status === 'subscribed' ? (
                    <div className="flex items-center gap-1 ml-3">
                      <span className="font-bold text-sm" style={{ color: 'rgb(34, 197, 94)' }}>
                        +{user.points}
                      </span>
                      <Star className="w-4 h-4" style={{ color: 'rgb(251, 191, 36)' }} />
                    </div>
                  ) : (
                    <Badge className="ml-3" style={{ 
                      background: 'rgba(251, 146, 60, 0.2)', 
                      color: 'rgb(251, 146, 60)', 
                      border: 'none',
                      fontSize: '11px'
                    }}>
                      Pending
                    </Badge>
                  )}
                </div>
              </div>
              {index < referredUsers.length - 1 && <Separator />}
            </div>
          ))}
        </div>
      </div>

      {/* How It Works */}
      <div 
        className="p-4 rounded-2xl"
        style={{
          background: darkMode ? 'rgba(59, 130, 246, 0.1)' : 'rgba(59, 130, 246, 0.08)',
          border: '1px solid rgba(59, 130, 246, 0.3)'
        }}
      >
        <p className="text-sm font-semibold mb-2" style={{ color: darkMode ? 'white' : 'inherit' }}>
          💡 How It Works
        </p>
        <ol className="text-xs space-y-1" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
          <li>1. Share your unique referral code or link</li>
          <li>2. Your friend signs up using your code</li>
          <li>3. They subscribe to any Mediloop plan</li>
          <li>4. You both receive rewards instantly!</li>
        </ol>
      </div>
    </div>
  );
}
