
const STORAGE_KEY = "connectflow:pending-invite";

const isValidToken = (token) =>
  typeof token === "string" &&
  /^[a-f0-9]{64}$/.test(token);

// SAVE PENDING INVITATION

export const savePendingInvite = (token) => {
  if (!isValidToken(token)) {
    return false;
  }

  try {
    sessionStorage.setItem(STORAGE_KEY, token);

    return true;
  } catch {
    return false;
  }
};

// READ PENDING INVITATION

export const getPendingInvite = () => {
  try {
    const token = sessionStorage.getItem(
      STORAGE_KEY
    );

    if (!isValidToken(token)) {
      sessionStorage.removeItem(STORAGE_KEY);

      return null;
    }

    return token;
  } catch {
    return null;
  }
};

// CLEAR PENDING INVITATION

export const clearPendingInvite = () => {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Browser storage may be unavailable.
  }
};

// GET POST-LOGIN DESTINATION

export const getPostLoginPath = () => {
  const token = getPendingInvite();

  return token
    ? `/invite/${token}`
    : "/chat";
};

// CONSUME PENDING INVITATION

export const consumePendingInvite = () => {
  const path = getPostLoginPath();

  clearPendingInvite();

  return path;
};
