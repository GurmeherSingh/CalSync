const SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
const MAX_MESSAGES = 20;

function getOrCreateSession(conversationState, sessionId) {
  if (!conversationState.sessions) {
    conversationState.sessions = {};
  }

  const now = Date.now();
  let session = conversationState.sessions[sessionId];

  if (session) {
    const lastActivity = new Date(session.lastActivityAt).getTime();
    if (now - lastActivity > SESSION_TIMEOUT_MS) {
      // Session expired, create fresh one
      session = null;
    }
  }

  if (!session) {
    session = {
      id: sessionId,
      messages: [],
      context: {
        lastSearchResults: [],
        lastCourseId: null,
        lastFileIds: [],
      },
      createdAt: new Date().toISOString(),
      lastActivityAt: new Date().toISOString(),
    };
    conversationState.sessions[sessionId] = session;
  }

  session.lastActivityAt = new Date().toISOString();
  return session;
}

function addMessage(session, role, content, metadata = {}) {
  const message = {
    role,
    content,
    timestamp: new Date().toISOString(),
    ...metadata,
  };

  session.messages.push(message);

  // Trim to max messages, keeping recent ones
  if (session.messages.length > MAX_MESSAGES) {
    session.messages = session.messages.slice(-MAX_MESSAGES);
  }

  session.lastActivityAt = new Date().toISOString();
  return message;
}

function updateContext(session, contextUpdates) {
  Object.assign(session.context, contextUpdates);
  session.lastActivityAt = new Date().toISOString();
}

function getContext(session) {
  return session.context;
}

function getHistoryForPrompt(session, maxTurns = 10) {
  const messages = session.messages.slice(-maxTurns * 2);
  return messages.map((m) => ({
    role: m.role,
    content: m.content,
  }));
}

function cleanupExpiredSessions(conversationState) {
  if (!conversationState.sessions) return;

  const now = Date.now();
  const sessionIds = Object.keys(conversationState.sessions);

  for (const sessionId of sessionIds) {
    const session = conversationState.sessions[sessionId];
    const lastActivity = new Date(session.lastActivityAt).getTime();
    if (now - lastActivity > SESSION_TIMEOUT_MS) {
      delete conversationState.sessions[sessionId];
    }
  }
}

module.exports = {
  getOrCreateSession,
  addMessage,
  updateContext,
  getContext,
  getHistoryForPrompt,
  cleanupExpiredSessions,
  SESSION_TIMEOUT_MS,
  MAX_MESSAGES,
};
