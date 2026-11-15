// Why a git command of the app's own failed, from what git printed: for the game's repositories
// (lib/game-repos.ts) and for the memory repository (lib/memory.ts). Pure, so that every text git is known to
// print for a cause is held by a test.
//
// The whole text is sorted, and only then cut for showing. The first version cut to 240 characters first:
// git's own lines before the cause ("Cloning into ...", the remote's notices) could push the cause past the
// cut, and the instruction for a refused token then never appeared (the use audit of 2026-11-14, finding 14).
//
// These texts are git's and GitHub's as they were read when this was written. They prove the code against
// those words, not against what GitHub sends next year: a text that fits none is shown as it is ('other').

// What the app's git printed, with nothing that could be a credential left in it.
export const scrub = (r: { err: string; out: string }): string => (r.err || r.out).replace(/https:\/\/[^@\s/]+@/g, 'https://').replace(/github_pat_\w+/g, '***')
export const short = (text: string, max = 240): string => text.replace(/\s+/g, ' ').trim().slice(0, max)
// Where git starts to say why: its first line that opens with "fatal:" or "error:". What it prints before
// (the folder it clones into, the remote's counts) says nothing of the cause, and with a long path it used up
// everything that is shown.
export const point = (text: string): string => { const at = text.search(/^(fatal|error): /m); return at > 0 ? text.slice(at) : text }

//   auth      GitHub would not let this token in, or there is none: no token, a wrong or expired one, one with
//             no access to this repository. GitHub answers "Repository not found" for a private repository the
//             token may not read, so a repository that is gone or renamed lands here too.
//   history   the remote's history no longer continues the clone's (rewritten upstream), or the clone holds
//             something that did not come from the remote
//   empty     the remote is there and has no commit yet
//   locked    a git that was ended left its lock file in the clone
//   network   GitHub could not be reached at all
//   gone      a path that is no repository (the remote of a test, or a folder moved away)
export type GitCause = 'auth' | 'history' | 'empty' | 'locked' | 'network' | 'gone' | 'other'
const CAUSES: [GitCause, RegExp][] = [
  ['auth', /could not read Username|could not read Password|Authentication failed|terminal prompts disabled|Invalid username or (password|token)|Repository not found|Permission to \S+ denied|Write access to repository not granted|returned error: 40[134]|HTTP 40[134]|\b403\b/i],
  ['history', /Not possible to fast-forward|diverg|can't be fast-forwarded|non-fast-forward|would be overwritten|unrelated histories|forced update/i],
  ['empty', /remote repository is empty|You appear to have cloned an empty repository|no such ref was fetched|Couldn't find remote ref/i],
  ['locked', /Unable to create '[^']*\.lock'|Another git process seems to be running/i],
  ['network', /Could not resolve host|Failed to connect|Connection (timed out|refused|reset|was reset)|Operation timed out|unable to access '[^']*': (?!The requested URL returned error)/i],
  ['gone', /does not appear to be a git repository|No such file or directory|not a git repository/i],
]
export function gitCause(text: string): GitCause {
  for (const [cause, pattern] of CAUSES) if (pattern.test(text)) return cause
  return 'other'
}
