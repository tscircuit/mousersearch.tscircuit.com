import type { NormalizedPart } from "./types"

// Mouser's keyword results mix parts, development tools and accessories.
// Prefer the product category over the more general keyword match.
function imagingCategory(part: NormalizedPart) {
  const categories = [part.category, part.subcategory]
  const description = part.description
  if (
    categories.some((category) =>
      /tools|accessories|connectors|cables|lenses/i.test(category),
    ) ||
    /\b(?:co-?processor|image signal processor|pmic|adapter board|interface board|lens for|camera (?:module )?(?:cable|connector|adapter|controller|lens))\b/i.test(
      description,
    )
  )
    return null

  if (
    categories.some((category) =>
      /^(?:cameras?(?: & camera modules?)?|camera modules?)$/i.test(category),
    ) ||
    (/^Vision Sensors?$/i.test(part.category) &&
      /\bcamera\b/i.test(description)) ||
    /\bcamera (?:module|board)s?\b/i.test(description) ||
    // Mouser files these assembled cameras under Image Sensors.
    /^(?:NE2D_(?:RGB|BW)_|SEN0677$)/i.test(part.mfr)
  )
    return "camera"

  if (
    categories.some((category) => /^Image Sensors?$/i.test(category)) ||
    /^image sensors?\b/i.test(description) ||
    /\b(?:CMOS|CCD) image sensor\b/i.test(description)
  )
    return "image_sensor"
  return null
}

const dimensions = (value: string) =>
  value.match(/\b(\d+)\s*H?\s*[x×]\s*(\d+)\s*V?\b/i)

function imagingSpecs(part: NormalizedPart) {
  const p = part.parameters
  const text = [
    p["Sensor Type"],
    p["Array Type"],
    p.Type,
    part.description,
    part.detailed_description,
  ].join(" ")
  const technology = text.match(
    /\b(CMOS|CCD|thermal|time[- ]of[- ]flight)\b/i,
  )?.[1]
  const sensor_type = technology
    ? /^thermal/i.test(technology)
      ? "Thermal"
      : /^time/i.test(technology)
        ? "Time of Flight"
        : technology.toUpperCase()
    : null
  // Avoid treating package or pixel sizes in the description as resolution.
  const linear = /\b(?:linear|line[- ]scan)\b/i.test(text)
  const pixels =
    dimensions(p["Active Pixel Array"] ?? "") ??
    dimensions(p.Resolution ?? "") ??
    dimensions(p["Pixel Array"] ?? "") ??
    text.match(/\b(\d+)H\s*[x×]\s*(\d+)V\b/i) ??
    text.match(/\b(\d+)\s*[x×]\s*(\d+)\s*(?:pixels|px)\b/i) ??
    (linear ? dimensions(part.description) : null)
  const resolution = pixels ? `${pixels[1]}x${pixels[2]}` : null
  const array_type =
    linear || pixels?.[1] === "1" || pixels?.[2] === "1"
      ? "Linear"
      : pixels && Number(pixels[1]) > 3 && Number(pixels[2]) > 3
        ? "Area"
        : null
  const shutterValue = p.Shutter ?? p["Shutter Type"] ?? ""
  const mode =
    shutterValue.match(/\b(global|rolling)\b/i)?.[1] ??
    text.match(/\b(global|rolling)[- ]shutter\b/i)?.[1]
  const shutter = mode ? (/global/i.test(mode) ? "Global" : "Rolling") : null
  return { sensor_type, array_type, resolution, shutter }
}

export function filterImagingParts(
  parts: NormalizedPart[],
  filters: Record<string, string>,
) {
  const minimum = Number(filters.stock_min ?? 0)
  if (!Number.isFinite(minimum) || minimum < 0) return []
  return parts.flatMap((part) => {
    if (
      part.stock <= 0 ||
      part.marketplace ||
      part.stock < minimum ||
      imagingCategory(part) !== filters.imaging_category
    )
      return []
    const specs = imagingSpecs(part)
    for (const [key, value] of Object.entries(specs)) {
      const expected =
        key === "resolution"
          ? filters[key]?.toLowerCase().replace("×", "x").replace(/\s/g, "")
          : filters[key]?.toLowerCase()
      if (expected && value?.toLowerCase() !== expected) return []
    }
    return [{ ...part, ...specs }]
  })
}
