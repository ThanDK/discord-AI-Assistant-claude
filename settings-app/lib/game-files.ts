// /progress-record with the game's repository (docs/ADR-015-game-repo-for-progress.md, decision 1): which
// files of that repository the bot may read. The settings app clones the game outside the bot's folder and
// copies only what this calls a document, an asset or game data into a folder the bot reads. Code never
// goes, and neither do the instruction files of other AI tools: the bot would take them as orders of its own.
// Pure: nothing here reads a file, so every rule runs in a unit test.
//
// A path is one entry of `git ls-files -z`: relative to the repository's root, '/' between folders. Without
// -z git prints a name with Thai letters in quotes with '\' escapes, and such a line is refused here.

// Which folders hold which kind, as patterns of Bun.Glob. The settings hold the owner's own; these are the
// layout of game-test: the documents under docs/ and at the root, assets/, data/.
export type GameFilesRules = { docs: string[]; assets: string[]; data: string[] }
export const DEFAULT_RULES: GameFilesRules = { docs: ['docs/**', '*.md', '*.txt'], assets: ['assets/**'], data: ['data/**'] }

// What each kind may be, by the end of the file's name in lower case. Nothing that runs is in any of them
// (.cs, .gd, .tscn, .tres, .godot, .csproj stay out: a Godot scene or resource can hold a script of its own),
// and no ending is in two lists, so a file is one kind at most whatever the rules say.
export const DOC_EXT: readonly string[] = Object.freeze(['md', 'txt', 'pdf', 'docx', 'pptx'])
export const ASSET_EXT: readonly string[] = Object.freeze([
  // pictures, and the files of the programs they are drawn in
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'tga', 'psd', 'kra', 'ase', 'aseprite', 'xcf',
  // 3D models
  'blend', 'fbx', 'glb', 'gltf', 'obj',
  // sound
  'wav', 'ogg', 'mp3', 'flac',
  // fonts
  'ttf', 'otf',
])
export const DATA_EXT: readonly string[] = Object.freeze(['json', 'csv'])

// `convert`: the two kinds of Office file the app turns into text before the bot reads them.
export type Classified = { kind: 'doc' | 'asset' | 'data'; convert: 'docx' | 'pptx' | null }

// Files other AI tools load as orders when they work in a folder; Claude Code, which the bot is, loads the
// last two. Any letter case: on Windows a file named claude.md is found as CLAUDE.md.
const INSTRUCTION_FILES = ['agents.md', 'claude.md', 'claude.local.md', 'gemini.md']
// What Godot and Unity write beside an asset about how they imported it. None of these is in a list above
// either; named here so that a list which grows one day cannot let them in.
const ENGINE_METADATA = ['import', 'uid', 'meta']
// A character Windows cannot hold in a name. ':' is also a drive (C:) or a hidden stream inside a file.
const NOT_ON_WINDOWS = /[<>:"|?*]/
// Names Windows keeps for devices, which Git for Windows will not check out, though a commit made elsewhere
// can list them: such a file is never in the clone, so it is not offered either. Tried with git 2.56 on
// 2026-11-14: git refuses con, prn, aux, nul, com 1 to 9, lpt 0 to 9, and conin$ and conout$ (the console),
// in any letter case, alone or before a dot, with or without spaces between ('nul .md'). It takes com0.md
// (a clone wrote it and read it back), com10.md, conin.md and clock$.md, so those are files like any other.
// A name that ends in a dot or a space is refused below, by a rule of its own.
const DEVICE_NAME = /^(con|prn|aux|nul|com[1-9]|lpt[0-9]|conin\$|conout\$) *(\.|$)/i
// The short name Windows gives the folder .git: git refuses a folder of that name in any letter case, for
// writing into it would write into .git. 'git~1.md' and 'git~2' are ordinary names to git.
const GIT_SHORT_NAME = /^git~1$/i
// C0, DEL and C1: a newline in a path would split it into two lines of a list.
const CONTROL = /\p{Cc}/u

// True when the path is not one plain path inside the repository that Windows stores under the same name,
// or names a tool's folder or another AI's instructions. Checked before any rule, so no rule can undo it.
function refused(path: string): boolean {
  if (path === '') return true
  if (CONTROL.test(path)) return true
  // Folders are split by '/' only.
  if (path.includes('\\')) return true
  // Never out of the repository. Two dots inside one name are refused too: rare in a game's files, and the
  // check stays one plain test.
  if (path.includes('..')) return true
  if (NOT_ON_WINDOWS.test(path)) return true
  const parts = path.split('/')
  // A leading '/', a trailing '/' or '//'.
  if (parts.some(part => part === '')) return true
  // .git, .godot, .agents, .claude, .vscode, .github and the like: tools' folders, never the game's documents.
  if (parts.some(part => part.startsWith('.'))) return true
  // Windows drops a dot or a space at the end of a name: the file would land under a name other than the one checked.
  if (parts.some(part => part.endsWith('.') || part.endsWith(' '))) return true
  if (parts.some(part => DEVICE_NAME.test(part))) return true
  if (parts.some(part => GIT_SHORT_NAME.test(part))) return true
  if (INSTRUCTION_FILES.includes(parts[parts.length - 1].toLowerCase())) return true
  return false
}

// The end of the file's name after its last dot, in lower case; '' when there is none.
function extension(path: string): string {
  const name = path.slice(path.lastIndexOf('/') + 1)
  const dot = name.lastIndexOf('.')
  return dot === -1 ? '' : name.slice(dot + 1).toLowerCase()
}

// A rule the settings would refuse matches nothing: to Bun.Glob, '!docs/**' means every file outside docs/.
// Bun.Glob compares letters as they are, like git on Linux: 'Docs/**' is not 'docs/**'.
function matches(path: string, patterns: string[]): boolean {
  return patterns.some(pattern => ruleProblem(pattern) === null && new Bun.Glob(pattern).match(path))
}

// What a file of the game repository is to the bot, or null when the bot must not get it.
export function classify(path: string, rules: GameFilesRules): Classified | null {
  if (refused(path)) return null
  const ext = extension(path)
  if (ENGINE_METADATA.includes(ext)) return null
  if (DOC_EXT.includes(ext) && matches(path, rules.docs)) return { kind: 'doc', convert: ext === 'docx' || ext === 'pptx' ? ext : null }
  if (ASSET_EXT.includes(ext) && matches(path, rules.assets)) return { kind: 'asset', convert: null }
  if (DATA_EXT.includes(ext) && matches(path, rules.data)) return { kind: 'data', convert: null }
  return null
}

// ---------- the rules the owner writes ----------

// The shape of a rule, for the settings schema. It carries no flags and only escapes that read the same
// without them, because z.toJSONSchema writes only its text into the schema the page gets, and whoever
// checks a rule from there builds it again with `new RegExp(pattern)`. The page does that for a record's
// fields, but not yet for these lists: addListItem (web/src/app/core/settings/schema.ts) checks only the
// length, so a wrong rule shows only when the server refuses the save. ruleProblem says the same thing as
// this pattern in words; a test holds the two together.
export const RULE_PATTERN = new RegExp([
  '^',
  // not starting with '/' or a space
  '(?![ /])',
  // not ending with a space or '/'
  '(?!.*[ /]$)',
  // no '//'
  '(?!.*//)',
  // no '..'
  '(?!.*\\.\\.)',
  // no folder or file name that starts with '.'
  '(?!(.*/)?\\.)',
  // no folder or file name that ends with '.' or a space
  '(?!.*[. ](/|$))',
  // English and Thai letters, digits, space, '-', '_', '.', '/', '*'
  '[A-Za-z0-9\\u0E00-\\u0E7F _./*-]{1,100}',
  '$',
].join(''))
const ALLOWED_CHARACTERS = /^[A-Za-z0-9฀-๿ _./*-]*$/

// Why a rule cannot be used, in a short Thai sentence for the settings page, or null when it can.
// Only '*' and '**' are wildcards: '{', '[' and '!' have meanings of their own to Bun.Glob that a rule
// read at a glance does not show. A rule with a folder or file name that starts with '.', or ends with '.'
// or a space, is refused as well: classify never takes such a path, so the rule could only do nothing.
// Other rules that match nothing still pass, as this does not know the files or the kind a rule is for:
// one naming a file classify leaves out by its name or its ending ('docs/CLAUDE.md', 'docs/con.md',
// 'docs/*.exe'), one in the wrong kind's list ('*.png' among the documents), or a folder without '/**'
// ('docs' is a file named docs).
export function ruleProblem(pattern: string): string | null {
  if (pattern.length === 0) return 'ว่างอยู่ ใส่อย่างน้อย 1 ตัวอักษร'
  if (pattern.length > 100) return 'ยาวเกิน 100 ตัวอักษร'
  if (pattern.includes('\\')) return 'ใช้ / คั่นโฟลเดอร์ ไม่ใช้ \\'
  if (pattern.startsWith('/')) return 'ห้ามขึ้นต้นด้วย / ให้เริ่มจากชื่อโฟลเดอร์ใน repo เช่น docs/**'
  if (pattern.includes('..')) return 'ห้ามมีจุดสองตัวติดกัน (..)'
  if (/[{[!]/.test(pattern)) return 'ใช้ { [ ! ไม่ได้ ใช้ได้แค่ * กับ **'
  if (pattern.includes('//') || pattern.endsWith('/')) return 'มี / ติดกันหรือลงท้ายด้วย / ถ้าหมายถึงทั้งโฟลเดอร์ให้ใส่ เช่น docs/**'
  if (pattern.split('/').some(part => part.startsWith('.'))) return 'ชื่อที่ขึ้นต้นด้วย . ไม่ถูกส่งให้บอตอยู่แล้ว จึงใส่ไม่ได้'
  if (pattern.startsWith(' ') || pattern.endsWith(' ')) return 'มีเว้นวรรคที่หัวหรือท้าย'
  if (!ALLOWED_CHARACTERS.test(pattern)) return 'ใช้ได้เฉพาะตัวอักษรอังกฤษหรือไทย ตัวเลข เว้นวรรค และ - _ . / *'
  if (pattern.split('/').some(part => part.endsWith('.') || part.endsWith(' '))) return 'ชื่อที่ลงท้ายด้วย . หรือเว้นวรรค Windows เก็บไม่ได้ จึงไม่มีไฟล์แบบนี้ให้ส่ง'
  return null
}
