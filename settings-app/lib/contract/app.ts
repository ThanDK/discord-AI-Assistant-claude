// Every path the pages call and the shape of what comes back, apart from the role service's
// (contract/roles.ts). Shapes list what the pages read and let the rest through, so the server can add a
// field without breaking an open page, and a field that goes missing is caught when the answer arrives.
import * as z from 'zod'

export const API_PREFIX = '/api/'
const id = encodeURIComponent

export const AUTH = {
  methods: '/auth/methods', discordStart: '/auth/discord/start', dm: '/auth/dm', link: '/auth/link', key: '/auth/key', logout: '/auth/logout',
} as const

export const API = {
  me: '/api/me', state: '/api/state', status: '/api/status', schema: '/api/schema', settings: '/api/settings',
  logs: (kind: 'admin' | 'audit', limit: number, tool = '') => `/api/logs?kind=${kind}&limit=${limit}${tool ? `&tool=${id(tool)}` : ''}`,
  devlog: (limit: number, level: string, q = '') => `/api/devlog?limit=${limit}&level=${id(level)}${q ? `&q=${id(q)}` : ''}`,
  usage: (days: number) => `/api/usage?days=${days}`,
  claudeAccount: '/api/claude-account',
  // ADR-019 A2: asked afresh (the card's "check again"), and the window that switches the account on this PC.
  claudeAccountFresh: '/api/claude-account?fresh=1', claudeAccountSwitch: '/api/claude-account/switch',
  // ADR-021: the plan and Claude Code's version, as Claude Code itself says them; ?fresh=1 is "check again".
  claudeInfo: '/api/claude-info', claudeInfoFresh: '/api/claude-info?fresh=1',
  bot: (cmd: 'start' | 'stop' | 'restart') => `/api/bot/${cmd}`,
  user: (u: string) => `/api/users/${id(u)}`,
  notifyFor: (u: string) => `/api/notify/${id(u)}`,
  lookup: (u: string) => `/api/lookup/${id(u)}`,
  approve: (code: string) => `/api/pairing/${id(code)}/approve`,
  deny: (code: string) => `/api/pairing/${id(code)}/deny`,
  channel: (c: string) => `/api/channels/${id(c)}`,
  channelOpen: (c: string) => `/api/channels/${id(c)}/open`,
  servers: '/api/servers',
  permissions: '/api/permissions', funnel: '/api/funnel', remoteRotate: '/api/remote/rotate', autostart: '/api/autostart',
  session: (s: string) => `/api/sessions/${id(s)}`, sessions: '/api/sessions', keyRotate: '/api/key/rotate',
  workspaces: '/api/workspaces',
  workspace: (w: string) => `/api/workspaces/${id(w)}`,
  claudeMd: (w: string) => `/api/workspaces/${id(w)}/claude-md`,
  preflight: (w: string) => `/api/workspaces/${id(w)}/preflight`,
  activate: (w: string) => `/api/workspaces/${id(w)}/activate`,
  move: (w: string) => `/api/workspaces/${id(w)}/move`,
  botctl: '/api/botctl', botctlResolve: '/api/botctl/resolve', memory: '/api/memory', memorySetup: '/api/memory/setup',
  gameRepos: '/api/game-repos', gameReposSetup: '/api/game-repos/setup', progressRooms: '/api/progress/rooms', progressRules: '/api/progress/rules', progressForum: (id: string) => `/api/progress/forum/${encodeURIComponent(id)}`, progressState: '/api/progress',
} as const

const text = z.string().nullable().optional()
const time = z.union([z.number(), z.string()]).nullable().optional()

export const Ok = z.looseObject({})
// What each owner switched off for themself: owner id -> kind -> false (lib/notices.ts noticeRecipients).
export const NotifyForAnswer = z.looseObject({ notifyFor: z.record(z.string(), z.record(z.string(), z.boolean())) })

// The bot's status as discord-bot.ps1 state last answered it. checking: the app has not had a single answer
// since it started, the first one is on its way, and running is absent: a page then says it is checking, never
// that the bot is off (server.ts botStateNow; the page waits for no script, docs/ADR-006).
const BotRun = z.looseObject({ running: z.boolean().optional(), serverUp: z.boolean().optional(), since: time, checking: z.boolean().optional() })
const Slash = z.looseObject({
  gateway: z.looseObject({ state: z.string().optional(), reason: text, since: z.number().optional() }).nullable().optional(),
  commands: z.looseObject({ registered: z.boolean().nullable().optional(), error: text }).nullable().optional(),
}).nullable().optional()
const Remote = z.looseObject({ enabled: z.boolean(), status: z.string().optional(), url: text, error: text, installed: z.boolean().optional() })

// ADR-019: the Discord servers the bot is in, which of them an owner chose, and the rooms of the chosen ones.
// present: Discord says the bot is in the server now (null: Discord could not be asked). error: its rooms could
// not be read just now.
export const RoomKind = z.enum(['text', 'forum', 'voice'])
export type RoomKind = z.output<typeof RoomKind>
export const RoomState = z.enum(['ok', 'gone', 'unknown', 'unselected', 'left'])
export type RoomState = z.output<typeof RoomState>
export const ServerRow = z.looseObject({ id: z.string(), name: z.string(), icon: text, selected: z.boolean(), present: z.boolean().nullable().optional(), error: text })
export type ServerRow = z.output<typeof ServerRow>
// GET and PUT /api/servers. invite: the link that adds the bot to a server, Discord's own picker.
export const Servers = z.looseObject({ servers: z.array(ServerRow), error: text, invite: text })
export type Servers = z.output<typeof Servers>

export const Me = z.looseObject({ id: z.string(), name: z.string(), avatar: text, local: z.boolean(), door: z.string().optional() })
export const AppState = z.looseObject({
  me: Me,
  bot: z.looseObject({ name: text, avatar: text }).nullable().optional(),
  status: BotRun,
  needsRestart: z.boolean().optional(),
  config: z.looseObject({ model: z.string(), effort: z.string(), permissionMode: z.string() }),
  owners: z.array(z.string()),
  notifyFor: z.record(z.string(), z.record(z.string(), z.boolean())).optional(),
  dmPolicy: z.string(),
  users: z.array(z.looseObject({
    id: z.string(), name: text, username: text, avatar: text, owner: z.boolean(), dm: z.boolean(), role: z.string(), unset: z.boolean().optional(),
    commands: z.array(z.string()).nullable().optional(), topics: z.array(z.string()), channels: z.array(z.string()),
  })),
  pending: z.array(z.looseObject({
    code: z.string(), senderId: z.string(), name: text, avatar: text, ageMin: z.number(),
    confirm: z.looseObject({ title: z.string(), text: z.string(), danger: z.boolean().optional() }).optional(),
  })),
  channels: z.array(z.looseObject({
    id: z.string(), name: z.string(), category: text, missing: z.boolean().optional(), enabled: z.boolean(), allowFrom: z.array(z.string()),
    openUntil: z.number().nullable().optional(), openBy: text, draining: z.boolean().optional(),
    // ADR-019: the room's server and kind, whether the bot may read it, and what is known of a listed room that
    // Discord's lists do not show (lib/servers.ts roomState).
    guild: z.string().optional(), kind: RoomKind.optional(), readable: z.boolean().nullable().optional(), state: RoomState.optional(),
  })),
  channelError: text,
  servers: z.array(ServerRow).optional(),
  slash: Slash,
  permissions: z.looseObject({
    presets: z.record(z.string(), z.looseObject({ label: z.string(), rules: z.array(z.string()), mode: z.string() })),
    custom: z.looseObject({ allow: z.array(z.string()), ask: z.array(z.string()), deny: z.array(z.string()) }),
    broad: z.array(z.looseObject({ list: z.string(), rule: z.string() })).optional(),
  }),
  lockdown: z.record(z.string(), z.boolean()),
  remote: Remote,
  oauth: z.looseObject({ clientId: z.unknown().optional(), secretSet: z.boolean().optional(), baseUrl: text, redirectUris: z.array(z.string()), publicError: text }),
  notify: z.looseObject({ url: z.boolean().optional() }),
  workspaces: z.looseObject({ active: z.string(), profiles: z.record(z.string(), z.looseObject({ valid: z.boolean().optional() })) }),
  safe: z.boolean().optional(),
  autostart: z.boolean().optional(),
  sessions: z.array(z.looseObject({ id: z.string(), userId: z.string().optional(), name: z.string(), via: text, ip: text, ua: text, lastSeen: time, current: z.boolean().optional() })),
})
export type AppState = z.output<typeof AppState>
export type AppUser = AppState['users'][number]
export type AppChannel = AppState['channels'][number]

// needsRestart: as in AppState, worked out from this same answer, so a page that opened while the app was still
// checking learns it with the status and not only at its next full reload.
export const StatusAnswer = z.looseObject({ bot: BotRun, needsRestart: z.boolean().optional(), remote: Remote, slash: Slash, stateVersion: z.string().optional() })

export const SchemaInfo = z.looseObject({
  jsonSchema: z.unknown(), defaults: z.unknown(), hash: z.string().optional(),
  groups: z.array(z.looseObject({ id: z.string(), title: z.string(), description: z.string().optional() })),
})
export type SchemaInfo = z.output<typeof SchemaInfo>
const Invalid = z.looseObject({ path: z.string().optional(), message: z.string() })
export const SettingsValues = z.looseObject({
  values: z.unknown(), explicit: z.array(z.string()).optional(), invalid: z.array(Invalid).optional(), readOnly: z.boolean().optional(), degraded: z.boolean().optional(), version: z.string().nullable().optional(),
  applied: z.array(z.looseObject({ path: z.string() })).optional(), restart: z.array(z.string()).optional(),
  effects: z.looseObject({ tunnel: z.string().nullable().optional(), willNotify: z.boolean().optional() }).optional(),
})
export type SettingsValues = z.output<typeof SettingsValues>
export const Conflicts = z.looseObject({ conflicts: z.array(z.looseObject({ path: z.string(), current: z.unknown() })) })
export const Issues = z.looseObject({ issues: z.array(z.looseObject({ path: z.string(), message: z.string() })) })

export const AuthMethods = z.looseObject({ discord: z.boolean().optional(), dm: z.boolean().optional() })
export const ClaudeAccount = z.looseObject({ installed: z.boolean().optional(), readable: z.boolean().optional(), loggedIn: z.boolean().optional(), subscription: z.boolean().optional(), authMethod: text,
  // Whether the bot has a Claude Code folder of its own (ADR-018 case 1). No plan: that is ClaudeInfo's (ADR-021).
  folder: z.enum(['own', 'shared']).optional(),
  // ADR-019 A1: the e-mail as discord-bot.ps1 masked it, the organization with any address in it masked, and when it was asked.
  account: z.string().optional(), org: z.string().optional(), checkedAt: z.number().optional() })
export type ClaudeAccount = z.output<typeof ClaudeAccount>
// ADR-021: what Claude Code itself says at the start of a session (lib/account.ts claudeInfo). `problem` says why
// there is no answer: 'timeout', 'no answer', 'refused' or 'failed'. `models`: the list `/model` shows, each as
// lib/sources/claude-code/models.ts keeps it. `advisors` (ADR-022 S3): what Claude Code's /advisor takes; `state`
// is 'known' (names: the models it takes, never 'off'), 'absent' (no /advisor in its commands) or 'unknown'.
const ClaudeModelInfo = z.looseObject({ value: z.string(), resolved: z.string(), name: z.string(), about: z.string(), effort: z.boolean(), levels: z.array(z.string()) })
export const ClaudeInfo = z.looseObject({ installed: z.boolean(), answered: z.boolean(), plan: z.string(), version: z.string(), problem: z.string(), checkedAt: z.number(),
  models: z.array(ClaudeModelInfo), advisors: z.looseObject({ state: z.enum(['known', 'absent', 'unknown']), names: z.array(z.string()) }) })
export type ClaudeInfo = z.output<typeof ClaudeInfo>
// The file beside discord-bot.ps1 that signs the bot's Claude Code out and in again: the app opens it, the pages name it.
export const LOGIN_CMD = 'setup-claude-login.cmd'
// POST claude-account/switch: opened is false in a test instance (safe mode), which starts nothing.
export const AccountSwitch = z.looseObject({ ok: z.boolean(), opened: z.boolean() })

export const AdminRows = z.array(z.looseObject({ ts: z.union([z.number(), z.string()]), actorName: text, action: z.string(), detail: text }))
export const AuditRows = z.array(z.looseObject({ ts: z.union([z.number(), z.string()]), tool: z.unknown(), input: z.unknown().optional(), resultChars: z.number().nullable().optional() }))
export type AdminRows = z.output<typeof AdminRows>
export type AuditRows = z.output<typeof AuditRows>
export const Devlog = z.looseObject({
  debug: z.looseObject({ on: z.boolean().optional(), until: time, hours: z.number().optional() }).optional(),
  file: z.looseObject({ file: text, bytes: z.number().optional(), maxBytes: z.number().optional(), capped: z.boolean().optional(), dropped: z.number().optional(), writeErrors: z.number().optional(), retentionDays: z.number().optional() }).optional(),
  rows: z.array(z.record(z.string(), z.unknown())).optional(),
})
export type Devlog = z.output<typeof Devlog>

const Counts = z.looseObject({ input: z.number(), output: z.number(), cacheRead: z.number(), cacheWrite: z.number(), usd: z.number(), turns: z.number(), subagentTurns: z.number() })
export const Usage = z.looseObject({
  days: z.number(), from: z.string(), to: z.string(), priceSource: text,
  parser: z.looseObject({ ok: z.boolean(), unreadable: z.number().optional() }),
  totals: z.looseObject({ ...Counts.shape, sessions: z.number(), unpriced: z.number().optional(), estimated: z.number().optional() }),
  perDay: z.array(z.looseObject({ ...Counts.shape, day: z.string(), tools: z.number(), blocked: z.number() })),
  byWorkspace: z.array(z.looseObject({ ...Counts.shape, label: z.string() })),
  // model: the id as the session files name it; name: Claude Code's own name for it, or the id when its list lacks it.
  byModel: z.array(z.looseObject({ ...Counts.shape, model: z.string(), name: z.string(), priced: z.boolean().optional() })),
  topTools: z.array(z.looseObject({ tool: z.string(), calls: z.number() })),
})
export type Usage = z.output<typeof Usage>

export const Lookup = z.looseObject({ name: text, username: text, avatar: text })
export const Approved = z.looseObject({ owner: z.boolean().optional() })
export const UserDeleted = z.looseObject({ closedChannels: z.array(z.string()).optional(), signedOut: z.boolean().optional() })
export const RoomClosed = z.looseObject({ posted: z.boolean().optional() })
export const PermissionsSaved = z.looseObject({ restart: z.boolean().optional() })
export const Funnel = z.looseObject({ error: text, installed: z.boolean().optional(), backend: text, proxy: text, ours: z.boolean().optional(), public: z.boolean().optional(), dnsName: text, url: text })
export type Funnel = z.output<typeof Funnel>
export const Rotated = z.looseObject({ willNotify: z.boolean().optional() })
export const Revoked = z.looseObject({ revoked: z.number().optional(), signedOut: z.boolean().optional() })
export const KeyRotated = z.looseObject({ signedOut: z.boolean().optional() })

export const Workspaces = z.looseObject({
  root: z.string(), switchable: z.boolean().optional(),
  workspaces: z.array(z.looseObject({ id: z.string(), label: z.string(), path: z.string(), template: text, legacy: z.boolean().optional(), valid: z.boolean().optional(), exists: z.boolean().optional(), active: z.boolean().optional() })),
})
export type Workspaces = z.output<typeof Workspaces>
export const Botctl = z.looseObject({
  busy: z.boolean().optional(),
  limit: z.looseObject({ max: z.number(), used: z.number() }).optional(),
  current: z.looseObject({
    kind: z.string(), state: z.string(), from: text, to: text, error: text, updatedAt: z.number(),
    steps: z.array(z.looseObject({ step: z.string(), ok: z.boolean().optional(), note: text, at: z.number() })),
  }).nullable().optional(),
})
export type Botctl = z.output<typeof Botctl>
export const WorkspaceCreated = z.looseObject({ workspace: z.looseObject({ id: z.string() }) })
export const WorkspaceRemoved = z.looseObject({ path: z.string().optional() })
export const ClaudeMd = z.looseObject({ text: z.string(), hash: z.string().optional(), editable: z.boolean().optional(), max: z.number().optional() })
export const ClaudeMdSaved = z.looseObject({ hash: z.string().optional() })
export const Preflight = z.looseObject({ ready: z.boolean().optional(), checks: z.array(z.looseObject({ ok: z.boolean().nullable().optional(), text: z.string() })) })
export const Memory = z.looseObject({
  // After a set-up that found the clone of another repository: where that clone was moved (ADR-018 D6).
  moved: z.string().nullable().optional(),
  ready: z.boolean().optional(), cloned: z.boolean().optional(), safe: z.boolean().optional(), token: z.boolean().nullable().optional(), repo: text, dir: text, workspace: text,
  // What GitHub answered the last time the owner pressed set up (lib/memory.ts): ok, empty, refused,
  // unreachable, or recheck when that answer is known to be old. tokenAt: when the token was last saved.
  remote: z.looseObject({ state: z.string(), at: z.number(), error: text }).nullable().optional(),
  tokenAt: z.number().nullable().optional(),
})
export type Memory = z.output<typeof Memory>
// The game repositories /progress-record reads (lib/game-repos.ts), as the workspace in use has them.
export const GameRepos = z.looseObject({
  workspace: text, token: z.boolean().nullable().optional(), safe: z.boolean().optional(), preparing: z.boolean().optional(),
  repos: z.array(z.looseObject({ repo: z.string(), folder: z.string(), state: z.enum(['ready', 'missing', 'other', 'not-a-clone']), commit: text, at: z.number().nullable().optional(), error: text, cause: text, note: text })),
  // What the last preparation copied for the bot, by folder (lib/game-prepare.ts preparedOf).
  prepared: z.record(z.string(), z.looseObject({
    at: z.string(), commit: text, state: z.string(),
    counts: z.looseObject({ doc: z.number(), asset: z.number(), data: z.number() }),
    // The first files left out, documents and game data first; `left` is how many there are in all, by kind.
    skipped: z.array(z.looseObject({ path: z.string(), why: z.string(), kind: z.string().optional() })),
    left: z.looseObject({ doc: z.number(), asset: z.number(), data: z.number() }).optional(),
  })).optional(),
})
export type GameRepos = z.output<typeof GameRepos>
// The rooms /progress-record can be told to read (lib/progress-rooms.ts): every text and forum room of the server.
export const ForumChoice = z.looseObject({ mode: z.enum(['all', 'tags', 'posts']), tags: z.array(z.string()), posts: z.array(z.string()) })
export type ForumChoice = z.output<typeof ForumChoice>
// Whether a listed room gets a notice: the owner's choice, or by its kind (ADR-018 D5): a text room yes, a forum
// no, since there the notice is a new post of its own. The app and the page both decide it here.
export const wantsNotice = (choice: boolean | undefined, forum: boolean): boolean => choice ?? !forum
export const ProgressRooms = z.looseObject({
  // The chosen servers, to group the rooms by; `error`: that server's rooms could not be read just now.
  servers: z.array(z.looseObject({ id: z.string(), name: z.string(), error: text })).optional(),
  rooms: z.array(z.looseObject({
    id: z.string(), name: z.string(), category: z.string(), kind: RoomKind, listed: z.boolean(), told: z.boolean(),
    guild: z.string().optional(), state: RoomState.optional(),
    // Read without a notice by the owner's choice; whether the bot may read the room at all (null: not known).
    silent: z.boolean().optional(), readable: z.boolean().nullable().optional(),
    // Why the notice could not be said there, and what the last reading of the room came to (lib/progress-rooms.ts).
    notice: z.looseObject({ at: z.number(), status: z.number().nullable().optional(), error: z.string() }).nullable().optional(),
    reading: z.looseObject({ at: z.number(), messages: z.number(), posts: z.number(), error: text, cut: text }).nullable().optional(),
  })),
  error: text,
  // After a save: what telling each newly listed room came to.
  told: z.array(z.looseObject({ id: z.string(), ok: z.boolean(), error: text, status: z.number().nullable().optional() })).optional(),
  // The owner's choices, edited with the list (ADR-018 D4, D5): a notice or not, and which posts of a forum.
  notify: z.record(z.string(), z.boolean()).optional(),
  forums: z.record(z.string(), ForumChoice).optional(),
})
export type ProgressRooms = z.output<typeof ProgressRooms>
// The posts and tags of one forum, asked when the owner opens it on the director page (lib/progress-rooms.ts).
export const ForumPosts = z.looseObject({
  // lastAt: the time of the post's last message, in ms, worked out on the server (ADR-020 A5).
  posts: z.array(z.looseObject({ id: z.string(), name: z.string(), tags: z.array(z.string()), archived: z.boolean(), lastAt: z.number() })),
  tags: z.array(z.looseObject({ id: z.string(), name: z.string() })),
  deep: z.boolean(),
})
export type ForumPosts = z.output<typeof ForumPosts>
// After adding the rules a round needs (POST progress/rules): which were added, and whether the bot must restart.
export const RulesAdded = z.looseObject({ ok: z.boolean(), added: z.array(z.string()), restart: z.boolean().optional() })
// Where the last round stands, as the app built it (lib/progress-files.ts).
export const ProgressState = z.looseObject({
  state: z.enum(['no-memory', 'no-data', 'built', 'not-built']), round: z.number().nullable().optional(), problems: z.array(z.string()).optional(),
  // worker: 'inherit' (the bot did the round itself), 'progress-recorder' (the project's own subagent) or the alias the
  // built-in subagent ran on; workerName: Claude Code's name for that alias ("Sonnet 5.5"), null for the other two.
  worker: text, workerName: text, today: z.looseObject({ rounds: z.number(), left: z.number() }).nullable().optional(), page: text,
  // What the readiness card needs besides the memory and the game repositories (lib/progress-app.ts).
  setup: z.looseObject({
    question: z.looseObject({ round: z.number(), expired: z.boolean() }).nullable(),
    rooms: z.looseObject({ listed: z.number(), untold: z.number(), failing: z.number().optional() }),
    // The rules a round's commit needs that the bot's own lists do not cover (lib/contract/round-rules.ts).
    rules: z.array(z.string()).optional(),
    who: z.looseObject({ order: z.array(z.string()), missing: z.array(z.looseObject({ role: z.string(), groups: z.array(z.string()) })) }),
    advisor: z.string(), toolsIgnored: z.boolean(), commits: z.record(z.string(), z.string()),
    // A round that is written and not on GitHub yet: the next order finishes it before any new round.
    unfinished: z.looseObject({ round: z.number(), committed: z.boolean() }).nullable().optional(),
    // The round's model is dearer than the bot's, so the round runs on `runs` (ADR-018 case 5).
    capped: z.looseObject({ asked: z.string(), runs: z.string() }).nullable().optional(),
  }).optional(),
})
export type ProgressState = z.output<typeof ProgressState>
