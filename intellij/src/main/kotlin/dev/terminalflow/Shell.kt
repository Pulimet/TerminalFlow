package dev.terminalflow

enum class ShellKind { POSIX, POWERSHELL, CMD;

    val chain get() = if (this == POWERSHELL) "; " else " && "
    val sequence get() = if (this == CMD) " & " else "; "

    companion object {
        fun detect(shellPath: String?, windows: Boolean = System.getProperty("os.name").lowercase().contains("win")): ShellKind {
            val s = shellPath.orEmpty().lowercase()
            return when {
                Regex("pwsh|powershell").containsMatchIn(s) -> POWERSHELL
                Regex("(^|[\\\\/])cmd(\\.exe)?$").containsMatchIn(s) -> CMD
                s.isEmpty() && windows -> POWERSHELL
                else -> POSIX
            }
        }
    }
}

data class VariableSpec(val name: String, val kind: String, val options: List<String> = emptyList(), val defaultValue: String? = null)

private val VARIABLE = Regex("""\$\{(\w+)(?::(text|choice|branch|file)(?::([^}]*))?)?}|\$(\w+)""")
private val CONTROL = Regex("[\\u0000-\\u001f\\u007f]")
private val SAFE = Regex("^[A-Za-z0-9_@%+=:,./~-]*$")
private val ENV_NAME = Regex("^[A-Za-z_][A-Za-z0-9_]*$")

private fun toSpec(m: MatchResult): VariableSpec {
    val g = m.groupValues
    if (g[4].isNotEmpty()) return VariableSpec(g[4], "text")
    val kind = g[2].ifEmpty { "text" }
    return VariableSpec(
        g[1], kind,
        options = if (kind == "choice") g[3].split('|').map { it.trim() }.filter { it.isNotEmpty() } else emptyList(),
        defaultValue = if (kind == "text" && g[3].isNotEmpty()) g[3] else null,
    )
}

object Shell {
    /** Unique variables used in a command; the first typed declaration of a name wins. */
    fun parseVariables(command: String): List<VariableSpec> {
        val byName = LinkedHashMap<String, VariableSpec>()
        for (m in VARIABLE.findAll(command)) {
            val spec = toSpec(m)
            val existing = byName[spec.name]
            if (existing == null || (existing.kind == "text" && existing.defaultValue == null && (spec.kind != "text" || spec.defaultValue != null))) byName[spec.name] = spec
        }
        return byName.values.toList()
    }

    fun quote(value: String, shell: ShellKind = ShellKind.POSIX) = when (shell) {
        ShellKind.POWERSHELL -> "'${value.replace("'", "''")}'"
        ShellKind.CMD -> "\"${value.replace("\"", "\"\"")}\""
        ShellKind.POSIX -> "'${value.replace("'", "'\\''")}'"
    }

    fun stripControl(text: String) = text.replace(CONTROL, " ")

    /** Substitutes variable tokens; blank values are left for the shell to resolve from the environment. */
    fun interpolate(command: String, variables: Map<String, String>?, shell: ShellKind = ShellKind.POSIX): String =
        VARIABLE.replace(command) { m ->
            val spec = toSpec(m)
            val value = variables?.get(spec.name)?.takeIf { it.isNotEmpty() } ?: spec.defaultValue
            when {
                !value.isNullOrEmpty() -> {
                    require(!CONTROL.containsMatchIn(value)) { "Variable \$${spec.name} contains control characters." }
                    if (SAFE.matches(value)) value else quote(value, shell)
                }
                m.groupValues[4].isNotEmpty() || (m.groupValues[2].isEmpty() && m.groupValues[3].isEmpty()) -> m.value
                else -> "\$${spec.name}"
            }
        }

    fun echoTitle(title: String, shell: ShellKind = ShellKind.POSIX): String {
        val text = "Running: ${stripControl(title)}"
        return when (shell) {
            ShellKind.POWERSHELL -> "Write-Host ${quote(text, shell)} -ForegroundColor Cyan"
            ShellKind.CMD -> "echo ${text.replace(Regex("[&|<>^%\"]"), " ")}"
            ShellKind.POSIX -> "printf '\\033[36m%s\\033[0m\\n' ${quote(text)}"
        }
    }

    fun plainEcho(text: String, shell: ShellKind = ShellKind.POSIX): String {
        val t = stripControl(text)
        return when (shell) {
            ShellKind.POWERSHELL -> "Write-Host ${quote(t, shell)}"
            ShellKind.CMD -> "echo ${t.replace(Regex("[&|<>^%\"]"), " ")}"
            ShellKind.POSIX -> "printf '%s\\n' ${quote(t)}"
        }
    }

    fun sleep(ms: Long, shell: ShellKind = ShellKind.POSIX) = when (shell) {
        ShellKind.POWERSHELL -> "Start-Sleep -Milliseconds $ms"
        ShellKind.CMD -> "timeout /t ${maxOf(1, Math.ceil(ms / 1000.0).toLong())} /nobreak > nul"
        ShellKind.POSIX -> "sleep ${ms / 1000.0}"
    }

    /** Resolves `__sleep:`, `__echo:` and `__cmd:` flow steps into a shell line, or null for other ids. */
    fun resolveSpecial(id: String, shell: ShellKind = ShellKind.POSIX): String? = when {
        id.startsWith(Steps.SLEEP) -> id.removePrefix(Steps.SLEEP).toLongOrNull()?.takeIf { it > 0 }
            ?.let { listOf(plainEcho("Sleeping ${it}ms...", shell), sleep(it, shell)).joinToString(shell.chain) }
        id.startsWith(Steps.ECHO) -> plainEcho(id.removePrefix(Steps.ECHO), shell)
        id.startsWith(Steps.CMD) -> id.removePrefix(Steps.CMD).trim().ifEmpty { null }
        else -> null
    }

    /** Wraps a command so it runs in `cwd` with extra environment variables without changing the shared terminal's directory. */
    fun wrapWithCwdEnv(line: String, cwd: String?, env: Map<String, String>?, shell: ShellKind = ShellKind.POSIX): String {
        val vars = env.orEmpty().filterKeys { ENV_NAME.matches(it) }.entries
        if (cwd.isNullOrBlank() && vars.isEmpty()) return line
        val dir = cwd?.takeIf { it.isNotBlank() }
        return when (shell) {
            ShellKind.POWERSHELL -> {
                val parts = listOfNotNull(dir?.let { "Push-Location ${quote(it, shell)}" }) + vars.map { "\$env:${it.key} = ${quote(stripControl(it.value), shell)}" }
                "& { ${parts.joinToString("; ")}; try { $line } finally { ${if (dir != null) "Pop-Location" else ""} } }"
            }
            ShellKind.CMD -> {
                val parts = listOfNotNull(dir?.let { "pushd ${quote(it, shell)}" }) + vars.map { "set \"${it.key}=${stripControl(it.value).replace("\"", "")}\"" }
                "${parts.joinToString(" && ")} && $line${if (dir != null) " & popd" else ""}"
            }
            ShellKind.POSIX -> {
                val parts = listOfNotNull(dir?.let { "cd ${quote(it)}" }) + vars.map { "export ${it.key}=${quote(stripControl(it.value))}" }
                "(${parts.joinToString(" && ")} && $line)"
            }
        }
    }
}
