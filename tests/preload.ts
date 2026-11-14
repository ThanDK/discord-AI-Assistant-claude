// Loaded by bun test before every run (bunfig.toml): what the whole run shares. Its afterAll runs once,
// after the last file (bun's docs, test/lifecycle).
import { afterAll } from 'bun:test'
import { dropTemps } from './settings/temp'

afterAll(dropTemps)
