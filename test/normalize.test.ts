import { describe, expect, it } from "vitest"
import {
  applyDynamicFilters,
  applyPostFilters,
  buildMouserFilterOptions,
  normalizeKeywordResponse,
} from "../src/normalize"
import type { SearchRequest } from "../src/types"

describe("normalizeKeywordResponse", () => {
  it("normalizes Mouser stock, pricing, attributes, and common fields", () => {
    const [part] = normalizeKeywordResponse({
      SearchResults: {
        NumberOfResult: 1,
        Parts: [
          {
            MouserPartNumber: "603-RC0603FR-0710KL",
            ManufacturerPartNumber: "RC0603FR-0710KL",
            Manufacturer: "YAGEO",
            Description: "Thick Film Resistors - SMD 10K ohm 1%",
            AvailabilityInStock: "1,200 In Stock",
            ProductDetailUrl: "https://www.mouser.com/ProductDetail/example",
            DataSheetUrl: "//www.mouser.com/datasheet/example.pdf",
            ImagePath: "//www.mouser.com/images/example.jpg",
            MouserProductCategory: "Thick Film Resistors",
            PriceBreaks: [
              { Quantity: 10, Price: "$0.05", Currency: "USD" },
              { Quantity: 1, Price: "$0.10", Currency: "USD" },
            ],
            ProductAttributes: [
              { AttributeName: "Resistance", AttributeValue: "10 kOhms" },
            ],
          },
        ],
      },
    })

    expect(part).toMatchObject({
      mouser_product_number: "603-RC0603FR-0710KL",
      supplier_part_number: "603-RC0603FR-0710KL",
      mfr: "RC0603FR-0710KL",
      manufacturer: "YAGEO",
      package: "0603",
      stock: 1200,
      price: 0.1,
      marketplace: false,
    })
    expect(part.parameters.Resistance).toBe("10 kOhms")
    expect(part.datasheet_url).toBe(
      "https://www.mouser.com/datasheet/example.pdf",
    )
  })

  it("applies exact package filters without 0603 metric-size collisions", () => {
    const parts = [
      makePart("0603", "A", "0603 (1608 Metric)"),
      makePart("0201", "B", "0201 (0603 Metric)"),
    ]

    expect(applyPostFilters(parts, { package: "0603" })).toHaveLength(1)
    expect(applyPostFilters(parts, { package: "0603" })[0].mfr).toBe("A")
  })

  it("builds and applies manufacturer and attribute facets", () => {
    const parts = [
      makePart("A-1", "A", "0603", "YAGEO", { Tolerance: "1%" }),
      makePart("B-1", "B", "0603", "Vishay", { Tolerance: "5%" }),
    ]
    const options = buildMouserFilterOptions(parts)
    const tolerance = options.ParametricFilters?.find(
      (filter) => filter.ParameterName === "Tolerance",
    )
    const request: SearchRequest = {
      query: "resistor",
      limit: 50,
      offset: 0,
      responseKey: "components",
      sourceKind: "search",
      postFilters: {},
      manufacturerNames: ["YAGEO"],
      parametricFilters: [
        {
          categoryId: "1",
          parameterId: tolerance?.ParameterId ?? 0,
          valueIds: ["1%"],
        },
      ],
    }

    expect(applyDynamicFilters(parts, request, options)).toEqual([parts[0]])
  })
})

function makePart(
  number: string,
  mfr: string,
  packageName: string,
  manufacturer = "Maker",
  parameters: Record<string, string> = {},
) {
  return {
    mouser_product_number: number,
    supplier_part_number: number,
    mfr,
    manufacturer,
    package: packageName,
    description: "resistor",
    detailed_description: "",
    stock: 100,
    price: 0.1,
    category: "Resistors",
    subcategory: "Resistors",
    product_url: "",
    datasheet_url: "",
    photo_url: "",
    normally_stocking: true,
    discontinued: false,
    marketplace: false,
    parameters: {
      "Supplier Device Package": packageName.split(" ")[0],
      ...parameters,
    },
  }
}
