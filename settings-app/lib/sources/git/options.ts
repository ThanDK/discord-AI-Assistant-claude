// The options the app puts on the command line of its own git runs as -c, which git does not store: the
// credential helper that answers github.com only, from GH_TOKEN; the empty hooks folder; and quiet(), the whole
// set that lib/game-repos.ts and lib/memory-git.ts put on every git they run. lib/memory.ts uses the helper for
// the memory clone, and also writes it into that clone's own config. They sat in lib/memory.ts and
// lib/game-repos.ts, which made those two and lib/memory-git.ts import one another in a ring
// (docs/ADR-022-root-cause-restructure.md, stage S1).
import { join } from 'node:path'
import { LOCAL_DIR } from '../../infra/paths'

// git asks this helper for the password of the https remote, and it answers from GH_TOKEN, for
// https://github.com only: a URL the bot can steer (an .lfsconfig it writes) gets nothing (2.2
// security verifier, MEDIUM-2/3). The empty helper set before it drops every helper configured
// elsewhere (Git Credential Manager, gh's github.com helper), so no other GitHub login is used.
export const CREDENTIAL_HELPER = '!f() { test "$1" = get || return 0; p=; h=; while read -r l; do case "$l" in protocol=https) p=1;; host=github.com) h=1;; esac; done; test -n "$p" && test -n "$h" && echo username=x-access-token && echo "password=$GH_TOKEN"; }; f'

// An empty folder outside every clone, as the hooks path of the app's own git runs: a hook the
// repository carries is never run by the app.
export const NO_HOOKS = join(LOCAL_DIR, 'no-hooks')
// The options of every git run of lib/game-repos.ts and of the app's read-only look at the memory clone
// (lib/memory-git.ts).
export const quiet = () => [
  '-c', 'credential.helper=', '-c', `credential.helper=${CREDENTIAL_HELPER}`,
  '-c', `core.hooksPath=${NO_HOOKS.replace(/\\/g, '/')}`, '-c', 'core.fsmonitor=false',
  '-c', 'filter.lfs.process=', '-c', 'filter.lfs.clean=', '-c', 'filter.lfs.smudge=', '-c', 'filter.lfs.required=false',
  '-c', 'core.quotePath=false', '-c', 'diff.external=', '-c', 'log.showSignature=false',
  // The work tree holds the commit's own bytes: a Windows git set to turn line ends into CRLF would make
  // every text file differ from the commit the ledger and the summary name.
  '-c', 'core.autocrlf=false',
  // A transfer that has stopped moving ends by itself, long before the limit of a clone or a pull: under
  // 1,000 bytes a second for two minutes (git's own http.lowSpeedLimit and http.lowSpeedTime).
  '-c', 'http.lowSpeedLimit=1000', '-c', 'http.lowSpeedTime=120',
]
