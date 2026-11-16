// What Windows itself holds for the app: the shortcut in the Startup folder that starts it at sign-in.
import { existsSync } from 'node:fs'
import { STARTUP_SHORTCUT } from './paths'

export const autostartEnabled = () => existsSync(STARTUP_SHORTCUT)
