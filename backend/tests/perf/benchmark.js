/**
 * Performance benchmark for SC-003 and SC-004.
 * Run after seeding 50+ direct reports:  node tests/perf/benchmark.js
 *
 * Asserts p95 latency < 3000 ms for:
 *  - GET /v1/leave-balances
 *  - GET /v1/managers/me/team-calendar?year=2026&month=6
 */
import autocannon from 'autocannon';

const BASE = process.env.APP_BASE_URL ?? 'http://localhost:3001';
const SESSION_COOKIE = process.env.TEST_SESSION_COOKIE ?? '';

async function bench(title, url) {
  console.log(`\n▶ ${title}`);
  const result = await autocannon({
    url: `${BASE}${url}`,
    connections: 10,
    duration: 10,
    headers: { cookie: SESSION_COOKIE },
  });

  const p95 = result.latency.p97_5;
  const pass = p95 < 3000;
  console.log(`  p95 latency: ${p95}ms — ${pass ? '✅ PASS' : '❌ FAIL (> 3000ms)'}`);
  if (!pass) process.exitCode = 1;
}

await bench('GET /v1/leave-balances', '/v1/leave-balances');
await bench('GET /v1/managers/me/team-calendar', '/v1/managers/me/team-calendar?year=2026&month=6');
