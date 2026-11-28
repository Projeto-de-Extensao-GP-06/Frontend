import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import {
  AGENT_CHAT_SESSION_STORAGE_KEY,
  STORAGE_USER_KEY,
  isCurrentChatUser,
  removeStoredChat,
} from "../src/app/utils/chatStorage.js";

afterEach(() => {
  delete globalThis.localStorage;
  delete globalThis.sessionStorage;
});

test("a conversa pertence à conta e à sessão de login atuais", () => {
  let storedUser = JSON.stringify({ id: 1, chatSessionId: "first" });
  globalThis.localStorage = { getItem: () => storedUser };

  assert.equal(isCurrentChatUser(1, "first"), true);
  assert.equal(isCurrentChatUser(2, "first"), false);
  storedUser = JSON.stringify({ id: 1, chatSessionId: "second" });
  assert.equal(isCurrentChatUser(1, "first"), false);
  storedUser = null;
  assert.equal(isCurrentChatUser(1, "first"), false);
});

test("o acesso ao armazenamento falha de forma fechada", () => {
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args);
  try {
    globalThis.localStorage = { getItem: () => { throw new Error("blocked"); } };
    assert.equal(isCurrentChatUser(1, "first"), false);
    globalThis.localStorage = { getItem: () => "invalid json" };
    assert.equal(isCurrentChatUser(1, "first"), false);
    globalThis.sessionStorage = { removeItem: () => { throw new Error("blocked"); } };
    removeStoredChat();
    assert.equal(warnings.length, 3);
  } finally {
    console.warn = originalWarn;
  }
});

test("a limpeza remove somente o cache local do chat", () => {
  const values = new Map([
    [AGENT_CHAT_SESSION_STORAGE_KEY, "chat"],
    [STORAGE_USER_KEY, "outro dado"],
  ]);
  globalThis.sessionStorage = { removeItem: (key) => values.delete(key) };

  removeStoredChat();
  assert.equal(values.has(AGENT_CHAT_SESSION_STORAGE_KEY), false);
  assert.equal(values.get(STORAGE_USER_KEY), "outro dado");
});
