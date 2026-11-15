// The port a test file starts the real app on. The app takes the port it is given and the next one (its
// second listener), and its fixture writes the port into the settings before the app starts, so the app cannot
// simply be given port 0 and asked which one it got. The three files that start the app used to take a port
// from the process id (7000 + pid % 900 and two more like it): two processes can land on the same one, and one
// of the ranges held 7878, the port of the owner's real app.
//
// Here each file has a lane, and each runner a block of ports of its own:
//   - BUN_TEST_WORKER_ID: the worker's number under `bun test --parallel` (1, 2, ...; unset in a plain run);
//   - MUTATE_WORKER: the worker's number of the mutation tool (0, 1, ...), which runs the same files side by side.
// So no two workers of either kind, and no two files of one worker, share a port. The port is then tried: if
// another program has it (or its neighbour), the system is asked for a free pair instead.
const FIRST = 20000 // 20000-28191: clear of 7878, 7979/7980, 7985 to 7990 and of the system's own range (49152+)

function free(port: number): number | null {
  try {
    const s = Bun.listen({ hostname: '127.0.0.1', port, socket: { data() {} } })
    const got = s.port
    s.stop(true)
    return got
  } catch {
    return null
  }
}

// lane: 0 server-routes.test.ts, 1 slow-script.test.ts, 2 web-contract.test.ts, 3 access-account-routes.test.ts.
// A fifth file would need a wider block per worker (8 ports now, lane * 2).
export function testPort(lane: 0 | 1 | 2 | 3): number {
  const worker = (Number(process.env.BUN_TEST_WORKER_ID) || 0) % 32
  const mutate = process.env.MUTATE_WORKER === undefined || process.env.MUTATE_WORKER === '' ? 0 : ((Number(process.env.MUTATE_WORKER) || 0) + 1) % 32
  const own = FIRST + (mutate * 32 + worker) * 8 + lane * 2
  if (free(own) !== null && free(own + 1) !== null) return own
  for (let i = 0; i < 50; i++) {
    const any = free(0)
    if (any !== null && free(any + 1) !== null) return any
  }
  throw new Error(`no free port for a test app: ${own} is taken and the system offered none with a free neighbour`)
}
