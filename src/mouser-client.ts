import type {
  Env,
  MouserKeywordRequest,
  MouserKeywordResponse,
  SearchRequest,
  UpstreamSearchResult,
} from "./types"

type Fetch = typeof fetch

export class MouserApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly retryAfter: string | null = null,
  ) {
    super(message)
    this.name = "MouserApiError"
  }
}

const parseErrorBody = async (response: Response): Promise<string> => {
  const text = await response.text()
  if (!text) return `${response.status} ${response.statusText}`

  try {
    const parsed = JSON.parse(text) as {
      Errors?: Array<{ Message?: string }>
      Message?: string
      ErrorMessage?: string
    }
    return String(
      parsed.Errors?.map((error) => error.Message)
        .filter(Boolean)
        .join("; ") ||
        parsed.Message ||
        parsed.ErrorMessage ||
        `${response.status} ${response.statusText}`,
    )
  } catch {
    return text.slice(0, 300)
  }
}

export const buildKeywordRequest = (
  request: SearchRequest,
): MouserKeywordRequest => {
  const common = {
    keyword: request.query.slice(0, 250),
    records: Math.min(50, Math.max(1, request.limit)),
    searchOptions: "InStock" as const,
    searchWithYourSignUpLanguage: "false" as const,
    mouserPaysCustomsAndDuties: false as const,
  }
  const manufacturerName = request.manufacturerNames[0]
  return manufacturerName
    ? {
        SearchByKeywordMfrNameRequest: {
          ...common,
          manufacturerName,
          pageNumber: Math.floor(request.offset / Math.max(1, request.limit)),
        },
      }
    : {
        SearchByKeywordRequest: {
          ...common,
          startingRecord: request.offset,
        },
      }
}

const parseRemaining = (headers: Headers): number | null => {
  const value =
    headers.get("x-ratelimit-remaining") ??
    headers.get("x-rate-limit-remaining") ??
    headers.get("ratelimit-remaining")
  if (!value) return null
  const parsed = Number.parseInt(value, 10)
  return Number.isNaN(parsed) ? null : parsed
}

export class MouserClient {
  private readonly env: Env
  private readonly platformFetch: Fetch

  constructor(env: Env, platformFetch: Fetch = fetch) {
    this.env = env
    this.platformFetch = (input, init) => platformFetch(input, init)
  }

  private get baseUrl(): string {
    return (this.env.MOUSER_API_BASE_URL ?? "https://api.mouser.com").replace(
      /\/$/,
      "",
    )
  }

  async keywordSearch(request: SearchRequest): Promise<UpstreamSearchResult> {
    if (!this.env.MOUSER_API_KEY) {
      throw new MouserApiError(
        "Mouser Search API key is not configured on this Worker",
        503,
      )
    }

    const pathname =
      request.manufacturerNames.length > 0
        ? "/api/v2/search/keywordandmanufacturer"
        : "/api/v1/search/keyword"
    const url = new URL(`${this.baseUrl}${pathname}`)
    url.searchParams.set("apiKey", this.env.MOUSER_API_KEY)

    const response = await this.platformFetch(url, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
      },
      body: JSON.stringify(buildKeywordRequest(request)),
    })

    if (!response.ok) {
      throw new MouserApiError(
        `Mouser keyword search failed: ${await parseErrorBody(response)}`,
        response.status,
        response.headers.get("retry-after"),
      )
    }

    const body = (await response.json()) as MouserKeywordResponse
    const upstreamErrors = (body.Errors ?? [])
      .map((error) => error.Message ?? error.Code)
      .filter(Boolean)
    if (upstreamErrors.length > 0) {
      throw new MouserApiError(
        `Mouser keyword search failed: ${upstreamErrors.join("; ")}`,
        502,
      )
    }

    return {
      response: body,
      rateLimitRemaining: parseRemaining(response.headers),
    }
  }
}
