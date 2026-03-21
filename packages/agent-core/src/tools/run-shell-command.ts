import { spawn } from 'node:child_process'
import { RunShellCommandParams, ToolImpl, ToolOutput } from '@computer-use-agent/shared'

export class RunShellCommandTool implements ToolImpl<RunShellCommandParams> {
    name = 'run_shell_command' as const

    async exec(input: RunShellCommandParams): Promise<ToolOutput> {
        const shell = input.shell ?? 'powershell'
        const cwd = input.workingDirectory?.trim() || process.cwd()
        const timeoutMs = Math.max(1000, Math.min(input.timeoutMs ?? 120000, 600000))

        const executable = shell === 'cmd' ? 'cmd.exe' : 'powershell.exe'
        const args =
            shell === 'cmd'
                ? ['/d', '/s', '/c', input.command]
                : ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', input.command]

        const result = await new Promise<{
            stdout: string
            stderr: string
            exitCode: number | null
            timedOut: boolean
        }>((resolve, reject) => {
            const child = spawn(executable, args, {
                cwd,
                env: process.env,
                stdio: ['ignore', 'pipe', 'pipe'],
            })

            const stdoutChunks: Buffer[] = []
            const stderrChunks: Buffer[] = []
            let timedOut = false

            const timer = setTimeout(() => {
                timedOut = true
                child.kill()
            }, timeoutMs)

            child.stdout.on('data', (chunk: Buffer) => stdoutChunks.push(chunk))
            child.stderr.on('data', (chunk: Buffer) => stderrChunks.push(chunk))

            child.on('error', (error) => {
                clearTimeout(timer)
                reject(error)
            })

            child.on('close', (code) => {
                clearTimeout(timer)
                resolve({
                    stdout: Buffer.concat(stdoutChunks).toString('utf8').trim(),
                    stderr: Buffer.concat(stderrChunks).toString('utf8').trim(),
                    exitCode: code,
                    timedOut,
                })
            })
        })

        const content = result.stdout || result.stderr || '(no output)'
        const ok = !result.timedOut && result.exitCode === 0

        return {
            content,
            metadata: {
                ok,
                shell,
                command: input.command,
                workingDirectory: cwd,
                exitCode: result.exitCode,
                timedOut: result.timedOut,
                stdout: result.stdout,
                stderr: result.stderr,
            },
        }
    }
}
