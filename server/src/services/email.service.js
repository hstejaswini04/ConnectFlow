
const BREVO_API_URL =
  "https://api.brevo.com/v3/smtp/email";

const getEmailConfig = () => {
  const apiKey = process.env.BREVO_API_KEY?.trim();

  const senderEmail =
    process.env.BREVO_SENDER_EMAIL?.trim();

  const senderName =
    process.env.BREVO_SENDER_NAME?.trim() ||
    "ConnectFlow";

  if (!apiKey || !senderEmail) {
    throw new Error(
      "Brevo email configuration is missing"
    );
  }

  return {
    apiKey,
    senderEmail,
    senderName,
  };
};

const sendBrevoRequest = async (payload) => {
  const { apiKey } = getEmailConfig();

  let response;

  try {
    response = await fetch(BREVO_API_URL, {
      method: "POST",

      headers: {
        accept: "application/json",
        "content-type": "application/json",
        "api-key": apiKey,
      },

      body: JSON.stringify(payload),

      signal: AbortSignal.timeout(20000),
    });
  } catch (error) {
    const requestError = new Error(
      "Unable to connect to the email service"
    );

    requestError.code =
      error.name === "TimeoutError" ||
      error.name === "AbortError"
        ? "ETIMEDOUT"
        : "EMAIL_NETWORK_ERROR";

    throw requestError;
  }

  const result = await response
    .json()
    .catch(() => ({}));

  if (!response.ok) {
    const error = new Error(
      `Brevo email request failed (${response.status})`
    );

    error.code = `BREVO_${response.status}`;

    console.error(
      "Brevo email delivery failed:",
      response.status
    );

    throw error;
  }

  return result;
};

export const verifyEmailConnection = async () => {
  const {
    apiKey,
    senderEmail,
    senderName,
  } = getEmailConfig();

  // Sandbox mode validates the email request
  // without sending an actual email.

  const response = await fetch(BREVO_API_URL, {
    method: "POST",

    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "api-key": apiKey,
    },

    body: JSON.stringify({
      sender: {
        name: senderName,
        email: senderEmail,
      },

      to: [
        {
          email: senderEmail,
        },
      ],

      subject: "ConnectFlow email configuration test",

      textContent:
        "ConnectFlow email configuration validation.",

      headers: {
        "X-Sib-Sandbox": "drop",
      },
    }),

    signal: AbortSignal.timeout(20000),
  });

  if (!response.ok) {
    const error = new Error(
      `Brevo verification failed (${response.status})`
    );

    error.code = `BREVO_${response.status}`;

    throw error;
  }

  return true;
};

export const sendOTPEmail = async ({
  email,
  otp,
  purpose = "verification",
}) => {
  const { senderEmail, senderName } =
    getEmailConfig();

  if (
    typeof email !== "string" ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
      email.trim()
    )
  ) {
    throw new Error("Invalid recipient email");
  }

  if (!/^\d{6}$/.test(String(otp))) {
    throw new Error("Invalid OTP format");
  }

  if (
    !["verification", "password-reset"].includes(
      purpose
    )
  ) {
    throw new Error("Invalid email purpose");
  }

  const isReset = purpose === "password-reset";

  const title = isReset
    ? "Reset your password"
    : "Verify your email address";

  const description = isReset
    ? "We received a request to reset your ConnectFlow password."
    : "Welcome to ConnectFlow! Verify your email address to activate your account.";

  const expiry = Number(
    process.env.OTP_EXPIRY_MINUTES || 10
  );

  if (
    !Number.isFinite(expiry) ||
    expiry <= 0
  ) {
    throw new Error("Invalid OTP expiry configuration");
  }

  const html = `
    <!DOCTYPE html>
    <html lang="en">
      <body style="
        margin:0;
        padding:30px 12px;
        background:#101827;
        font-family:Arial,sans-serif;
        color:#f1f5f9;
      ">

        <div style="
          max-width:520px;
          margin:0 auto;
          background:#182334;
          border:1px solid #334155;
          border-radius:20px;
          overflow:hidden;
        ">

          <div style="
            height:5px;
            background:#38bfa9;
          "></div>

          <div style="padding:35px 28px;">

            <h1 style="
              margin:0 0 30px;
              font-size:30px;
              letter-spacing:-1px;
              text-align:center;
              color:#f1f5f9;
            ">
              Connect<span style="color:#38bfa9;">Flow</span>
            </h1>

            <h2 style="
              font-size:23px;
              text-align:center;
              margin-bottom:15px;
              color:#f1f5f9;
            ">
              ${title}
            </h2>

            <p style="
              color:#94a3b8;
              font-size:14px;
              line-height:1.8;
              text-align:center;
            ">
              ${description}
            </p>

            <div style="
              background:#101827;
              border:1px solid #38bfa9;
              border-radius:14px;
              padding:25px 12px;
              margin:30px 0;
              text-align:center;
            ">

              <p style="
                color:#94a3b8;
                font-size:11px;
                letter-spacing:2px;
                margin:0 0 15px;
              ">
                ${
                  isReset
                    ? "YOUR PASSWORD RESET CODE"
                    : "YOUR VERIFICATION CODE"
                }
              </p>

              <div style="
                color:#38bfa9;
                font-size:36px;
                font-weight:bold;
                letter-spacing:8px;
              ">
                ${otp}
              </div>

              <p style="
                color:#94a3b8;
                font-size:12px;
                margin:15px 0 0;
              ">
                Valid for ${expiry} minutes
              </p>

            </div>

            <p style="
              color:#94a3b8;
              font-size:13px;
              line-height:1.8;
            ">
              Never share this code with anyone.
              ConnectFlow will never ask you to disclose
              your verification code outside the application.
            </p>

            <p style="
              color:#94a3b8;
              font-size:13px;
              line-height:1.8;
            ">
              If you did not request this code,
              you can safely ignore this email.
            </p>

            <hr style="
              border:0;
              border-top:1px solid #334155;
              margin:25px 0;
            ">

            <p style="
              color:#94a3b8;
              text-align:center;
              font-size:11px;
              line-height:1.8;
            ">
              ConnectFlow &mdash; Conversations without boundaries.
              <br>
              This is an automated email.
            </p>

          </div>
        </div>

      </body>
    </html>
  `;

  const text = `
ConnectFlow

${title}

${description}

Your ${isReset ? "password reset" : "verification"} code is: ${otp}

This code is valid for ${expiry} minutes.

Never share this code with anyone.

If you did not request this code,
you can safely ignore this email.
  `;

  const result = await sendBrevoRequest({
    sender: {
      name: senderName,
      email: senderEmail,
    },

    to: [
      {
        email: email.trim(),
      },
    ],

    subject: isReset
      ? "ConnectFlow - Password reset code"
      : "ConnectFlow - Verify your email",

    textContent: text,

    htmlContent: html,

    tags: [
      "connectflow",
      isReset
        ? "password-reset"
        : "email-verification",
    ],
  });

  return {
    success: true,
    messageId: result.messageId,
  };
};
