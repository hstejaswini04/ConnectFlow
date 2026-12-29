import "dotenv/config";
import crypto from "node:crypto";

import {
  verifyEmailConnection,
  sendOTPEmail,
} from "../src/services/email.service.js";

const recipient = process.argv[2];

if (!recipient) {
  console.error("Please provide a recipient email address.");
  console.error("Usage: node scripts/test-email.js email@example.com");
  process.exit(1);
}

const testEmail = async () => {
  try {
    console.log("Checking SMTP connection...");

    await verifyEmailConnection();

    console.log("SMTP connection successful.");

    const otp = crypto.randomInt(
      0,
      1000000
    ).toString().padStart(6, "0");

    console.log("Sending test verification email...");

    await sendOTPEmail({
      email: recipient,
      otp,
      purpose: "verification",
    });

    console.log("Test email accepted by SMTP server.");
    console.log("Check your inbox and spam folder.");

  } catch (error) {
    console.error("Email test failed.");
    console.error("Error code:", error.code || "UNKNOWN");
    console.error("Reason:", error.message);

    process.exitCode = 1;
  }
};

await testEmail();