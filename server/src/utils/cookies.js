const COOKIE_NAME = "connectflow_refresh";

const getCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/api/auth",
});

export const setRefreshCookie = (res, token, expiresAt) => {
  res.cookie(COOKIE_NAME, token, {
    ...getCookieOptions(),
    expires: expiresAt,
  });
};

export const clearRefreshCookie = (res) => {
  res.clearCookie(COOKIE_NAME, getCookieOptions());
};

export const getRefreshCookie = (req) => {
  return req.cookies?.[COOKIE_NAME];
};