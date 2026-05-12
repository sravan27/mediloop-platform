// Messaging API Routes - Time-Limited Communication System
import { Hono } from 'npm:hono@4';
import * as kv from './kv_store.tsx';
import { createClient } from 'jsr:@supabase/supabase-js@2.49.8';

const app = new Hono();

// Initialize Supabase client
const supabase = () => createClient(
  Deno.env.get('SUPABASE_URL') || '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
);

// Type Definitions
interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderRole: 'patient' | 'doctor' | 'pharmacist';
  text: string;
  timestamp: string;
  read: boolean;
  attachments?: { type: 'image' | 'document'; url: string; name: string }[];
}

interface Conversation {
  id: string;
  type: 'doctor-patient' | 'pharmacist-patient';
  status: 'active' | 'expired' | 'archived';
  participants: {
    patient: { id: string; name: string };
    other: { id: string; name: string; role: 'doctor' | 'pharmacist' };
  };
  expiresAt: string;
  context: string; // e.g., "Teleconsultation on Dec 29, 2024"
  contextId: string; // e.g., consultation ID or prescription ID
  createdAt: string;
  lastMessageAt?: string;
  unreadCount: { [userId: string]: number };
}

// Helper function to check if user is authorized for this conversation
const isAuthorizedForConversation = (conversation: Conversation, userId: string): boolean => {
  return (
    conversation.participants.patient.id === userId ||
    conversation.participants.other.id === userId
  );
};

// Helper function to check if conversation has expired
const isConversationExpired = (conversation: Conversation): boolean => {
  return new Date(conversation.expiresAt) <= new Date();
};

// GET /conversations - Get all conversations for a user
app.get('/conversations', async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    if (!accessToken) {
      return c.json({ error: 'No authorization token provided' }, 401);
    }

    const { data: { user }, error: authError } = await supabase().auth.getUser(accessToken);
    if (authError || !user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    const userId = user.id;
    const status = c.req.query('status'); // 'active', 'expired', 'archived', or 'all'

    // Get all conversations from KV store
    const allConversations = await kv.getByPrefix('conversation:') || [];
    
    // Filter conversations for this user
    const userConversations = allConversations
      .filter((conv: Conversation) => isAuthorizedForConversation(conv, userId))
      .map((conv: Conversation) => {
        // Update status if expired
        if (conv.status === 'active' && isConversationExpired(conv)) {
          conv.status = 'expired';
        }
        return conv;
      });

    // Filter by status if specified
    let filteredConversations = userConversations;
    if (status && status !== 'all') {
      filteredConversations = userConversations.filter((conv: Conversation) => conv.status === status);
    }

    // Sort by last message time (most recent first)
    filteredConversations.sort((a: Conversation, b: Conversation) => {
      const aTime = new Date(a.lastMessageAt || a.createdAt).getTime();
      const bTime = new Date(b.lastMessageAt || b.createdAt).getTime();
      return bTime - aTime;
    });

    return c.json({ conversations: filteredConversations });
  } catch (error: any) {
    console.error('Error fetching conversations:', error);
    return c.json({ error: 'Failed to fetch conversations', details: error.message }, 500);
  }
});

// GET /conversations/:id - Get a specific conversation with messages
app.get('/conversations/:id', async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    if (!accessToken) {
      return c.json({ error: 'No authorization token provided' }, 401);
    }

    const { data: { user }, error: authError } = await supabase().auth.getUser(accessToken);
    if (authError || !user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    const conversationId = c.req.param('id');
    const conversation: Conversation | null = await kv.get(`conversation:${conversationId}`);

    if (!conversation) {
      return c.json({ error: 'Conversation not found' }, 404);
    }

    if (!isAuthorizedForConversation(conversation, user.id)) {
      return c.json({ error: 'Unauthorized to access this conversation' }, 403);
    }

    // Update status if expired
    if (conversation.status === 'active' && isConversationExpired(conversation)) {
      conversation.status = 'expired';
      await kv.set(`conversation:${conversationId}`, conversation);
    }

    // Get messages for this conversation
    const messages: Message[] = await kv.get(`messages:${conversationId}`) || [];

    // Mark messages as read for this user
    const updatedMessages = messages.map((msg: Message) => {
      if (msg.senderId !== user.id && !msg.read) {
        msg.read = true;
      }
      return msg;
    });

    // Update unread count
    if (conversation.unreadCount[user.id]) {
      conversation.unreadCount[user.id] = 0;
      await kv.set(`conversation:${conversationId}`, conversation);
    }

    // Save updated messages
    await kv.set(`messages:${conversationId}`, updatedMessages);

    return c.json({ conversation, messages: updatedMessages });
  } catch (error: any) {
    console.error('Error fetching conversation:', error);
    return c.json({ error: 'Failed to fetch conversation', details: error.message }, 500);
  }
});

// POST /conversations - Create a new conversation
app.post('/conversations', async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    if (!accessToken) {
      return c.json({ error: 'No authorization token provided' }, 401);
    }

    const { data: { user }, error: authError } = await supabase().auth.getUser(accessToken);
    if (authError || !user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    const body = await c.req.json();
    const { type, participants, context, contextId, duration } = body;

    if (!type || !participants || !context || !contextId) {
      return c.json({ error: 'Missing required fields: type, participants, context, contextId' }, 400);
    }

    // Calculate expiration time
    const expirationHours = duration || (type === 'doctor-patient' ? 24 : 48); // Default: 24h for doctor-patient, 48h for pharmacist-patient
    const expiresAt = new Date(Date.now() + expirationHours * 60 * 60 * 1000).toISOString();

    const conversationId = `conv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const conversation: Conversation = {
      id: conversationId,
      type,
      status: 'active',
      participants,
      expiresAt,
      context,
      contextId,
      createdAt: new Date().toISOString(),
      unreadCount: {}
    };

    await kv.set(`conversation:${conversationId}`, conversation);
    await kv.set(`messages:${conversationId}`, []);

    return c.json({ conversation }, 201);
  } catch (error: any) {
    console.error('Error creating conversation:', error);
    return c.json({ error: 'Failed to create conversation', details: error.message }, 500);
  }
});

// POST /conversations/:id/messages - Send a message
app.post('/conversations/:id/messages', async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    if (!accessToken) {
      return c.json({ error: 'No authorization token provided' }, 401);
    }

    const { data: { user }, error: authError } = await supabase().auth.getUser(accessToken);
    if (authError || !user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    const conversationId = c.req.param('id');
    const conversation: Conversation | null = await kv.get(`conversation:${conversationId}`);

    if (!conversation) {
      return c.json({ error: 'Conversation not found' }, 404);
    }

    if (!isAuthorizedForConversation(conversation, user.id)) {
      return c.json({ error: 'Unauthorized to send messages in this conversation' }, 403);
    }

    // Check if conversation is expired
    if (isConversationExpired(conversation)) {
      return c.json({ error: 'Cannot send messages in an expired conversation' }, 403);
    }

    const body = await c.req.json();
    const { text, attachments } = body;

    if (!text && (!attachments || attachments.length === 0)) {
      return c.json({ error: 'Message must contain text or attachments' }, 400);
    }

    // Get sender info
    const isPatient = conversation.participants.patient.id === user.id;
    const senderRole = isPatient ? 'patient' : conversation.participants.other.role;
    const senderName = isPatient ? conversation.participants.patient.name : conversation.participants.other.name;

    const messageId = `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const message: Message = {
      id: messageId,
      conversationId,
      senderId: user.id,
      senderName,
      senderRole,
      text,
      timestamp: new Date().toISOString(),
      read: false,
      attachments: attachments || []
    };

    // Get existing messages
    const messages: Message[] = await kv.get(`messages:${conversationId}`) || [];
    messages.push(message);
    await kv.set(`messages:${conversationId}`, messages);

    // Update conversation last message time and unread count
    conversation.lastMessageAt = message.timestamp;
    const otherUserId = isPatient ? conversation.participants.other.id : conversation.participants.patient.id;
    conversation.unreadCount[otherUserId] = (conversation.unreadCount[otherUserId] || 0) + 1;
    await kv.set(`conversation:${conversationId}`, conversation);

    return c.json({ message }, 201);
  } catch (error: any) {
    console.error('Error sending message:', error);
    return c.json({ error: 'Failed to send message', details: error.message }, 500);
  }
});

// PUT /conversations/:id/archive - Archive a conversation
app.put('/conversations/:id/archive', async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    if (!accessToken) {
      return c.json({ error: 'No authorization token provided' }, 401);
    }

    const { data: { user }, error: authError } = await supabase().auth.getUser(accessToken);
    if (authError || !user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    const conversationId = c.req.param('id');
    const conversation: Conversation | null = await kv.get(`conversation:${conversationId}`);

    if (!conversation) {
      return c.json({ error: 'Conversation not found' }, 404);
    }

    if (!isAuthorizedForConversation(conversation, user.id)) {
      return c.json({ error: 'Unauthorized to archive this conversation' }, 403);
    }

    conversation.status = 'archived';
    await kv.set(`conversation:${conversationId}`, conversation);

    return c.json({ conversation });
  } catch (error: any) {
    console.error('Error archiving conversation:', error);
    return c.json({ error: 'Failed to archive conversation', details: error.message }, 500);
  }
});

// Background job to auto-expire conversations (call this periodically)
app.post('/conversations/expire-old', async (c) => {
  try {
    // Get all active conversations
    const allConversations = await kv.getByPrefix('conversation:') || [];
    const activeConversations = allConversations.filter((conv: Conversation) => conv.status === 'active');

    let expiredCount = 0;
    for (const conversation of activeConversations) {
      if (isConversationExpired(conversation)) {
        conversation.status = 'expired';
        await kv.set(`conversation:${conversation.id}`, conversation);
        expiredCount++;
      }
    }

    return c.json({ message: `Expired ${expiredCount} conversations` });
  } catch (error: any) {
    console.error('Error expiring conversations:', error);
    return c.json({ error: 'Failed to expire conversations', details: error.message }, 500);
  }
});

export default app;
