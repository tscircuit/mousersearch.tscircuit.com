export interface Env {
  DB: D1Database
  MOUSER_API_KEY: string
  MOUSER_API_BASE_URL?: string
  MOUSER_CACHE_TTL_SECONDS?: string
  MOUSER_STALE_TTL_SECONDS?: string
  MOUSER_MIN_REMAINING?: string
}

export interface MouserBaseFilter {
  Id?: string
  Value?: string
  ProductCount?: number
}

export interface MouserFilterValue {
  ProductCount?: number
  ValueId?: string
  ValueName?: string
}

export interface MouserParametricFilter {
  Category?: MouserBaseFilter
  ParameterId?: number
  ParameterName?: string
  FilterValues?: MouserFilterValue[]
}

export interface MouserFilterOptions {
  Manufacturers?: MouserBaseFilter[]
  ParametricFilters?: MouserParametricFilter[]
}

export interface MouserProductAttribute {
  AttributeName?: string
  AttributeValue?: string
  AttributeCost?: string
}

export interface MouserPriceBreak {
  Quantity?: number
  Price?: string
  Currency?: string
}

export interface MouserPart {
  Availability?: string
  AvailabilityInStock?: string
  FactoryStock?: string
  AvailableOnOrder?: string
  DataSheetUrl?: string
  Description?: string
  ImagePath?: string
  Category?: string
  MouserProductCategory?: string
  LeadTime?: string
  LifecycleStatus?: string
  Manufacturer?: string
  ActualMfrName?: string
  ManufacturerPartNumber?: string
  MouserPartNumber?: string
  ProductAttributes?: MouserProductAttribute[]
  PriceBreaks?: MouserPriceBreak[]
  ProductDetailUrl?: string
  ROHSStatus?: string
  IsDiscontinued?: string
}

export interface MouserError {
  Id?: number
  Code?: string
  Message?: string
  PropertyName?: string
}

export interface MouserKeywordResponse {
  Errors?: MouserError[]
  SearchResults?: {
    NumberOfResult?: number
    Parts?: MouserPart[]
  }
}

export interface ParametricFilterSelection {
  categoryId: string
  parameterId: number
  valueIds: string[]
}

export interface SearchRequest {
  query: string
  limit: number
  offset: number
  responseKey: string
  sourceKind: "search" | "category"
  postFilters: Record<string, string>
  manufacturerNames: string[]
  parametricFilters: ParametricFilterSelection[]
}

export type MouserKeywordRequest =
  | {
      SearchByKeywordRequest: {
        keyword: string
        records: number
        startingRecord: number
        searchOptions: "InStock"
        searchWithYourSignUpLanguage: "false"
        mouserPaysCustomsAndDuties: false
      }
    }
  | {
      SearchByKeywordMfrNameRequest: {
        keyword: string
        manufacturerName: string
        records: number
        pageNumber: number
        searchOptions: "InStock"
        searchWithYourSignUpLanguage: "false"
        mouserPaysCustomsAndDuties: false
      }
    }

export interface NormalizedPart {
  sensor_type?: string | null
  array_type?: string | null
  resolution?: string | null
  shutter?: string | null
  mouser_product_number: string
  supplier_part_number: string
  mfr: string
  manufacturer: string
  package: string
  description: string
  detailed_description: string
  stock: number
  price: number
  category: string
  subcategory: string
  product_url: string
  datasheet_url: string
  photo_url: string
  normally_stocking: boolean
  discontinued: boolean
  marketplace: boolean
  parameters: Record<string, string>
}

export interface SearchPayload {
  query: string
  components: NormalizedPart[]
  total: number
  filter_options: MouserFilterOptions
  source: "mouser"
  cached: boolean
  stale: boolean
  cache_expires_at: string
}

export interface SearchCacheRow {
  cache_key: string
  query: string
  request_json: string
  response_json: string
  response_key: string
  source_kind: "search" | "category"
  created_at: number
  refreshed_at: number
  expires_at: number
  stale_until: number
  last_accessed_at: number
  access_count: number
  api_rate_limit_remaining: number | null
}

export interface UpstreamSearchResult {
  response: MouserKeywordResponse
  rateLimitRemaining: number | null
}
