import nodemailer from "nodemailer";

let transporter;

const getTransporter = () => {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    throw new Error("SMTP credentials are missing");
  }

  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === "true",
      requireTLS: true,

      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },

      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 20000,
    });
  }

  return transporter;
};

export const verifyEmailConnection = async () => {
  await getTransporter().verify();
  return true;
};

export const sendOTPEmail = async ({
  email,
  otp,
  purpose = "verification",
}) => {
  if (!/^\d{6}$/.test(String(otp))) {
    throw new Error("Invalid OTP format");
  }

  if (!["verification", "password-reset"].includes(purpose)) {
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
            ">
              Connect<span style="color:#38bfa9;">Flow</span>
            </h1>

            <h2 style="
              font-size:23px;
              text-align:center;
              margin-bottom:15px;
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
                YOUR VERIFICATION CODE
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
              color:#64748b;
              text-align:center;
              font-size:11px;
              line-height:1.8;
            ">
              ConnectFlow — Conversations without boundaries.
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

Your verification code is: ${otp}

This code is valid for ${expiry} minutes.

Never share this code with anyone.

If you did not request this code,
you can safely ignore this email.
  `;

  const result = await getTransporter().sendMail({
    from: {
      name: process.env.EMAIL_FROM_NAME || "ConnectFlow",
      address: process.env.SMTP_USER,
    },

    to: email,

    subject: isReset
      ? "ConnectFlow — Password reset code"
      : "ConnectFlow — Verify your email",

    text,
    html,
  });

  return {
    success: true,
    messageId: result.messageId,
  };
};