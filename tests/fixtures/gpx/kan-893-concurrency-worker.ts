import { acceptRealizedGpx } from '@/lib/realized-training/gpx-acceptance-repository'
import { sqliteConnection } from '@/db'

if (process.env.SQLITE_SCENARIO_MODE !== '1' || !process.env.SQLITE_DATABASE_PATH || !process.env.KAN893_TEST_REQUEST) {
  throw new Error('KAN-893 worker requires an isolated test database and request')
}
const request = JSON.parse(process.env.KAN893_TEST_REQUEST) as Parameters<typeof acceptRealizedGpx>[0]
process.stdout.write('ready\n')
process.stdin.once('data', () => {
  process.stdout.write('attempt\n')
  try {
    const result = acceptRealizedGpx(request)
    process.stdout.write(JSON.stringify(result) + '\n')
  } finally {
    sqliteConnection.close()
    process.stdin.pause()
  }
})
