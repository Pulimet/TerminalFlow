package dev.terminalflow

import com.intellij.ide.impl.isTrusted
import com.intellij.notification.NotificationType
import com.intellij.openapi.project.Project
import java.nio.file.Paths

/** Runs commands and flows in the IDE terminal. Methods block on dialogs, so call them from a background thread. */
class Runner(
    private val project: Project,
    private val data: DataManager,
    private val terminal: TerminalService,
    private val tracker: RunTracker,
) {
    private val rootPath get() = data.rootPath

    private fun allowed(source: String?): Boolean {
        if (source == ItemService.USER || project.isTrusted()) return true
        Ui.notify(project, "Workspace commands and flows are not run in untrusted projects. Trust the project to run them.", NotificationType.WARNING)
        return false
    }

    private fun cwdOf(c: Command): String? {
        val cwd = c.cwd?.trim().orEmpty()
        return when {
            cwd.isEmpty() -> null
            Paths.get(cwd).isAbsolute -> cwd
            else -> Paths.get(rootPath, cwd).toString()
        }
    }

    private fun build(c: Command, variables: Map<String, String>?, shell: ShellKind): String? = try {
        Shell.wrapWithCwdEnv(Shell.interpolate(c.command, variables, shell), cwdOf(c), c.env, shell)
    } catch (e: IllegalArgumentException) {
        Ui.notify(project, e.message.orEmpty(), NotificationType.ERROR)
        null
    }

    private fun titled(title: String, line: String, shell: ShellKind) = "${Shell.echoTitle(title, shell)}${shell.chain}$line"

    /** Command text with variables applied, for copying; null when the user cancels or the command is invalid. */
    fun resolveText(id: String, variables: Map<String, String>?): String? {
        val command = data.commands.find(id) ?: return null
        val vars = variables ?: if (Shell.parseVariables(command.command).isEmpty()) null else Ui.promptVariables(project, command.command, command.title) ?: return null
        return build(command, vars, terminal.shell)
    }

    fun runCommand(id: String, variables: Map<String, String>?) {
        val command = data.commands.find(id) ?: return Ui.notify(project, "Command not found: $id", NotificationType.ERROR)
        if (!allowed(command.source)) return
        val vars = variables ?: if (Shell.parseVariables(command.command).isEmpty()) null else Ui.promptVariables(project, command.command, command.title) ?: return
        val shell = Ui.onEdt { terminal.shell }
        val text = build(command, vars, shell) ?: return
        if (command.dangerous == true && !Ui.confirm(project, "Run \"${command.title}\"?", "This command is marked dangerous:\n\n$text", "Run")) return

        val run = tracker.start("command", command.id, command.title)
        Ui.onEdt { terminal.run(titled(command.title, text, shell), command.title, command.runInNewTerminal == true) }
        run.finish("unknown")
    }

    fun runFlow(id: String, fromIndex: Int?, only: Boolean = false) {
        val flow = data.flows.find(id) ?: return Ui.notify(project, "Flow not found: $id", NotificationType.ERROR)
        if (flow.sequence.isEmpty()) return Ui.notify(project, "Flow ${flow.title} is empty.", NotificationType.WARNING)
        if (!allowed(flow.source)) return

        val start = (fromIndex ?: 0).coerceIn(0, flow.sequence.size - 1)
        val steps = flow.sequence.withIndex().drop(start).let { if (only) it.take(1) else it }
        val commands = steps.filter { !Steps.isSpecial(it.value) }.mapNotNull { data.commands.find(it.value) }.associateBy { it.id }
        if (commands.values.any { it.source != ItemService.USER } && !allowed(ItemService.WORKSPACE)) return
        val dangerous = commands.values.filter { it.dangerous == true }
        if (dangerous.isNotEmpty() && !Ui.confirm(project, "Run \"${flow.title}\"?", "These commands are marked dangerous:\n\n" + dangerous.joinToString("\n") { "${it.title}: ${it.command}" }, "Run")) return

        val shell = Ui.onEdt { terminal.shell }
        val run = tracker.start("flow", flow.id, flow.title, flow.sequence.size)
        val separator = if (flow.continueOnError == true) shell.sequence else shell.chain
        var buffer = mutableListOf<IndexedValue<String>>()
        var newTab = flow.runInNewTerminal == true
        var title = flow.title

        // Terminal runs have no exit code, so steps are reported as `unknown` once sent.
        fun flush() {
            if (buffer.isEmpty()) return
            val batch = buffer
            buffer = mutableListOf()
            val line = batch.joinToString(separator) { it.value }
            val tab = newTab
            Ui.onEdt { terminal.run(line, title, tab) }
            batch.forEach { run.step(it.index, "unknown") }
            newTab = false
        }

        for ((index, stepId) in steps) {
            if (run.cancelled) break
            if (stepId.startsWith(Steps.CONFIRM)) {
                flush()
                run.step(index, "running")
                val message = stepId.removePrefix(Steps.CONFIRM).trim().ifEmpty { "Continue the flow?" }
                if (!Ui.confirm(project, "Flow: ${flow.title}", message, "Continue")) { run.step(index, "cancelled"); run.cancelled = true; break }
                run.step(index, "success")
                continue
            }
            Shell.resolveSpecial(stepId, shell)?.let { buffer.add(IndexedValue(index, it)); continue }
            val command = commands[stepId]
            if (command == null) { Ui.notify(project, "Command $stepId in flow not found.", NotificationType.WARNING); run.step(index, "failed"); continue }
            val text = build(command, null, shell)?.let { titled(command.title, it, shell) } ?: continue
            if (command.runInNewTerminal != true) { buffer.add(IndexedValue(index, text)); continue }
            flush()
            Ui.onEdt { terminal.run(text, command.title, true) }
            run.step(index, "unknown")
        }
        flush()
        run.finish("unknown")
    }
}
