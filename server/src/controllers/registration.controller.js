import {
  startRegistration,
  completeRegistration,
  resendRegistrationOTP,
} from "../services/registration.service.js";

export const register = async (req, res, next) => {
  try {
    const result = await startRegistration(req.body);

    return res.status(201).json({
      success: true,
      ...result,
      message: result.emailSent
        ? "Check your email for the verification code."
        : "Unable to send the code. Please request a new code.",
    });
  } catch (error) {
    next(error);
  }
};

export const verifyEmail = async (req, res, next) => {
  try {
    const { challengeId, otp } = req.body;

    const result = await completeRegistration(
      challengeId,
      otp
    );

    return res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const resendVerification = async (
  req,
  res,
  next
) => {
  try {
    const { challengeId } = req.body;

    const result = await resendRegistrationOTP(
      challengeId
    );

    return res.status(200).json({
      ...result,
      message: "A new verification code has been sent.",
    });
  } catch (error) {
    next(error);
  }
};