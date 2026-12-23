import { filterImagingParts } from "./imaging"
import type {
  MouserFilterOptions,
  MouserKeywordResponse,
  MouserPart,
  NormalizedPart,
  SearchRequest,
} from "./types"

const normalizeWhitespace = (value: string | undefined): string =>
  (value ?? "").replace(/\s+/g, " ").trim()

const absoluteUrl = (value: string | undefined): string => {
  const normalized = normalizeWhitespace(value)
  return normalized.startsWith("//") ? `https:${normalized}` : normalized
}

const parseNumber = (value: string | undefined): number => {
  const match = normalizeWhitespace(value)
    .replaceAll(",", "")
    .match(/-?\d+(?:\.\d+)?/)
  return match ? Number(match[0]) : 0
}

const getParameters = (product: MouserPart): Record<string, string> => {
  const parameters: Record<string, string> = {}
  for (const attribute of product.ProductAttributes ?? []) {
    const name = normalizeWhitespace(attribute.AttributeName)
    const value = normalizeWhitespace(attribute.AttributeValue)
    if (name && value) parameters[name] = value
  }
  return parameters
}

const getUnitPrice = (product: MouserPart): number => {
  const priceBreaks = [...(product.PriceBreaks ?? [])].sort(
    (a, b) =>
      (a.Quantity ?? Number.MAX_SAFE_INTEGER) -
      (b.Quantity ?? Number.MAX_SAFE_INTEGER),
  )
  return parseNumber(priceBreaks[0]?.Price)
}

const isTrueLike = (value: string | undefined): boolean =>
  /^(true|yes|y|1)$/i.test(normalizeWhitespace(value))

const inferPackage = (product: MouserPart): string => {
  const haystack = [product.ManufacturerPartNumber, product.Description]
    .filter(Boolean)
    .join(" ")
  const smdCode = haystack.match(
    /0201|0402|0603|0805|1206|1210|1812|2010|2512/i,
  )?.[0]
  if (smdCode) return smdCode.toUpperCase()
  return (
    haystack.match(
      /\b(?:SOT|SOIC|SSOP|TSSOP|MSOP|QFN|DFN|LQFP|TQFP|BGA)-?\d+\b/i,
    )?.[0] ?? ""
  ).toUpperCase()
}

export const normalizeProduct = (
  product: MouserPart,
): NormalizedPart | null => {
  const mouserProductNumber = normalizeWhitespace(product.MouserPartNumber)
  const manufacturerPartNumber = normalizeWhitespace(
    product.ManufacturerPartNumber,
  )
  if (!mouserProductNumber || !manufacturerPartNumber) return null

  const parameters = getParameters(product)
  const packageName =
    parameters["Package / Case"] ??
    parameters.Package ??
    parameters["Case Code - in"] ??
    parameters["Supplier Device Package"] ??
    inferPackage(product)
  const category = normalizeWhitespace(
    product.MouserProductCategory ?? product.Category,
  )
  const stock = Math.max(
    parseNumber(product.AvailabilityInStock),
    parseNumber(product.FactoryStock),
    parseNumber(product.Availability),
  )
  const lifecycle = normalizeWhitespace(product.LifecycleStatus)
  const discontinued =
    isTrueLike(product.IsDiscontinued) ||
    /obsolete|discontinued/i.test(lifecycle)

  return {
    mouser_product_number: mouserProductNumber,
    supplier_part_number: mouserProductNumber,
    mfr: manufacturerPartNumber,
    manufacturer: normalizeWhitespace(
      product.ActualMfrName ?? product.Manufacturer,
    ),
    package: normalizeWhitespace(packageName),
    description: normalizeWhitespace(product.Description),
    detailed_description: normalizeWhitespace(product.Description),
    stock,
    price: getUnitPrice(product),
    category,
    subcategory: normalizeWhitespace(product.Category ?? category),
    product_url: absoluteUrl(product.ProductDetailUrl),
    datasheet_url: absoluteUrl(product.DataSheetUrl),
    photo_url: absoluteUrl(product.ImagePath),
    normally_stocking: stock > 0,
    discontinued,
    marketplace: false,
    parameters,
  }
}

export const normalizeKeywordResponse = (
  response: MouserKeywordResponse,
): NormalizedPart[] => {
  const seen = new Set<string>()
  const parts: NormalizedPart[] = []
  for (const product of response.SearchResults?.Parts ?? []) {
    const part = normalizeProduct(product)
    if (!part || seen.has(part.mouser_product_number)) continue
    seen.add(part.mouser_product_number)
    parts.push(part)
  }
  return parts.sort((a, b) => b.stock - a.stock)
}

export const toSearchText = (part: NormalizedPart): string =>
  [
    part.mouser_product_number,
    part.mfr,
    part.manufacturer,
    part.description,
    part.detailed_description,
    part.package,
    part.category,
    ...Object.entries(part.parameters).flat(),
  ]
    .join(" ")
    .toLowerCase()

const hashAttributeName = (value: string): number => {
  let hash = 2_166_136_261
  for (const character of value) {
    hash ^= character.charCodeAt(0)
    hash = Math.imul(hash, 16_777_619)
  }
  return hash >>> 0
}

export const buildMouserFilterOptions = (
  parts: NormalizedPart[],
): MouserFilterOptions => {
  const manufacturerCounts = new Map<string, number>()
  const attributeCounts = new Map<string, Map<string, number>>()

  for (const part of parts) {
    if (part.manufacturer) {
      manufacturerCounts.set(
        part.manufacturer,
        (manufacturerCounts.get(part.manufacturer) ?? 0) + 1,
      )
    }
    for (const [name, value] of Object.entries(part.parameters)) {
      if (!name || !value) continue
      const valueCounts = attributeCounts.get(name) ?? new Map<string, number>()
      valueCounts.set(value, (valueCounts.get(value) ?? 0) + 1)
      attributeCounts.set(name, valueCounts)
    }
  }

  return {
    Manufacturers: [...manufacturerCounts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name, count]) => ({
        Id: name,
        Value: name,
        ProductCount: count,
      })),
    ParametricFilters: [...attributeCounts.entries()]
      .filter(([, values]) => values.size > 1 && values.size <= 100)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([name, values]) => ({
        Category: { Id: "1", Value: "Mouser" },
        ParameterId: hashAttributeName(name),
        ParameterName: name,
        FilterValues: [...values.entries()]
          .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
          .map(([value, count]) => ({
            ValueId: value,
            ValueName: value,
            ProductCount: count,
          })),
      })),
  }
}

const parseEngineeringValue = (raw: string): number | null => {
  const match = raw
    .trim()
    .replaceAll(",", "")
    .match(/^(-?\d+(?:\.\d+)?)\s*([TGMkmunpµμ]?)/)
  if (!match) return null
  const value = Number(match[1])
  if (!Number.isFinite(value)) return null
  const multiplier: Record<string, number> = {
    T: 1e12,
    G: 1e9,
    M: 1e6,
    k: 1e3,
    m: 1e-3,
    u: 1e-6,
    µ: 1e-6,
    μ: 1e-6,
    n: 1e-9,
    p: 1e-12,
  }
  return value * (multiplier[match[2]] ?? 1)
}

const normalizedTokens = (value: string): string[] =>
  value.toLowerCase().match(/[a-z]+|\d+/g) ?? []

const matchesPackage = (part: NormalizedPart, expected: string): boolean => {
  const packageValues = [
    part.parameters["Supplier Device Package"],
    part.parameters["Package / Case"],
    part.package,
  ].filter((value): value is string => Boolean(value))
  const compactExpected = expected.toLowerCase().replace(/[^a-z0-9]/g, "")
  if (/^\d{4}$/.test(compactExpected)) {
    return packageValues.some((value) => {
      const primaryPackage = value.trim().match(/^[a-z0-9-]+/i)?.[0] ?? ""
      return (
        primaryPackage.toLowerCase().replace(/[^a-z0-9]/g, "") ===
        compactExpected
      )
    })
  }
  const expectedTokens = normalizedTokens(expected)
  return packageValues.some((value) => {
    const normalized = value.toLowerCase().replace(/[^a-z0-9]/g, "")
    return expectedTokens.every((token) => normalized.includes(token))
  })
}

const PARAMETER_NAMES: Record<string, string[]> = {
  resistance: ["Resistance"],
  capacitance: ["Capacitance"],
  color: ["Color", "Illumination Color"],
  pitch: ["Pitch"],
  num_pins: ["Number of Positions", "Number of Contacts", "Positions"],
  gender: ["Connector Type", "Gender"],
}

const matchesParameter = (
  part: NormalizedPart,
  filterName: string,
  expected: string,
): boolean => {
  const normalizedNames = (PARAMETER_NAMES[filterName] ?? [filterName]).map(
    (name) => name.toLowerCase().replace(/[^a-z0-9]/g, ""),
  )
  const values = Object.entries(part.parameters)
    .filter(([name]) =>
      normalizedNames.includes(name.toLowerCase().replace(/[^a-z0-9]/g, "")),
    )
    .map(([, value]) => value)
  if (values.length === 0) return true

  const expectedNumber = parseEngineeringValue(expected)
  return values.some((value) => {
    const actualNumber = parseEngineeringValue(value)
    if (expectedNumber !== null && actualNumber !== null) {
      const scale = Math.max(
        Math.abs(expectedNumber),
        Math.abs(actualNumber),
        1,
      )
      return Math.abs(expectedNumber - actualNumber) / scale < 0.001
    }
    return value.toLowerCase().includes(expected.toLowerCase())
  })
}

export const applyPostFilters = (
  parts: NormalizedPart[],
  filters: Record<string, string> | undefined,
): NormalizedPart[] => {
  if (!filters || Object.keys(filters).length === 0) return parts
  if (filters.imaging_category) {
    const matches = filterImagingParts(parts, filters)
    return filters.package
      ? matches.filter((part) => matchesPackage(part, filters.package))
      : matches
  }
  return parts.filter((part) =>
    Object.entries(filters).every(([name, expected]) =>
      name === "package"
        ? matchesPackage(part, expected)
        : matchesParameter(part, name, expected),
    ),
  )
}

export const applyDynamicFilters = (
  parts: NormalizedPart[],
  request: SearchRequest,
  options: MouserFilterOptions,
): NormalizedPart[] => {
  const selectedManufacturers = new Set(
    request.manufacturerNames.map((value) => value.toLowerCase()),
  )
  const parameterNames = new Map(
    (options.ParametricFilters ?? []).map((filter) => [
      filter.ParameterId,
      filter.ParameterName,
    ]),
  )

  return parts.filter((part) => {
    if (
      selectedManufacturers.size > 0 &&
      !selectedManufacturers.has(part.manufacturer.toLowerCase())
    ) {
      return false
    }
    return request.parametricFilters.every((selection) => {
      const name = parameterNames.get(selection.parameterId)
      if (!name) return true
      const actual = part.parameters[name]
      return actual ? selection.valueIds.includes(actual) : false
    })
  })
}
