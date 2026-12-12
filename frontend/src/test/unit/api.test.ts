import { describe, expect, it } from "vitest";

import { toApiError } from "@/services/api";

/** Axios errors are plain objects with `isAxiosError`; this is the shape the interceptor
 * receives before it rejects with the normalised error. */
function axiosLike(status: number, data?: unknown) {
  return {
    isAxiosError: true,
    message: `Request failed with status code ${status}`,
    response: { status, data },
  };
}

describe("toApiError", () => {
  it("extracts the stable code, message and details from the API envelope", () => {
    const error = toApiError(
      axiosLike(409, {
        error: {
          code: "EVENT_CODE_ALREADY_EXISTS",
          message: "An event with this code already exists.",
          details: null,
        },
      }),
    );

    expect(error).toEqual({
      status: 409,
      code: "EVENT_CODE_ALREADY_EXISTS",
      message: "An event with this code already exists.",
      details: null,
    });
  });

  it("returns an already-normalised error unchanged (idempotent)", () => {
    const normalised = {
      status: 401,
      code: "INVALID_CREDENTIALS",
      message: "Invalid email or password.",
    };

    expect(toApiError(normalised)).toBe(normalised);
  });

  it("distinguishes an unreachable API from a rejected request", () => {
    const error = toApiError({ isAxiosError: true, message: "Network Error" });

    expect(error.code).toBe("NETWORK_ERROR");
    expect(error.status).toBe(0);
  });

  it("reports an error payload without an envelope as REQUEST_FAILED", () => {
    const error = toApiError(axiosLike(500, "<html>oops</html>"));

    expect(error.code).toBe("REQUEST_FAILED");
    expect(error.status).toBe(500);
  });

  it("falls back to UNKNOWN_ERROR for values it cannot interpret", () => {
    expect(toApiError(new Error("boom")).code).toBe("UNKNOWN_ERROR");
    expect(toApiError("nope").code).toBe("UNKNOWN_ERROR");
  });
});
