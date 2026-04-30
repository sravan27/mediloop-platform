// Messaging Screen - Time-Limited Communication System
import { useState, useRef, useEffect } from 'react';
import { 
  ChevronLeft, 
  Send,
  Paperclip,
  MoreVertical,
  Archive,
  Search,
  MessageSquare,
  Clock,
  CheckCheck,
  Check,
  Image as ImageIcon,
  X,
  AlertCircle,
  User,
  Pill,
  Calendar
} from 'lucide-react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Textarea } from '../ui/textarea';
import { Badge } from '../ui/badge';
import { Avatar, AvatarFallback } from '../ui/avatar';
import { useLanguage } from '../../contexts/LanguageContext';

interface MessagingScreenProps {
  darkMode: boolean;
  onNavigate: (screen: string) => void;
  userRole: 'patient' | 'doctor' | 'pharmacist';
}

type ConversationType = 'doctor-patient' | 'pharmacist-patient';
type ConversationStatus = 'active' | 'expired' | 'archived';

interface Message {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: 'patient' | 'doctor' | 'pharmacist';
  text: string;
  timestamp: Date;
  read: boolean;
  attachments?: { type: 'image' | 'document'; url: string; name: string }[];
}

interface Conversation {
  id: string;
  type: ConversationType;
  status: ConversationStatus;
  participants: {
    patient: { id: string; name: string; avatar?: string };
    other: { id: string; name: string; role: 'doctor' | 'pharmacist'; avatar?: string };
  };
  expiresAt: Date;
  lastMessage?: Message;
  unreadCount: number;
  context: string; // e.g., "Teleconsultation on Dec 29, 2024" or "Prescription #RX-12345"
  messages: Message[];
}

// Mock data
const mockConversations: Conversation[] = [
  {
    id: 'conv-1',
    type: 'doctor-patient',
    status: 'active',
    participants: {
      patient: { id: 'p1', name: 'Sarah Anderson' },
      other: { id: 'd1', name: 'Dr. Michael Chen', role: 'doctor' }
    },
    expiresAt: new Date(Date.now() + 18 * 60 * 60 * 1000), // 18 hours remaining
    context: 'Teleconsultation on Dec 29, 2024',
    unreadCount: 2,
    messages: [
      {
        id: 'm1',
        senderId: 'd1',
        senderName: 'Dr. Michael Chen',
        senderRole: 'doctor',
        text: 'Hello Sarah, thank you for the consultation today. Just a reminder to take the prescribed medication twice daily with meals.',
        timestamp: new Date(Date.now() - 3600000),
        read: true
      },
      {
        id: 'm2',
        senderId: 'p1',
        senderName: 'Sarah Anderson',
        senderRole: 'patient',
        text: 'Thank you doctor! Should I avoid any specific foods?',
        timestamp: new Date(Date.now() - 1800000),
        read: true
      },
      {
        id: 'm3',
        senderId: 'd1',
        senderName: 'Dr. Michael Chen',
        senderRole: 'doctor',
        text: 'Avoid dairy products for at least 2 hours before and after taking the medication. This helps with better absorption.',
        timestamp: new Date(Date.now() - 900000),
        read: false
      },
      {
        id: 'm4',
        senderId: 'd1',
        senderName: 'Dr. Michael Chen',
        senderRole: 'doctor',
        text: 'If you experience any side effects, please contact me immediately.',
        timestamp: new Date(Date.now() - 600000),
        read: false
      }
    ]
  },
  {
    id: 'conv-2',
    type: 'pharmacist-patient',
    status: 'active',
    participants: {
      patient: { id: 'p1', name: 'Sarah Anderson' },
      other: { id: 'ph1', name: 'Emma Wilson', role: 'pharmacist' }
    },
    expiresAt: new Date(Date.now() + 5 * 60 * 60 * 1000), // 5 hours remaining
    context: 'Prescription #RX-78945',
    unreadCount: 0,
    messages: [
      {
        id: 'm5',
        senderId: 'ph1',
        senderName: 'Emma Wilson',
        senderRole: 'pharmacist',
        text: 'Hi Sarah! Your prescription is being prepared. We will deliver it today by 3 PM.',
        timestamp: new Date(Date.now() - 7200000),
        read: true
      },
      {
        id: 'm6',
        senderId: 'p1',
        senderName: 'Sarah Anderson',
        senderRole: 'patient',
        text: 'Perfect, thank you!',
        timestamp: new Date(Date.now() - 7000000),
        read: true
      }
    ]
  },
  {
    id: 'conv-3',
    type: 'doctor-patient',
    status: 'expired',
    participants: {
      patient: { id: 'p1', name: 'Sarah Anderson' },
      other: { id: 'd2', name: 'Dr. Lisa Martinez', role: 'doctor' }
    },
    expiresAt: new Date(Date.now() - 1000),
    context: 'Consultation on Dec 27, 2024',
    unreadCount: 0,
    messages: [
      {
        id: 'm7',
        senderId: 'd2',
        senderName: 'Dr. Lisa Martinez',
        senderRole: 'doctor',
        text: 'Your test results came back normal. Continue with your current treatment plan.',
        timestamp: new Date(Date.now() - 86400000 * 2),
        read: true
      }
    ]
  }
];

export function MessagingScreen({ darkMode, onNavigate, userRole }: MessagingScreenProps) {
  const { t } = useLanguage();
  const [view, setView] = useState<'list' | 'conversation' | 'archived'>('list');
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [messageText, setMessageText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showMenu, setShowMenu] = useState(false);
  const [attachments, setAttachments] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (messagesEndRef.current && view === 'conversation') {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeConversation?.messages, view]);

  const gradientBg = darkMode 
    ? 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0f172a 100%)'
    : 'linear-gradient(135deg, #f0fdfa 0%, #ccfbf1 50%, #f0fdfa 100%)';

  const cardStyle = {
    background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
    boxShadow: darkMode 
      ? '0 8px 32px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(255, 255, 255, 0.05)' 
      : '0 8px 32px rgba(0, 0, 0, 0.1)',
    border: darkMode ? '1px solid rgba(255, 255, 255, 0.1)' : 'none',
    backdropFilter: 'blur(10px)'
  };

  const activeConversations = mockConversations.filter(c => c.status === 'active');
  const expiredConversations = mockConversations.filter(c => c.status === 'expired' || c.status === 'archived');

  const filteredActiveConversations = activeConversations.filter(c =>
    c.participants.other.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.context.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredArchivedConversations = expiredConversations.filter(c =>
    c.participants.other.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.context.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getTimeRemaining = (expiresAt: Date): string => {
    const now = new Date();
    const diff = expiresAt.getTime() - now.getTime();
    
    if (diff <= 0) return 'Expired';
    
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    
    if (hours > 0) {
      return `${hours}h ${minutes}m remaining`;
    }
    return `${minutes}m remaining`;
  };

  const handleSendMessage = () => {
    if (!messageText.trim() && attachments.length === 0) return;
    
    // In production, send message to backend
    console.log('Sending message:', messageText);
    setMessageText('');
    setAttachments([]);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setAttachments(Array.from(e.target.files));
    }
  };

  const openConversation = (conversation: Conversation) => {
    setActiveConversation(conversation);
    setView('conversation');
  };

  const archiveConversation = () => {
    // In production, archive conversation in backend
    console.log('Archiving conversation:', activeConversation?.id);
    setView('list');
    setActiveConversation(null);
  };

  const getOtherParticipant = (conversation: Conversation) => {
    if (userRole === 'patient') {
      return conversation.participants.other;
    } else if (userRole === 'doctor' && conversation.type === 'doctor-patient') {
      return conversation.participants.patient;
    } else if (userRole === 'pharmacist' && conversation.type === 'pharmacist-patient') {
      return conversation.participants.patient;
    }
    return conversation.participants.other;
  };

  // Conversation List View
  if (view === 'list') {
    return (
      <div 
        className="min-h-screen pt-8 pb-28 px-5"
        style={{ background: gradientBg }}
      >
        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-2xl font-semibold" style={{ color: darkMode ? 'white' : 'rgb(15, 23, 42)' }}>
                {t('mobileApp.messaging.title', 'Messages')}
              </h2>
              <p className="text-sm mt-1" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(100, 116, 139)' }}>
                {activeConversations.length} {t('mobileApp.messaging.activeChats', 'active chats')}
              </p>
            </div>
            <Button
              onClick={() => setView('archived')}
              style={{
                ...cardStyle,
                padding: '12px',
                border: 'none'
              }}
              className="rounded-xl"
            >
              <Archive className="w-5 h-5" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(100, 116, 139)' }} />
            </Button>
          </div>

          {/* Search Bar */}
          <div className="relative">
            <Search 
              className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5" 
              style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(100, 116, 139)' }}
            />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('mobileApp.messaging.searchPlaceholder', 'Search conversations...')}
              className="pl-12 pr-4 py-6 rounded-xl border-0"
              style={{
                ...cardStyle,
                color: darkMode ? 'white' : 'rgb(15, 23, 42)'
              }}
            />
          </div>
        </div>

        {/* Active Conversations */}
        <div className="space-y-3">
          {filteredActiveConversations.length === 0 ? (
            <div 
              className="p-8 rounded-2xl text-center"
              style={cardStyle}
            >
              <MessageSquare className="w-12 h-12 mx-auto mb-3" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(100, 116, 139)' }} />
              <p className="text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(100, 116, 139)' }}>
                {t('mobileApp.messaging.noActiveChats', 'No active conversations')}
              </p>
            </div>
          ) : (
            filteredActiveConversations.map((conversation) => {
              const other = getOtherParticipant(conversation);
              const isExpiringSoon = (conversation.expiresAt.getTime() - Date.now()) < 3 * 60 * 60 * 1000; // Less than 3 hours
              
              return (
                <div
                  key={conversation.id}
                  onClick={() => openConversation(conversation)}
                  className="p-4 rounded-2xl cursor-pointer transition-all hover:scale-[1.02]"
                  style={cardStyle}
                >
                  <div className="flex gap-3">
                    {/* Avatar */}
                    <div className="relative">
                      <Avatar className="w-12 h-12">
                        <AvatarFallback 
                          className="text-white"
                          style={{ 
                            background: conversation.type === 'doctor-patient' 
                              ? 'linear-gradient(135deg, #14b8a6, #06b6d4)'
                              : 'linear-gradient(135deg, #8b5cf6, #a78bfa)'
                          }}
                        >
                          {other.name.split(' ').map(n => n[0]).join('')}
                        </AvatarFallback>
                      </Avatar>
                      {conversation.type === 'doctor-patient' && (
                        <div 
                          className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full flex items-center justify-center"
                          style={{ background: 'linear-gradient(135deg, #14b8a6, #06b6d4)' }}
                        >
                          <User className="w-3 h-3 text-white" />
                        </div>
                      )}
                      {conversation.type === 'pharmacist-patient' && (
                        <div 
                          className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full flex items-center justify-center"
                          style={{ background: 'linear-gradient(135deg, #8b5cf6, #a78bfa)' }}
                        >
                          <Pill className="w-3 h-3 text-white" />
                        </div>
                      )}
                    </div>

                    {/* Conversation Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between mb-1">
                        <div className="flex-1 min-w-0">
                          <h3 className="font-semibold truncate" style={{ color: darkMode ? 'white' : 'rgb(15, 23, 42)' }}>
                            {other.name}
                          </h3>
                          <p className="text-xs" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(100, 116, 139)' }}>
                            {conversation.context}
                          </p>
                        </div>
                        {conversation.unreadCount > 0 && (
                          <Badge 
                            className="ml-2 rounded-full px-2 text-white"
                            style={{ background: 'linear-gradient(135deg, #f43f5e, #e11d48)' }}
                          >
                            {conversation.unreadCount}
                          </Badge>
                        )}
                      </div>

                      {conversation.lastMessage && (
                        <p 
                          className="text-sm truncate mb-2" 
                          style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(100, 116, 139)' }}
                        >
                          {conversation.lastMessage.text}
                        </p>
                      )}

                      {/* Time Remaining */}
                      <div className="flex items-center gap-2">
                        <Clock className={`w-4 h-4 ${isExpiringSoon ? 'animate-pulse' : ''}`} style={{ color: isExpiringSoon ? '#f43f5e' : (darkMode ? 'rgb(148, 163, 184)' : 'rgb(100, 116, 139)') }} />
                        <span className={`text-xs ${isExpiringSoon ? 'font-semibold' : ''}`} style={{ color: isExpiringSoon ? '#f43f5e' : (darkMode ? 'rgb(148, 163, 184)' : 'rgb(100, 116, 139)') }}>
                          {getTimeRemaining(conversation.expiresAt)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  // Archived Conversations View
  if (view === 'archived') {
    return (
      <div 
        className="min-h-screen pt-8 pb-28 px-5"
        style={{ background: gradientBg }}
      >
        {/* Header */}
        <div className="flex items-center gap-4 mb-6">
          <button 
            onClick={() => setView('list')}
            className="p-2 rounded-xl transition-all hover:scale-110"
            style={cardStyle}
          >
            <ChevronLeft className="w-6 h-6" style={{ color: darkMode ? 'white' : 'rgb(75, 85, 99)' }} />
          </button>
          <div>
            <h2 className="text-xl font-semibold" style={{ color: darkMode ? 'white' : 'rgb(15, 23, 42)' }}>
              {t('mobileApp.messaging.archived', 'Archived')}
            </h2>
            <p className="text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(100, 116, 139)' }}>
              {expiredConversations.length} {t('mobileApp.messaging.conversations', 'conversations')}
            </p>
          </div>
        </div>

        {/* Search Bar */}
        <div className="relative mb-6">
          <Search 
            className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5" 
            style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(100, 116, 139)' }}
          />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('mobileApp.messaging.searchPlaceholder', 'Search conversations...')}
            className="pl-12 pr-4 py-6 rounded-xl border-0"
            style={{
              ...cardStyle,
              color: darkMode ? 'white' : 'rgb(15, 23, 42)'
            }}
          />
        </div>

        {/* Archived Conversations */}
        <div className="space-y-3">
          {filteredArchivedConversations.length === 0 ? (
            <div 
              className="p-8 rounded-2xl text-center"
              style={cardStyle}
            >
              <Archive className="w-12 h-12 mx-auto mb-3" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(100, 116, 139)' }} />
              <p className="text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(100, 116, 139)' }}>
                {t('mobileApp.messaging.noArchivedChats', 'No archived conversations')}
              </p>
            </div>
          ) : (
            filteredArchivedConversations.map((conversation) => {
              const other = getOtherParticipant(conversation);
              
              return (
                <div
                  key={conversation.id}
                  onClick={() => openConversation(conversation)}
                  className="p-4 rounded-2xl cursor-pointer transition-all hover:scale-[1.02] opacity-75"
                  style={cardStyle}
                >
                  <div className="flex gap-3">
                    {/* Avatar */}
                    <Avatar className="w-12 h-12">
                      <AvatarFallback 
                        className="text-white"
                        style={{ 
                          background: conversation.type === 'doctor-patient' 
                            ? 'linear-gradient(135deg, #14b8a6, #06b6d4)'
                            : 'linear-gradient(135deg, #8b5cf6, #a78bfa)'
                        }}
                      >
                        {other.name.split(' ').map(n => n[0]).join('')}
                      </AvatarFallback>
                    </Avatar>

                    {/* Conversation Info */}
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold truncate" style={{ color: darkMode ? 'white' : 'rgb(15, 23, 42)' }}>
                        {other.name}
                      </h3>
                      <p className="text-xs mb-1" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(100, 116, 139)' }}>
                        {conversation.context}
                      </p>
                      {conversation.lastMessage && (
                        <p 
                          className="text-sm truncate" 
                          style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(100, 116, 139)' }}
                        >
                          {conversation.lastMessage.text}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  // Conversation Detail View
  if (view === 'conversation' && activeConversation) {
    const other = getOtherParticipant(activeConversation);
    const isExpired = activeConversation.status === 'expired' || activeConversation.status === 'archived';
    const timeRemaining = getTimeRemaining(activeConversation.expiresAt);

    return (
      <div 
        className="flex flex-col h-screen"
        style={{ background: gradientBg }}
      >
        {/* Header */}
        <div 
          className="px-5 py-4 border-b"
          style={{
            ...cardStyle,
            borderRadius: 0,
            borderBottom: darkMode ? '1px solid rgba(255, 255, 255, 0.1)' : '1px solid rgba(0, 0, 0, 0.05)'
          }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button 
                onClick={() => {
                  setView('list');
                  setActiveConversation(null);
                }}
                className="p-2 rounded-xl transition-all hover:scale-110"
                style={{
                  background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.03)'
                }}
              >
                <ChevronLeft className="w-5 h-5" style={{ color: darkMode ? 'white' : 'rgb(75, 85, 99)' }} />
              </button>

              <Avatar className="w-10 h-10">
                <AvatarFallback 
                  className="text-white"
                  style={{ 
                    background: activeConversation.type === 'doctor-patient' 
                      ? 'linear-gradient(135deg, #14b8a6, #06b6d4)'
                      : 'linear-gradient(135deg, #8b5cf6, #a78bfa)'
                  }}
                >
                  {other.name.split(' ').map(n => n[0]).join('')}
                </AvatarFallback>
              </Avatar>

              <div>
                <h3 className="font-semibold" style={{ color: darkMode ? 'white' : 'rgb(15, 23, 42)' }}>
                  {other.name}
                </h3>
                <p className="text-xs" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(100, 116, 139)' }}>
                  {activeConversation.context}
                </p>
              </div>
            </div>

            <button
              onClick={() => setShowMenu(!showMenu)}
              className="p-2 rounded-xl transition-all hover:scale-110"
              style={{
                background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.03)'
              }}
            >
              <MoreVertical className="w-5 h-5" style={{ color: darkMode ? 'white' : 'rgb(75, 85, 99)' }} />
            </button>
          </div>

          {/* Time Warning */}
          {!isExpired && (
            <div 
              className="mt-3 p-2 rounded-lg flex items-center gap-2"
              style={{
                background: timeRemaining.includes('Expired') || activeConversation.expiresAt.getTime() - Date.now() < 3 * 60 * 60 * 1000
                  ? 'rgba(244, 63, 94, 0.1)'
                  : darkMode ? 'rgba(148, 163, 184, 0.1)' : 'rgba(100, 116, 139, 0.1)'
              }}
            >
              <Clock className="w-4 h-4" style={{ color: timeRemaining.includes('Expired') ? '#f43f5e' : (darkMode ? 'rgb(148, 163, 184)' : 'rgb(100, 116, 139)') }} />
              <span className="text-xs" style={{ color: timeRemaining.includes('Expired') ? '#f43f5e' : (darkMode ? 'rgb(148, 163, 184)' : 'rgb(100, 116, 139)') }}>
                {timeRemaining}
              </span>
            </div>
          )}

          {isExpired && (
            <div 
              className="mt-3 p-3 rounded-lg flex items-center gap-2"
              style={{ background: 'rgba(244, 63, 94, 0.1)' }}
            >
              <AlertCircle className="w-5 h-5" style={{ color: '#f43f5e' }} />
              <span className="text-sm font-medium" style={{ color: '#f43f5e' }}>
                {t('mobileApp.messaging.conversationExpired', 'This conversation has expired')}
              </span>
            </div>
          )}
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {activeConversation.messages.map((message, index) => {
            const isCurrentUser = 
              (userRole === 'patient' && message.senderRole === 'patient') ||
              (userRole === 'doctor' && message.senderRole === 'doctor') ||
              (userRole === 'pharmacist' && message.senderRole === 'pharmacist');

            return (
              <div
                key={message.id}
                className={`flex ${isCurrentUser ? 'justify-end' : 'justify-start'}`}
              >
                <div className={`max-w-[80%] ${isCurrentUser ? 'order-2' : 'order-1'}`}>
                  {/* Sender Name (for received messages) */}
                  {!isCurrentUser && (
                    <p className="text-xs mb-1 px-1" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(100, 116, 139)' }}>
                      {message.senderName}
                    </p>
                  )}

                  {/* Message Bubble */}
                  <div
                    className="p-4 rounded-2xl"
                    style={isCurrentUser ? {
                      background: 'linear-gradient(135deg, #14b8a6, #06b6d4)',
                      color: 'white',
                      borderBottomRightRadius: '4px'
                    } : {
                      ...cardStyle,
                      color: darkMode ? 'white' : 'rgb(15, 23, 42)',
                      borderBottomLeftRadius: '4px'
                    }}
                  >
                    <p className="text-sm leading-relaxed">{message.text}</p>

                    {message.attachments && message.attachments.length > 0 && (
                      <div className="mt-2 space-y-2">
                        {message.attachments.map((att, i) => (
                          <div
                            key={i}
                            className="flex items-center gap-2 p-2 rounded-lg"
                            style={{
                              background: isCurrentUser ? 'rgba(255, 255, 255, 0.2)' : (darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.05)')
                            }}
                          >
                            <ImageIcon className="w-4 h-4" />
                            <span className="text-xs truncate">{att.name}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Timestamp and Read Status */}
                    <div className="flex items-center gap-2 mt-2 justify-end">
                      <span className="text-xs opacity-75">
                        {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                      {isCurrentUser && (
                        message.read ? (
                          <CheckCheck className="w-4 h-4" />
                        ) : (
                          <Check className="w-4 h-4" />
                        )
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>

        {/* Message Input */}
        {!isExpired && (
          <div 
            className="px-5 py-4 border-t"
            style={{
              ...cardStyle,
              borderRadius: 0,
              borderTop: darkMode ? '1px solid rgba(255, 255, 255, 0.1)' : '1px solid rgba(0, 0, 0, 0.05)'
            }}
          >
            {/* Attachments Preview */}
            {attachments.length > 0 && (
              <div className="mb-3 flex gap-2 flex-wrap">
                {attachments.map((file, index) => (
                  <div
                    key={index}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg"
                    style={{
                      background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.05)'
                    }}
                  >
                    <ImageIcon className="w-4 h-4" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(100, 116, 139)' }} />
                    <span className="text-xs" style={{ color: darkMode ? 'white' : 'rgb(15, 23, 42)' }}>{file.name}</span>
                    <button
                      onClick={() => setAttachments(attachments.filter((_, i) => i !== index))}
                      className="ml-1"
                    >
                      <X className="w-4 h-4" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(100, 116, 139)' }} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-end gap-2">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*,.pdf,.doc,.docx"
                onChange={handleFileSelect}
                className="hidden"
              />
              
              <button
                onClick={() => fileInputRef.current?.click()}
                className="p-3 rounded-xl transition-all hover:scale-110 mb-1"
                style={{
                  background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.05)'
                }}
              >
                <Paperclip className="w-5 h-5" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(100, 116, 139)' }} />
              </button>

              <Textarea
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                placeholder={t('mobileApp.messaging.typePlaceholder', 'Type a message...')}
                className="flex-1 rounded-xl border-0 resize-none min-h-[44px] max-h-[120px]"
                style={{
                  ...cardStyle,
                  color: darkMode ? 'white' : 'rgb(15, 23, 42)'
                }}
                onKeyPress={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage();
                  }
                }}
              />

              <button
                onClick={handleSendMessage}
                disabled={!messageText.trim() && attachments.length === 0}
                className="p-3 rounded-xl transition-all hover:scale-110 mb-1 disabled:opacity-50 disabled:cursor-not-allowed"
                style={{
                  background: 'linear-gradient(135deg, #14b8a6, #06b6d4)',
                  color: 'white'
                }}
              >
                <Send className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return null;
}
