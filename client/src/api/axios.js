
import axios from "axios";

let accessToken = null;
let refreshPromise = null;
let sessionVersion = 0;
let tokenVersion = 0;

const REQUEST_TIMEOUT = 20000;
const REFRESH_TIMEOUT = 30000;

const excludedRoutes = [
  "/auth/login",
  "/auth/register",
  "/auth/refresh",
  "/auth/logout",
  "/auth/verify-email",
  "/auth/resend-verification",
  "/auth/forgot-password",
  "/auth/reset-password",
];

const api = axios.create({
  baseURL: "/api",
  withCredentials: true,
  timeout: REQUEST_TIMEOUT,

  headers: {
    "Content-Type": "application/json",
  },
});

// SESSION MANAGEMENT

export const setAccessToken = (token) => {
  sessionVersion += 1;
  tokenVersion += 1;
  accessToken = token || null;
};

export const getAccessToken = () => accessToken;

// Renew the access token without changing
// the current session identity.

const updateAccessToken = (token) => {
  accessToken = token;
  tokenVersion += 1;
};

// AUTHENTICATION ROUTE CHECK

const isExcludedRoute = (url = "") =>
  excludedRoutes.some(
    (route) =>
      url === route ||
      url.startsWith(`${route}/`) ||
      url.startsWith(`${route}?`)
  );

// ERROR CLASSIFICATION

const isSessionExpired = (error) => {
  const status = error.response?.status;

  return status === 401 || status === 403;
};

export const isTemporaryNetworkError = (error) => {
  if (axios.isCancel(error)) {
    return false;
  }

  const status = error.response?.status;

  return (
    error.code === "ECONNABORTED" ||
    error.code === "ETIMEDOUT" ||
    error.code === "ERR_NETWORK" ||
    status === 408 ||
    status === 429 ||
    (status >= 500 && status <= 599)
  );
};

// REFRESH ACCESS TOKEN

export const refreshAccessToken = async () => {
  // Share one refresh request between
  // simultaneous requests.

  if (refreshPromise) {
    return refreshPromise;
  }

  const refreshVersion = sessionVersion;

  const pending = api
    .post("/auth/refresh", {}, {
      timeout: REFRESH_TIMEOUT,
    })
    .then(({ data }) => {
      // Prevent outdated refresh responses
      // from restoring a changed session.

      if (sessionVersion !== refreshVersion) {
        throw new axios.CanceledError(
          "Authentication session changed."
        );
      }

      if (
        typeof data?.accessToken !== "string" ||
        !data.accessToken ||
        !data.user
      ) {
        throw new Error(
          "Invalid authentication response."
        );
      }

      updateAccessToken(data.accessToken);

      window.dispatchEvent(
        new CustomEvent("auth:refreshed", {
          detail: data.user,
        })
      );

      return data;
    })
    .catch((error) => {
      // Do not invalidate a newer session.

      if (sessionVersion !== refreshVersion) {
        throw error;
      }

      // Expire only rejected authentication
      // sessions, not temporary network failures.

      if (isSessionExpired(error)) {
        setAccessToken(null);

        window.dispatchEvent(
          new Event("auth:expired")
        );
      } else if (isTemporaryNetworkError(error)) {
        window.dispatchEvent(
          new CustomEvent(
            "auth:connection-error",
            {
              detail: {
                message:
                  "Connection interrupted. Reconnecting...",
              },
            }
          )
        );
      }

      throw error;
    })
    .finally(() => {
      if (refreshPromise === pending) {
        refreshPromise = null;
      }
    });

  refreshPromise = pending;

  return pending;
};

// REQUEST INTERCEPTOR

api.interceptors.request.use((config) => {
  // Prevent requests from being replayed
  // under a different authenticated session.

  if (
    config._retry &&
    config._sessionVersion !== sessionVersion
  ) {
    throw new axios.CanceledError(
      "Authentication session changed."
    );
  }

  if (accessToken) {
    config.headers.Authorization =
      `Bearer ${accessToken}`;
  } else {
    delete config.headers.Authorization;
  }

  config._sessionVersion = sessionVersion;
  config._tokenVersion = tokenVersion;

  return config;
});

// RESPONSE INTERCEPTOR

api.interceptors.response.use(
  (response) => response,

  async (error) => {
    const originalRequest = error.config;

    if (
      !originalRequest ||
      axios.isCancel(error)
    ) {
      return Promise.reject(error);
    }

    // Do not refresh tokens for authentication
    // endpoints or requests already retried.

    if (
      error.response?.status !== 401 ||
      originalRequest._retry ||
      isExcludedRoute(originalRequest.url)
    ) {
      return Promise.reject(error);
    }

    const requestSession =
      originalRequest._sessionVersion;

    if (requestSession !== sessionVersion) {
      return Promise.reject(
        new axios.CanceledError(
          "Authentication session changed."
        )
      );
    }

    originalRequest._retry = true;

    try {
      // Another request may already have
      // successfully renewed the token.

      if (
        !accessToken ||
        originalRequest._tokenVersion === tokenVersion
      ) {
        await refreshAccessToken();
      }

      // Confirm the original session is
      // still active before retrying.

      if (
        requestSession !== sessionVersion ||
        !accessToken
      ) {
        throw new axios.CanceledError(
          "Authentication session changed."
        );
      }

      originalRequest.headers.Authorization =
        `Bearer ${accessToken}`;

      return api(originalRequest);
    } catch (refreshError) {
      return Promise.reject(refreshError);
    }
  }
);

export default api;
