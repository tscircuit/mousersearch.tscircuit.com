import { describe, expect, it } from "vitest"
import worker from "../src/index"
import type { Env } from "../src/types"

const context = {
  waitUntil() {},
  passThroughOnException() {},
} as unknown as ExecutionContext

describe("worker routes without upstream access", () => {
  it("serves health", async () => {
    const response = await worker.fetch(
      new Request("https://example.test/health"),
      {} as Env,
      context,
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true })
  })

  it("renders the jlcsearch-compatible category home", async () => {
    const response = await worker.fetch(
      new Request("https://example.test/"),
      {} as Env,
      context,
    )
    const html = await response.text()
    expect(html).toContain("Mouser In-Stock Parts Engine")
    expect(html).toContain("/resistors/list")
    expect(html).toContain("/microcontrollers/list")
  })

  it("rejects empty API searches before touching D1 or Mouser", async () => {
    const response = await worker.fetch(
      new Request("https://example.test/api/search"),
      {} as Env,
      context,
    )
    expect(response.status).toBe(400)
    expect(response.headers.get("content-type")).toContain("application/json")
    expect(await response.json()).toEqual({
      error: { message: "A non-empty q or search parameter is required" },
    })
  })
})
