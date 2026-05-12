import { RecruitmentHeader } from "../components/RecruitmentHeader";
import { Footer } from "../components/Footer";
import { useAuth } from "../components/AuthContext";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Input } from "../components/ui/input";
import { Textarea } from "../components/ui/textarea";
import { 
  MessageSquare, 
  Send,
  Search,
  Calendar,
  Paperclip,
  Star,
  Trash2,
  Archive,
  MoreVertical
} from "lucide-react";
import { useEffect, useState } from "react";
import { useRecruitmentAPI } from "../hooks/useRecruitmentAPI";
import { toast } from "sonner";

export function CandidateMessages() {
  const { user, isAuthenticated } = useAuth();
  const api = useRecruitmentAPI();
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [messageText, setMessageText] = useState("");
  const [threads, setThreads] = useState<any[]>([]);
  const [currentThread, setCurrentThread] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) {
      window.location.href = '#/login';
      return;
    }

    // Fetch message threads
    const fetchData = async () => {
      try {
        setLoading(true);
        const data = await api.fetchMessages();
        setThreads(data);
        
        // Auto-select first thread if exists
        if (data.length > 0) {
          setSelectedThreadId(data[0].id);
        }
      } catch (error) {
        console.error('Error fetching messages:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [isAuthenticated]);

  // Fetch thread details when selected
  useEffect(() => {
    if (!selectedThreadId) return;

    const fetchThread = async () => {
      try {
        const thread = await api.getMessageThread(selectedThreadId);
        setCurrentThread(thread);
      } catch (error) {
        console.error('Error fetching thread:', error);
      }
    };

    fetchThread();
  }, [selectedThreadId]);

  if (!isAuthenticated || !user) {
    return null;
  }

  const handleSendMessage = async () => {
    if (messageText.trim() && selectedThreadId) {
      setSending(true);
      try {
        await api.sendMessage(selectedThreadId, messageText);
        setMessageText("");
        // Refresh current thread to show new message
        const thread = await api.getMessageThread(selectedThreadId);
        setCurrentThread(thread);
      } catch (error) {
        console.error('Error sending message:', error);
        toast.error('Failed to send message');
      } finally {
        setSending(false);
      }
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-teal-50">
      <RecruitmentHeader />
      
      <main className="max-w-7xl mx-auto px-6 lg:px-8 py-12">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl text-gray-900 mb-2">
            Messages
          </h1>
          <p className="text-gray-600">
            Communicate with recruiters and hiring managers
          </p>
        </div>

        {/* Messages Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Thread List */}
          <Card className="lg:col-span-1 p-0 overflow-hidden h-[700px] flex flex-col">
            {/* Search */}
            <div className="p-4 border-b border-gray-200">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                <Input 
                  placeholder="Search messages..." 
                  className="pl-9"
                />
              </div>
            </div>

            {/* Thread List */}
            <div className="flex-1 overflow-y-auto">
              {threads.map((thread) => (
                <div
                  key={thread.id}
                  onClick={() => setSelectedThreadId(thread.id)}
                  className={`p-4 border-b border-gray-200 cursor-pointer transition-colors ${
                    selectedThreadId === thread.id 
                      ? 'bg-teal-50 border-l-4 border-l-teal-600' 
                      : 'hover:bg-gray-50'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {/* Avatar */}
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-teal-400 to-blue-500 flex items-center justify-center text-white font-semibold flex-shrink-0">
                      {thread.from ? thread.from.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) : 'NA'}
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-2">
                          <h3 className={`font-medium truncate ${thread.unread ? 'text-gray-900' : 'text-gray-700'}`}>
                            {thread.from}
                          </h3>
                        </div>
                        <span className="text-xs text-gray-500 flex-shrink-0">{thread.date}</span>
                      </div>
                      <p className="text-xs text-teal-600 mb-1">{thread.subject}</p>
                      <p className={`text-sm truncate ${thread.unread ? 'text-gray-900 font-medium' : 'text-gray-600'}`}>
                        {thread.preview}
                      </p>
                    </div>

                    {/* Unread Badge */}
                    {thread.unread && (
                      <div className="w-2 h-2 rounded-full bg-teal-600 flex-shrink-0 mt-2"></div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* Message Thread */}
          <Card className="lg:col-span-2 p-0 overflow-hidden h-[700px] flex flex-col">
            {currentThread ? (
              <>
                {/* Thread Header */}
                <div className="p-4 border-b border-gray-200 bg-white">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-teal-400 to-blue-500 flex items-center justify-center text-white font-semibold">
                        {currentThread.avatar}
                      </div>
                      <div>
                        <h2 className="font-semibold text-gray-900">{currentThread.name}</h2>
                        <p className="text-sm text-teal-600">{currentThread.position}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button variant="ghost" size="sm">
                        <Star className={currentThread.starred ? "w-4 h-4 text-yellow-500 fill-yellow-500" : "w-4 h-4"} />
                      </Button>
                      <Button variant="ghost" size="sm">
                        <Archive className="w-4 h-4" />
                      </Button>
                      <Button variant="ghost" size="sm">
                        <MoreVertical className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                </div>

                {/* Messages */}
                <div className="flex-1 overflow-y-auto p-4 bg-gray-50 space-y-4">
                  {currentThread.messages.map((msg) => (
                    <div key={msg.id} className={`flex ${msg.isRecruiter ? 'justify-start' : 'justify-end'}`}>
                      <div className={`flex items-start gap-3 max-w-[70%] ${msg.isRecruiter ? '' : 'flex-row-reverse'}`}>
                        {/* Avatar */}
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white font-semibold flex-shrink-0 ${
                          msg.isRecruiter 
                            ? 'bg-gradient-to-br from-teal-400 to-blue-500' 
                            : 'bg-gradient-to-br from-purple-400 to-pink-500'
                        }`}>
                          {msg.senderAvatar}
                        </div>

                        {/* Message Bubble */}
                        <div>
                          <div className={`rounded-lg p-3 ${
                            msg.isRecruiter 
                              ? 'bg-white border border-gray-200' 
                              : 'bg-teal-600 text-white'
                          }`}>
                            <p className="text-sm">{msg.message}</p>
                          </div>
                          <p className={`text-xs text-gray-500 mt-1 ${msg.isRecruiter ? '' : 'text-right'}`}>
                            {msg.timestamp}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Message Input */}
                <div className="p-4 border-t border-gray-200 bg-white">
                  <div className="flex items-end gap-2">
                    <Button variant="ghost" size="sm" className="flex-shrink-0">
                      <Paperclip className="w-4 h-4" />
                    </Button>
                    <Textarea
                      placeholder="Type your message..."
                      value={messageText}
                      onChange={(e) => setMessageText(e.target.value)}
                      className="flex-1 min-h-[60px] max-h-[120px] resize-none"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSendMessage();
                        }
                      }}
                    />
                    <Button 
                      className="bg-teal-600 hover:bg-teal-700 text-white flex-shrink-0"
                      onClick={handleSendMessage}
                      disabled={!messageText.trim() || sending}
                    >
                      <Send className="w-4 h-4" />
                    </Button>
                  </div>
                  <p className="text-xs text-gray-500 mt-2">Press Enter to send, Shift + Enter for new line</p>
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-gray-500">
                <div className="text-center">
                  <MessageSquare className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>Select a conversation to view messages</p>
                </div>
              </div>
            )}
          </Card>
        </div>
      </main>

      <Footer />
    </div>
  );
}

export default CandidateMessages;