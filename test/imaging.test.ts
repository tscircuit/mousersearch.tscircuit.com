/// <reference types="@cloudflare/vitest-pool-workers" />
import {
  env,
  applyD1Migrations,
  createExecutionContext,
  type D1Migration,
} from "cloudflare:test"
import { beforeEach, afterEach, it, expect, vi } from "vitest"
import worker from "../src/index"
import { MouserClient } from "../src/mouser-client"
import type { Env } from "../src/types"

declare module "cloudflare:test" {
  interface ProvidedEnv extends Env {
    TEST_MIGRATIONS: D1Migration[]
  }
}

const product = (
  mfr: string,
  category: string,
  description: string,
  values: Record<string, string> = {},
  stock = 10,
) => ({
  ManufacturerPartNumber: mfr,
  Manufacturer: "Example",
  Category: category,
  Description: description,
  ProductAttributes: Object.entries(values).map(
    ([AttributeName, AttributeValue]) => ({ AttributeName, AttributeValue }),
  ),
  MouserPartNumber: "1-" + mfr,
  AvailabilityInStock: String(stock),
})
const products = [
  product(
    "CAM1",
    "Cameras & Camera Modules",
    "Thermal image sensor 160Hx120V",
    { "Lens Mount": "-", Resolution: "160 x 120", Shutter: "Rolling" },
  ),
  product("CAM2", "Cameras & Camera Modules", "5 MP camera module", {
    Function: "Camera",
  }),
  product(
    "AR0144",
    "Image Sensors",
    "CMOS Image Sensor, global shutter",
    { "Active Pixel Array": "1280H x 800V", "Package / Case": "63-LBGA" },
    12,
  ),
  product("TCD", "Image Sensors", "CCD Linear image sensor 7450x3"),
  product("DIE", "Image Sensors", "Image Sensor 2um x 3um QFN 8x8mm"),
  product("POWER", "Image Sensors", "Image Sensors 1 MP CO-PROCESSOR"),
  product("PLUG", "Camera Connectors", "Camera connector for camera module"),
  product(
    "ADAPT",
    "Camera Development Tools",
    "Adapter board for camera module",
  ),
  product("DRIVER", "Camera ICs", "PMIC for camera module"),
  product("CABLE", "Cables", "Camera module cable"),
  product("ZERO", "Image Sensors", "CMOS image sensor", {}, 0),
]

const request = (path: string) =>
  worker.fetch(
    new Request("https://example.test" + path),
    env,
    createExecutionContext(),
  )
const mockSupplier = () =>
  vi.spyOn(MouserClient.prototype, "keywordSearch").mockResolvedValue({
    response: { SearchResults: { Parts: products, NumberOfResult: 800 } },
    rateLimitRemaining: 100,
  })
beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS)
})
afterEach(() => vi.restoreAllMocks())

it("lists Cameras and Image Sensors on the home page and in the category index", async () => {
  const html = await (await request("/")).text()
  expect(html).toContain('href="/cameras/list">Cameras</a>')
  expect(html).toContain('href="/image_sensors/list">Image Sensors</a>')
  expect(html).toContain("CMOS Sensors")
  expect(await (await request("/categories/list.json")).json()).toMatchObject({
    categories: expect.arrayContaining([
      {
        path: "/cameras/list",
        category: "Cameras",
        subcategory: "camera module",
      },
      {
        path: "/image_sensors/list",
        category: "Image Sensors",
        subcategory: "image sensor",
      },
    ]),
  })
})

it("classifies mixed supplier results, counts only matching parts and reuses D1 for HTML and JSON", async () => {
  const supplier = mockSupplier()
  const response = await request("/cameras/list")
  expect(response.status).toBe(200)
  const page = await response.text()
  expect(page).toContain("<h2>Cameras</h2>")
  expect(page).toContain(">CAM1</td>")
  expect(page).toContain(">160x120</td>")
  expect(page).toContain('href="/image_sensors/list"')
  expect(page).not.toContain("AR0144")
  const json = await request("/cameras/list.json")
  expect(json.headers.get("x-cache")).toBe("HIT")
  expect(await json.json()).toMatchObject({
    cameras: [
      {
        mfr: "CAM1",
        sensor_type: "Thermal",
        array_type: "Area",
        resolution: "160x120",
        shutter: "Rolling",
      },
      { mfr: "CAM2" },
    ],
    meta: { query: "camera module", total: 2, cached: true },
  })
  const sensors = await request("/image_sensors/list?json=true")
  expect(await sensors.json()).toMatchObject({
    image_sensors: [
      {
        mfr: "AR0144",
        sensor_type: "CMOS",
        array_type: "Area",
        resolution: "1280x800",
        shutter: "Global",
      },
      {
        mfr: "TCD",
        sensor_type: "CCD",
        array_type: "Linear",
        resolution: "7450x3",
      },
      {
        mfr: "DIE",
        sensor_type: null,
        resolution: null,
        array_type: null,
        shutter: null,
      },
    ],
    meta: { query: "image sensor", total: 3 },
  })
  const html = await (await request("/image_sensors/list")).text()
  expect(html).toContain("<h2>Image Sensors</h2>")
  expect(html).toContain('href="/cameras/list"')
  expect(html).not.toContain(">CAM1</td>")
  expect(supplier).toHaveBeenCalledTimes(2)
})

it("keeps imaging filters out of supplier keywords and preserves category boundaries", async () => {
  const supplier = mockSupplier()
  const qs =
    "sensor_type=cmos&array_type=Area&resolution=1280×800&shutter=Global&package=LBGA&stock_min=12&imaging_category=camera"
  const res = await request("/image_sensors/list.json?" + qs)
  expect(await res.json()).toMatchObject({
    image_sensors: [{ mfr: "AR0144" }],
    meta: { total: 1 },
  })
  expect(supplier).toHaveBeenCalledWith(
    expect.objectContaining({
      query: "image sensor",
      responseKey: "image_sensors",
      postFilters: expect.objectContaining({
        imaging_category: "image_sensor",
        stock_min: "12",
      }),
    }),
  )
  for (const query of [
    "stock_min=13",
    "resolution=1280x720",
    "array_type=Area&sensor_type=CCD",
    "shutter=Rolling",
  ]) {
    expect(
      await (await request("/image_sensors/list.json?" + query)).json(),
    ).toMatchObject({ image_sensors: [], meta: { total: 0 } })
  }
})

it("keeps imaging columns off generic results and offers a way out of empty filters", async () => {
  const supplier = mockSupplier()
  const html = await (
    await request("/image_sensors/list?resolution=1x1")
  ).text()
  expect(html).toContain('href="/image_sensors/list">Clear filters')
  const generic = await (
    await request("/components/list?search=image%20sensor")
  ).text()
  expect(generic).not.toContain(">Array Type</th>")
  expect(generic).not.toContain(">Shutter</th>")
  expect(supplier).toHaveBeenCalledTimes(2)
})
