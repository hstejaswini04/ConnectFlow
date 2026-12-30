
import api from "../api/axios";

const INVITE_TIMEOUT = 30000;

// VALIDATE INVITATION TOKEN

const isValidToken = (token) =>
  typeof token === "string" &&
  /^[a-f0-9]{64}$/.test(token);

const validateToken = (token) => {
  if (!isValidToken(token)) {
    throw new Error(
      "This invitation link is invalid."
    );
  }
};

// GENERATE PERSONAL INVITATION

export const generatePersonalInvite = async () => {
  const { data } = await api.post(
    "/invites",
    {},
    {
      timeout: INVITE_TIMEOUT,
    }
  );

  return data.invite;
};

// GET EXISTING INVITATION STATUS

export const getPersonalInvite = async (
  { signal } = {}
) => {
  const { data } = await api.get(
    "/invites",
    {
      signal,
      timeout: INVITE_TIMEOUT,
    }
  );

  return data.invite;
};

// PUBLIC INVITATION PREVIEW
// Available before authentication.

export const previewPublicInvitation = async (
  token,
  { signal } = {}
) => {
  validateToken(token);

  const { data } = await api.post(
    "/invites/public-preview",
    { token },
    {
      signal,
      timeout: INVITE_TIMEOUT,
    }
  );

  return data.invite;
};

// AUTHENTICATED INVITATION PREVIEW

export const previewInvitation = async (
  token,
  { signal } = {}
) => {
  validateToken(token);

  const { data } = await api.post(
    "/invites/preview",
    { token },
    {
      signal,
      timeout: INVITE_TIMEOUT,
    }
  );

  return data.invite;
};

// DISABLE PERSONAL INVITATION

export const revokePersonalInvite = async () => {
  const { data } = await api.delete(
    "/invites",
    {
      timeout: INVITE_TIMEOUT,
    }
  );

  return data;
};

// BUILD SHAREABLE INVITATION URL

export const buildInvitationUrl = (token) => {
  validateToken(token);

  return new URL(
    `/invite/${token}`,
    window.location.origin
  ).href;
};

// COPY INVITATION LINK

export const copyInvitationLink = async (
  token
) => {
  const url = buildInvitationUrl(token);

  if (!navigator.clipboard?.writeText) {
    throw new Error(
      "Clipboard is unavailable. Please copy the link manually."
    );
  }

  await navigator.clipboard.writeText(url);

  return url;
};
