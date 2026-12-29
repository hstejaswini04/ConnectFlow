import axios from "axios";

let accessToken = null;
let refreshPromise = null;

const api = axios.create({
  baseURL: "/api",
  withCredentials: true,
  timeout: 15000,

  headers: {
    "Content-Type": "application/json",
  },
});

export const setAccessToken = (token) => {
  accessToken = token;
};

export const getAccessToken = () => accessToken;

export const refreshAccessToken = async () => {
  if (!refreshPromise) {
    refreshPromise = api
      .post("/auth/refresh")
      .then((response) => {
        const data = response.data;

        setAccessToken(data.accessToken);

        window.dispatchEvent(
          new CustomEvent("auth:refreshed", {
            detail: data.user,
          })
        );

        return data;
      })
      .catch((error) => {
        setAccessToken(null);

        window.dispatchEvent(
          new Event("auth:expired")
        );

        throw error;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }

  return refreshPromise;
};

api.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.Authorization =
      `Bearer ${accessToken}`;
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,

  async (error) => {
    const originalRequest = error.config;

    if (!originalRequest) {
      return Promise.reject(error);
    }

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

    const isExcluded = excludedRoutes.some(
      (route) =>
        originalRequest.url?.startsWith(route)
    );

    if (
      error.response?.status === 401 &&
      !originalRequest._retry &&
      !isExcluded
    ) {
      originalRequest._retry = true;

      try {
        const data = await refreshAccessToken();

        originalRequest.headers.Authorization =
          `Bearer ${data.accessToken}`;

        return api(originalRequest);
      } catch (refreshError) {
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export default api;