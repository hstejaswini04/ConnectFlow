import dotenv from "dotenv";
import mongoose from "mongoose";
import bcrypt from "bcrypt";
import User from "../src/models/User.js";

dotenv.config();
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { io } from "socket.io-client";

const BASE = "http://localhost:5000";
const ORIGIN = "http://localhost:5173";

const suffix = randomUUID().slice(0, 8);

const api = async (path, method = "GET", body, token) => {
  const headers = {
    "Content-Type": "application/json",
    Origin: ORIGIN,
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${BASE}/api${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  return {
    status: response.status,
    data: await response.json(),
  };
};

const registerUser = async (label) => {
  const username = `${label}_${suffix}`;
  const password = "ConnectFlow@123";

  if (!process.env.MONGODB_URI) {
    throw new Error("Missing development database URI");
  }

  const uri = new URL(process.env.MONGODB_URI);

  if (uri.pathname !== "/connectflow_v2_dev") {
    throw new Error("Tests require connectflow_v2_dev");
  }

  if (mongoose.connection.readyState !== 1) {
    await mongoose.connect(process.env.MONGODB_URI);
  }

  if (mongoose.connection.name !== "connectflow_v2_dev") {
    throw new Error("Incorrect test database");
  }

  await User.create({
    name: `Test ${label}`,
    username,
    email: `${username}@example.com`,
    passwordHash: await bcrypt.hash(password, 12),
    isEmailVerified: true,
    emailVerifiedAt: new Date(),
  });

  const result = await api("/auth/login", "POST", {
    identifier: username,
    password,
  });

  assert.equal(result.status, 200);
  assert.ok(result.data.accessToken);

  return result.data;
};

const connectUsers = async (sender, recipient) => {
  const sent = await api(
    "/connections/request",
    "POST",
    { userId: recipient.user.id },
    sender.accessToken
  );

  assert.equal(sent.status, 200);

  const incoming = await api(
    "/connections/incoming",
    "GET",
    undefined,
    recipient.accessToken
  );

  assert.equal(incoming.status, 200);

  const request = incoming.data.requests.find(
    item => String(item.user._id) === sender.user.id
  );

  assert.ok(request);

  const accepted = await api(
    "/connections/accept",
    "POST",
    { connectionId: request._id },
    recipient.accessToken
  );

  assert.equal(accepted.status, 200);
};

const connectSocket = (token) =>
  new Promise((resolve, reject) => {
    const socket = io(BASE, {
      auth: { token },
      transports: ["websocket"],
      reconnection: false,
      timeout: 5000,
    });

    socket.once("socket:ready", () => {
      resolve(socket);
    });

    socket.once("connect_error", (error) => {
      socket.disconnect();
      reject(error);
    });
  });

const emitEvent = (socket, event, payload) =>
  socket.timeout(5000).emitWithAck(event, payload);

const waitForEvent = (socket, event, predicate) =>
  new Promise((resolve, reject) => {
    const handler = (data) => {
      if (!predicate(data)) return;

      clearTimeout(timer);
      socket.off(event, handler);
      resolve(data);
    };

    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timeout: ${event}`));
    }, 5000);

    socket.on(event, handler);
  });

test("ConnectFlow backend integration", {
  timeout: 60000,
}, async (t) => {
  let alice;
  let bob;
  let charlie;
  let conversationId;
  let messageId;

  let aliceSocket;
  let bobSocket;
  let charlieSocket;

  t.after(async () => {
    aliceSocket?.disconnect();
    bobSocket?.disconnect();
    charlieSocket?.disconnect();
    await mongoose.disconnect();
  });

  await t.test("01 - Backend health", async () => {
    const result = await api("/health");

    assert.equal(result.status, 200);
    assert.equal(result.data.database, "connected");
  });

  await t.test("02 - Create verified test users and sign in", async () => {
    alice = await registerUser("alice");
    bob = await registerUser("bob");
    charlie = await registerUser("charlie");

    assert.ok(alice.accessToken);
    assert.ok(bob.accessToken);
    assert.ok(charlie.accessToken);
    await connectUsers(alice, bob);
    await connectUsers(alice, charlie);
  });

  await t.test("03 - User discovery", async () => {
    const result = await api(
      `/users/search?q=${bob.user.username}`,
      "GET",
      undefined,
      alice.accessToken
    );

    assert.equal(result.status, 200);

    const found = result.data.users.find(
      (user) => user.username === bob.user.username
    );

    assert.ok(found);
    assert.equal(found.email, undefined);
    assert.equal(found.passwordHash, undefined);
  });

  await t.test("04 - Create private conversation", async () => {
    const result = await api(
      "/conversations/private",
      "POST",
      { userId: bob.user.id },
      alice.accessToken
    );

    assert.equal(result.status, 201);

    conversationId = result.data.conversation._id;

    assert.ok(conversationId);
  });

  await t.test("05 - Prevent duplicate conversations", async () => {
    const result = await api(
      "/conversations/private",
      "POST",
      { userId: alice.user.id },
      bob.accessToken
    );

    assert.equal(result.status, 200);
    assert.equal(
      result.data.conversation._id,
      conversationId
    );
  });

  await t.test("06 - Reject unauthorized history access", async () => {
    const result = await api(
      `/messages/${conversationId}`,
      "GET",
      undefined,
      charlie.accessToken
    );

    assert.equal(result.status, 404);
  });

  await t.test("07 - Authenticated socket connections", async () => {
    aliceSocket = await connectSocket(alice.accessToken);
    bobSocket = await connectSocket(bob.accessToken);
    charlieSocket = await connectSocket(charlie.accessToken);

    assert.ok(aliceSocket.connected);
    assert.ok(bobSocket.connected);
    assert.ok(charlieSocket.connected);
  });

  await t.test("08 - Real-time message delivery", async () => {
    const clientMessageId = randomUUID();

    const incoming = waitForEvent(
      bobSocket,
      "message:new",
      (message) =>
        message.clientMessageId === clientMessageId
    );

    const [result, received] = await Promise.all([
      emitEvent(aliceSocket, "message:send", {
        conversationId,
        clientMessageId,
        content: "Hello from ConnectFlow!",
      }),
      incoming,
    ]);

    assert.equal(result.success, true);
    assert.equal(
      received.content,
      "Hello from ConnectFlow!"
    );

    messageId = received._id;

    assert.ok(messageId);
  });

  await t.test("09 - Persistent message history", async () => {
    const result = await api(
      `/messages/${conversationId}`,
      "GET",
      undefined,
      bob.accessToken
    );

    assert.equal(result.status, 200);

    assert.ok(
      result.data.messages.some(
        (message) => message._id === messageId
      )
    );
  });

  await t.test("10 - Reject unauthorized socket message", async () => {
    const result = await emitEvent(
      charlieSocket,
      "message:send",
      {
        conversationId,
        clientMessageId: randomUUID(),
        content: "Unauthorized test",
      }
    );

    assert.equal(result.success, false);
  });

  await t.test("11 - Delivery receipt", async () => {
    const incoming = waitForEvent(
      aliceSocket,
      "message:receipt",
      (data) =>
        data.messageId === messageId &&
        data.status === "delivered"
    );

    const [result, receipt] = await Promise.all([
      emitEvent(bobSocket, "message:delivered", {
        messageId,
      }),
      incoming,
    ]);

    assert.equal(result.success, true);
    assert.equal(receipt.userId, bob.user.id);
  });

  await t.test("12 - Read receipt and unread count", async () => {
    const result = await emitEvent(
      bobSocket,
      "conversation:read",
      { conversationId }
    );

    assert.equal(result.success, true);
    assert.equal(result.unreadCount, 0);
  });

  await t.test("13 - Typing indicator", async () => {
    const incoming = waitForEvent(
      aliceSocket,
      "typing:update",
      (data) =>
        data.conversationId === conversationId &&
        data.userId === bob.user.id &&
        data.isTyping === true
    );

    bobSocket.emit("typing:set", {
      conversationId,
      isTyping: true,
    });

    const result = await incoming;

    assert.equal(result.isTyping, true);

    bobSocket.emit("typing:set", {
      conversationId,
      isTyping: false,
    });
  });

  await t.test("14 - Online presence", async () => {
    const result = await aliceSocket
      .timeout(5000)
      .emitWithAck("presence:list");

    assert.equal(result.success, true);

    assert.ok(
      result.onlineUsers.includes(bob.user.id)
    );
  });

  await t.test("15 - Group conversation creation", async () => {
    const result = await api(
      "/conversations/group",
      "POST",
      {
        name: "ConnectFlow Test Group",
        memberIds: [bob.user.id, charlie.user.id],
      },
      alice.accessToken
    );

    assert.equal(result.status, 201);
    assert.equal(result.data.conversation.type, "group");
    assert.equal(
      result.data.conversation.members.length,
      3
    );
  });
});