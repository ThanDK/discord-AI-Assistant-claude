# Windows PowerShell 5.1: traps that already broke things here

Reached from the `coordinator-working-style` skill. Read before writing or running PowerShell. More, with dates and causes: `docs/TRAPS.md` (search "PowerShell").

| Trap | The right way |
|---|---|
| `.ps1` files are read as ANSI | Build Thai strings from char codes in tests |
| Native arguments mangle quotes | Commit with `git commit -F <file>` |
| Backticks inside PS strings eat JavaScript template literals | Edit `.ts` and `.js` files with the Edit tool |
| .NET relative paths ignore `Set-Location` | Use absolute paths |
| `Start-Process` cannot set environment variables | Clear them right after launching |
| `Move-Item -Force` is not atomic | Use `[IO.File]::Replace` |
| The Claude desktop app redirects writes into `AppData\Local` | Keep tools in `%USERPROFILE%\.venvs` |
