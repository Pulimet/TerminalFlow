package dev.terminalflow

import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.project.Project
import com.intellij.openapi.wm.ToolWindowManager
import org.jetbrains.plugins.terminal.ShellTerminalWidget
import org.jetbrains.plugins.terminal.TerminalToolWindowManager
import org.jetbrains.plugins.terminal.settings.TerminalLocalOptions

/** Sends command lines to terminal tabs in the IDE's Terminal tool window. Must be used on the EDT. */
class TerminalService(private val project: Project) {
    private var shared: ShellTerminalWidget? = null

    val shell: ShellKind
        get() = ShellKind.detect(TerminalLocalOptions.getInstance().shellPath)

    private fun create(title: String): ShellTerminalWidget =
        TerminalToolWindowManager.getInstance(project).createShellWidget(project.basePath, title, true, true).let { ShellTerminalWidget.toShellJediTermWidgetOrThrow(it) }

    /** Runs `line` in the shared "Terminal Flow" tab, or in a fresh tab when `newTab` is set. */
    fun run(line: String, title: String, newTab: Boolean) {
        ApplicationManager.getApplication().assertIsDispatchThread()
        val widget = if (newTab) create("Terminal Flow: $title") else shared?.takeIf { it.isSessionRunning } ?: create("Terminal Flow").also { shared = it }
        ToolWindowManager.getInstance(project).getToolWindow("Terminal")?.activate(null)
        widget.executeCommand(line)
    }
}
