import axios from "axios";

let accessToken = null;
let refreshPromise = null;
let sessionVersion = 0;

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

// ACCESS TOKEN MANAGEMENT

export const setAccessToken = (token) => {
  sessionVersion += 1;
  accessToken = token || null;
};

export const getAccessToken = () => accessToken;

// AUTHENTICATION ROUTE CHECK

const isExcludedRoute = (url = "") =>
  excludedRoutes.some(
    (route) =>
      url === route ||
      url.startsWith(`${route}/`) ||
      url.startsWith(`${route}?`)
  );

// DEFINITIVE SESSION EXPIRATION

const isSessionExpired = (error) => {
  const status = error.response?.status;

  return status === 401 || status === 403;
};

// NETWORK ERROR CLASSIFICATION

export const isTemporaryNetworkError = (
  error
) => {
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
    status === 502 ||
    status === 503 ||
    status === 504
  );
};

// REFRESH ACCESS TOKEN

export const refreshAccessToken = async () => {
  if (refreshPromise) {
    return refreshPromise;
  }

  const refreshVersion = sessionVersion;

  refreshPromise = api
    .post("/auth/refresh", null, {
      timeout: REFRESH_TIMEOUT,
    })
    .then((response) => {
      const data = response.data;

      // Prevent an outdated refresh response
      // from restoring a changed session.

      if (sessionVersion !== refreshVersion) {
        throw new axios.CanceledError(
          "Authentication session changed."
        );
      }

      if (
        typeof data?.accessToken !== "string" ||
        !data.accessToken
      ) {
        throw new Error(
          "Invalid authentication response."
        );
      }

      setAccessToken(data.accessToken);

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

      // Expire only a definitively rejected
      // authentication session.

      if (isSessionExpired(error)) {
        setAccessToken(null);

        window.dispatchEvent(
          new Event("auth:expired")
        );
      } else if (
        isTemporaryNetworkError(error)
      ) {
        // Preserve the session during
        // temporary connectivity failures.

        window.dispatchEvent(
          new CustomEvent(
            "auth:connection-error",
            {
              detail: {
                message:
                  "Unable to reach the server. Please try again.",
              },
            }
          )
        );
      }

      throw error;
    })
    .finally(() => {
      refreshPromise = null;
    });

  return refreshPromise;
};

// REQUEST INTERCEPTOR

api.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.Authorization =
      `Bearer ${accessToken}`;
  } else {
    delete config.headers.Authorization;
  }

  config._sessionVersion = sessionVersion;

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

    const isExcluded = isExcludedRoute(
      originalRequest.url
    );

    if (
      error.response?.status !== 401 ||
      originalRequest._retry ||
      isExcluded
    ) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {
      // Never replay a request belonging
      // to a different authentication session.

      if (
        originalRequest._sessionVersion !==
        sessionVersion
      ) {
        return Promise.reject(
          new axios.CanceledError(
            "Authentication session changed."
          )
        );
      }

      const data = await refreshAccessToken();

      if (
        !accessToken ||
        accessToken !== data.accessToken
      ) {
        return Promise.reject(
          new axios.CanceledError(
            "Authentication session changed."
          )
        );
      }

      originalRequest.headers.Authorization =
        `Bearer ${data.accessToken}`;

      return api(originalRequest);
    } catch (refreshError) {
      return Promise.reject(refreshError);
    }
  }
);

export default api;