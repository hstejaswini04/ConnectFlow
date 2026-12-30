
import {
  generateInvite,
  getInviteStatus,
  resolveInvite,
  revokeInvite,
} from "../services/invite.service.js";

// GENERATE PERSONAL INVITATION

export const createPersonalInvite = async (
  req,
  res,
  next
) => {
  try {
    const invite = await generateInvite(
      req.user._id
    );

    res.set("Cache-Control", "no-store");

    return res.status(201).json({
      success: true,
      message: "Invitation link generated.",
      invite,
    });
  } catch (error) {
    next(error);
  }
};

// GET PERSONAL INVITATION STATUS

export const getPersonalInvite = async (
  req,
  res,
  next
) => {
  try {
    const invite = await getInviteStatus(
      req.user._id
    );

    res.set("Cache-Control", "no-store");

    return res.status(200).json({
      success: true,
      invite,
    });
  } catch (error) {
    next(error);
  }
};

// PREVIEW INVITATION

export const previewInvite = async (
  req,
  res,
  next
) => {
  try {
    const token = req.body?.token;

    if (
      typeof token !== "string" ||
      !/^[a-f0-9]{64}$/.test(token)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid invitation link.",
      });
    }

    const invite = await resolveInvite(token);

    if (
      String(invite.owner.id) ===
      String(req.user._id)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "This is your own invitation link.",
      });
    }

    res.set("Cache-Control", "no-store");

    return res.status(200).json({
      success: true,
      invite,
    });
  } catch (error) {
    next(error);
  }
};

// REVOKE PERSONAL INVITATION

export const revokePersonalInvite = async (
  req,
  res,
  next
) => {
  try {
    await revokeInvite(req.user._id);

    res.set("Cache-Control", "no-store");

    return res.status(200).json({
      success: true,
      message: "Invitation link revoked.",
      active: false,
    });
  } catch (error) {
    next(error);
  }
};
