import { expect, it } from "vitest"
import { applyPostFilters, normalizeKeywordResponse } from "../src/normalize"

it("distinguishes sub-unit capacitance and pitch values and parses uppercase K", () => {
  const parts = normalizeKeywordResponse({
    SearchResults: {
      NumberOfResult: 7,
      Parts: [
        {
          MouserPartNumber: "M-C100N",
          ManufacturerPartNumber: "C100N",
          Manufacturer: "Test",
          Description: "0.1 uF MLCC",
          AvailabilityInStock: "100 In Stock",
          ProductAttributes: [
            { AttributeName: "Capacitance", AttributeValue: "0.1 uF" },
          ],
        },
        {
          MouserPartNumber: "M-C1P",
          ManufacturerPartNumber: "C1P",
          Manufacturer: "Test",
          Description: "1 pF MLCC",
          AvailabilityInStock: "100 In Stock",
          ProductAttributes: [
            { AttributeName: "Capacitance", AttributeValue: "1 pF" },
          ],
        },
        {
          MouserPartNumber: "M-C470U",
          ManufacturerPartNumber: "C470U",
          Manufacturer: "Test",
          Description: "470 uF Cap",
          AvailabilityInStock: "100 In Stock",
          ProductAttributes: [
            { AttributeName: "Capacitance", AttributeValue: "470 uF" },
          ],
        },
        {
          MouserPartNumber: "M-H254",
          ManufacturerPartNumber: "H254",
          Manufacturer: "Test",
          Description: "Header 2.54 mm",
          AvailabilityInStock: "100 In Stock",
          ProductAttributes: [
            { AttributeName: "Pitch", AttributeValue: "2.54 mm" },
          ],
        },
        {
          MouserPartNumber: "M-H127",
          ManufacturerPartNumber: "H127",
          Manufacturer: "Test",
          Description: "Header 1.27 mm",
          AvailabilityInStock: "100 In Stock",
          ProductAttributes: [
            { AttributeName: "Pitch", AttributeValue: "1.27 mm" },
          ],
        },
        {
          MouserPartNumber: "M-R10K",
          ManufacturerPartNumber: "R10K",
          Manufacturer: "Test",
          Description: "Resistor 10 kOhms",
          AvailabilityInStock: "100 In Stock",
          ProductAttributes: [
            { AttributeName: "Resistance", AttributeValue: "10 kOhms" },
          ],
        },
        {
          MouserPartNumber: "M-R10R",
          ManufacturerPartNumber: "R10R",
          Manufacturer: "Test",
          Description: "Resistor 10 Ohms",
          AvailabilityInStock: "100 In Stock",
          ProductAttributes: [
            { AttributeName: "Resistance", AttributeValue: "10 Ohms" },
          ],
        },
      ],
    },
  })

  expect(
    applyPostFilters(parts.slice(0, 3), { capacitance: "100nF" }).map(
      (p) => p.mfr,
    ),
  ).toEqual(["C100N"])

  expect(
    applyPostFilters(parts.slice(3, 5), { pitch: "2.54mm" }).map((p) => p.mfr),
  ).toEqual(["H254"])

  expect(
    applyPostFilters(parts.slice(5, 7), { resistance: "10K" }).map(
      (p) => p.mfr,
    ),
  ).toEqual(["R10K"])
})
