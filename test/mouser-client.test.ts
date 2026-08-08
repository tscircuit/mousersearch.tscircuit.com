import { describe, expect, it, vi } from "vitest"
import { buildKeywordRequest, MouserClient } from "../src/mouser-client"
import type { Env, SearchRequest } from "../src/types"

const request: SearchRequest = {
  query: "10k resistor",
  limit: 10,
  offset: 20,
  responseKey: "components",
  sourceKind: "search",
  postFilters: {},
  manufacturerNames: ["YAGEO"],
  parametricFilters: [],
}

describe("MouserClient", () => {
  it("builds an in-stock V2 keyword/manufacturer request", () => {
    expect(buildKeywordRequest(request)).toEqual({
      SearchByKeywordMfrNameRequest: {
        keyword: "10k resistor",
        manufacturerName: "YAGEO",
        records: 10,
        pageNumber: 2,
        searchOptions: "InStock",
        searchWithYourSignUpLanguage: "false",
        mouserPaysCustomsAndDuties: false,
      },
    })
  })

  it("uses the V1 keyword request when no manufacturer is selected", () => {
    expect(buildKeywordRequest({ ...request, manufacturerNames: [] })).toEqual({
      SearchByKeywordRequest: {
        keyword: "10k resistor",
        records: 10,
        startingRecord: 20,
        searchOptions: "InStock",
        searchWithYourSignUpLanguage: "false",
        mouserPaysCustomsAndDuties: false,
      },
    })
  })

  it("uses the API key only on server-side upstream requests", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = []
    const mockFetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        calls.push({ url: String(input), init })
        return new Response(
          JSON.stringify({
            SearchResults: { NumberOfResult: 0, Parts: [] },
          }),
          {
            status: 200,
            headers: {
              "content-type": "application/json",
              "x-ratelimit-remaining": "998",
            },
          },
        )
      },
    )
    const env = {
      MOUSER_API_KEY: "test-api-key",
      MOUSER_API_BASE_URL: "https://api.example.test",
    } as Env
    const client = new MouserClient(env, mockFetch as typeof fetch)

    const first = await client.keywordSearch(request)
    const second = await client.keywordSearch(request)

    expect(first.rateLimitRemaining).toBe(998)
    expect(second.rateLimitRemaining).toBe(998)
    expect(calls).toHaveLength(2)
    expect(calls[0].url).toContain(
      "/api/v2/search/keywordandmanufacturer?apiKey=test-api-key",
    )
    expect(String(calls[0].init?.body)).not.toContain("test-api-key")
    expect(calls[0].init?.method).toBe("POST")
  })
})
