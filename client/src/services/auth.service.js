import api, {
  setAccessToken,
  refreshAccessToken,
} from "../api/axios";

export const registerUser = async (details) => {
  const { data } = await api.post(
    "/auth/register",
    details,
    { timeout: 60000 }
  );

  return data;
};

export const loginUser = async (credentials) => {
  const { data } = await api.post(
    "/auth/login",
    credentials
  );

  setAccessToken(data.accessToken);

  return data;
};

export const verifyEmail = async (challengeId, otp) => {
  const { data } = await api.post(
    "/auth/verify-email",
    {
      challengeId,
      otp,
    }
  );

  return data;
};

export const resendVerification = async (challengeId) => {
  const { data } = await api.post(
    "/auth/resend-verification",
    { challengeId },
    { timeout: 60000 }
  );

  return data;
};

export const forgotPassword = async (email) => {
  const { data } = await api.post(
    "/auth/forgot-password",
    { email },
    { timeout: 60000 }
  );

  return data;
};

export const resetPassword = async (
  email,
  otp,
  newPassword
) => {
  const { data } = await api.post(
    "/auth/reset-password",
    {
      email,
      otp,
      newPassword,
    }
  );

  return data;
};

export const restoreSession = async () => {
  return refreshAccessToken();
};

export const logoutUser = async () => {
  try {
    const { data } = await api.post("/auth/logout");

    return data;
  } finally {
    setAccessToken(null);
  }
};

export const getCurrentUser = async () => {
  const { data } = await api.get("/auth/me");

  return data;
};