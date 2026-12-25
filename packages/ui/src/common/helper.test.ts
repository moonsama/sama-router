import { describe, expect, it } from "vitest"
import { rtkQueryErrorFormatter } from "./helper"

describe("rtkQueryErrorFormatter", () => {
  it("prefers the nested data.message and strips the NestJS exception prefix", () => {
    expect(
      rtkQueryErrorFormatter({ data: { message: "BadRequestException: Invalid captcha" } }),
    ).toBe("Invalid captcha")
  })

  it("falls back to data.error when message is absent", () => {
    expect(rtkQueryErrorFormatter({ data: { error: "boom" } })).toBe("boom")
  })

  it("falls back to the top-level error field", () => {
    expect(rtkQueryErrorFormatter({ error: "network" })).toBe("network")
  })

  it("stringifies an unknown error shape", () => {
    expect(rtkQueryErrorFormatter("plain string")).toBe("plain string")
  })
})
