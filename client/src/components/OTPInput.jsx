import { useRef } from "react";

export default function OTPInput({
  value,
  onChange,
  disabled = false,
}) {
  const inputRefs = useRef([]);

  const digits = Array.from(
    { length: 6 },
    (_, index) => value[index] || ""
  );

  const handleChange = (index, input) => {
    const numbers = input.replace(/\D/g, "");

    if (!numbers) {
      onChange(value.slice(0, index));
      return;
    }

    const next = (
      value.slice(0, index) +
      numbers +
      value.slice(index + numbers.length)
    ).slice(0, 6);

    onChange(next);

    inputRefs.current[
      Math.min(index + numbers.length, 5)
    ]?.focus();
  };

  const handleKeyDown = (event, index) => {
    if (
      event.key === "Backspace" &&
      !digits[index] &&
      index > 0
    ) {
      event.preventDefault();

      onChange(value.slice(0, index - 1));

      inputRefs.current[index - 1]?.focus();
    }

    if (event.key === "ArrowLeft" && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }

    if (event.key === "ArrowRight" && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (event) => {
    event.preventDefault();

    const pasted = event.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, 6);

    onChange(pasted);

    inputRefs.current[
      Math.min(pasted.length, 5)
    ]?.focus();
  };

  return (
    <div
      className="otp-input-group"
      onPaste={handlePaste}
    >
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(element) => {
            inputRefs.current[index] = element;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={
            index === 0 ? "one-time-code" : "off"
          }
          aria-label={`OTP digit ${index + 1}`}
          value={digit}
          placeholder="–"
          disabled={disabled}
          onFocus={(event) => event.target.select()}
          onChange={(event) =>
            handleChange(index, event.target.value)
          }
          onKeyDown={(event) =>
            handleKeyDown(event, index)
          }
        />
      ))}
    </div>
  );
}