package dev.terminalflow

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class ShellTest {
    @Test
    fun parsesTypedVariablesAndDeduplicates() {
        val specs = Shell.parseVariables("git checkout \${branch:branch} && echo \${env:text:dev} \$branch \${pick:choice:a|b}")
        assertEquals(listOf("branch", "env", "pick"), specs.map { it.name })
        assertEquals("branch", specs[0].kind)
        assertEquals("dev", specs[1].defaultValue)
        assertEquals(listOf("a", "b"), specs[2].options)
    }

    @Test
    fun interpolateQuotesUnsafeValues() {
        assertEquals("echo hello", Shell.interpolate("echo \${x}", mapOf("x" to "hello")))
        assertEquals("echo 'a b'", Shell.interpolate("echo \${x}", mapOf("x" to "a b")))
        assertEquals("echo 'it'\\''s'", Shell.interpolate("echo \${x}", mapOf("x" to "it's")))
    }

    @Test
    fun interpolateRejectsControlCharacters() {
        assertThrows(IllegalArgumentException::class.java) { Shell.interpolate("echo \${x}", mapOf("x" to "a\nb")) }
    }

    @Test
    fun detectsShellKind() {
        assertEquals(ShellKind.POWERSHELL, ShellKind.detect("C:\\Program Files\\PowerShell\\pwsh.exe", windows = true))
        assertEquals(ShellKind.POSIX, ShellKind.detect("/bin/zsh", windows = false))
    }
}
