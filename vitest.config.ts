import {
  defineWorkersConfig,
  readD1Migrations,
} from "@cloudflare/vitest-pool-workers/config"

export default defineWorkersConfig(async () => ({
  test: {
    poolOptions: {
      workers: {
        miniflare: {
          bindings: { TEST_MIGRATIONS: await readD1Migrations("./migrations") },
        },
        wrangler: { configPath: "./wrangler.toml" },
      },
    },
  },
}))
