export const STORAGE_USER_KEY = "@sgpj:user";
export const AGENT_CHAT_SESSION_STORAGE_KEY = "sgpj_maria_chat_session";

export function createChatSessionId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function getUserId(user) {
  return user?.id ?? user?.email ?? null;
}

export function getStoredUser(rawUser) {
  if (!rawUser) return null;
  try {
    return JSON.parse(rawUser);
  } catch (error) {
    console.warn("Não foi possível ler o usuário salvo localmente:", error);
    return null;
  }
}

export function isCurrentChatUser(userId, chatSessionId) {
  if (userId == null || !chatSessionId) return false;
  try {
    const user = getStoredUser(localStorage.getItem(STORAGE_USER_KEY));
    return getUserId(user) === userId && user?.chatSessionId === chatSessionId;
  } catch (error) {
    console.warn("Não foi possível verificar o usuário do chat:", error);
    return false;
  }
}

export function removeStoredChat() {
  try {
    sessionStorage.removeItem(AGENT_CHAT_SESSION_STORAGE_KEY);
  } catch (error) {
    console.warn("Não foi possível remover a sessão local do chat:", error);
  }
}
