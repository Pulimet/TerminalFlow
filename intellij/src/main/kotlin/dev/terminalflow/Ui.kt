package dev.terminalflow

import com.intellij.notification.NotificationGroupManager
import com.intellij.notification.NotificationType
import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.fileChooser.FileChooser
import com.intellij.openapi.fileChooser.FileChooserDescriptorFactory
import com.intellij.openapi.project.Project
import com.intellij.openapi.ui.Messages
import java.io.File
import java.util.concurrent.TimeUnit

/** Blocking dialog helpers; call them from a background thread. */
object Ui {
    fun <T> onEdt(block: () -> T): T {
        var result: T? = null
        ApplicationManager.getApplication().invokeAndWait { result = block() }
        @Suppress("UNCHECKED_CAST")
        return result as T
    }

    fun notify(project: Project, message: String, type: NotificationType = NotificationType.INFORMATION) {
        NotificationGroupManager.getInstance().getNotificationGroup("Terminal Flow")
            .createNotification("Terminal Flow", message, type).notify(project)
    }

    fun confirm(project: Project, title: String, message: String, okText: String): Boolean = onEdt {
        Messages.showYesNoDialog(project, message, title, okText, "Cancel", Messages.getWarningIcon()) == Messages.YES
    }

    fun input(project: Project, prompt: String, title: String, initial: String? = null): String? = onEdt {
        Messages.showInputDialog(project, prompt, title, null, initial, null)
    }

    fun choose(project: Project, prompt: String, title: String, options: List<String>): String? = onEdt {
        val index = Messages.showChooseDialog(project, prompt, title, null, options.toTypedArray(), options.firstOrNull().orEmpty())
        options.getOrNull(index)
    }

    fun pickFile(project: Project): String? = onEdt {
        FileChooser.chooseFile(FileChooserDescriptorFactory.createSingleFileDescriptor(), project, null)?.path
    }

    fun gitBranches(root: String): List<String> = try {
        val process = ProcessBuilder("git", "branch", "--format=%(refname:short)").directory(File(root)).redirectErrorStream(true).start()
        val lines = process.inputStream.bufferedReader().readLines()
        if (!process.waitFor(5, TimeUnit.SECONDS)) process.destroyForcibly()
        lines.map { it.trim() }.filter { it.isNotEmpty() }
    } catch (_: Exception) {
        emptyList()
    }

    /** Asks for the value of every variable in `command`; null when the user cancels. */
    fun promptVariables(project: Project, command: String, title: String): Map<String, String>? {
        val values = LinkedHashMap<String, String>()
        for (spec in Shell.parseVariables(command)) {
            val value = when (spec.kind) {
                "choice" -> choose(project, "Value for ${spec.name}", title, spec.options)
                "branch" -> gitBranches(project.basePath.orEmpty()).takeIf { it.isNotEmpty() }
                    ?.let { choose(project, "Branch for ${spec.name}", title, it) }
                    ?: input(project, "Value for ${spec.name}", title)
                "file" -> pickFile(project)
                else -> input(project, "Value for ${spec.name}", title, spec.defaultValue)
            } ?: return null
            values[spec.name] = value
        }
        return values
    }
}
