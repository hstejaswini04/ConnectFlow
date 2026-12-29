import api from "../api/axios.js";

export const getProfile = async () => {
  const { data } = await api.get("/profile");

  return data.user;
};

export const updateProfile = async (details) => {
  const { data } = await api.patch(
    "/profile",
    details
  );

  return data.user;
};

export const updatePreferences = async (
  preferences
) => {
  const { data } = await api.patch(
    "/profile/preferences",
    preferences
  );

  return data.user;
};

export const uploadProfilePicture = async (file) => {
  if (!(file instanceof File)) {
    throw new Error("Please select an image.");
  }

  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/webp",
  ];

  if (!allowedTypes.includes(file.type)) {
    throw new Error(
      "Only JPEG, PNG and WebP images are supported."
    );
  }

  if (file.size > 2 * 1024 * 1024) {
    throw new Error(
      "Profile picture must not exceed 2 MB."
    );
  }

  const formData = new FormData();

  formData.append("avatar", file);

  const { data } = await api.post(
    "/profile/avatar",
    formData,
    {
      headers: {
        "Content-Type": undefined,
      },
      timeout: 30000,
    }
  );

  return data.user;
};

export const removeProfilePicture = async () => {
  const { data } = await api.delete(
    "/profile/avatar"
  );

  return data.user;
};