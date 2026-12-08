package dev.terminalflow

import com.intellij.icons.AllIcons
import com.intellij.openapi.actionSystem.ActionUpdateThread
import com.intellij.openapi.actionSystem.AnAction
import com.intellij.openapi.actionSystem.AnActionEvent
import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.components.service
import com.intellij.openapi.project.DumbAware
import com.intellij.openapi.project.Project
import com.intellij.openapi.ui.popup.JBPopupFactory
import com.intellij.openapi.wm.ToolWindow
import com.intellij.openapi.wm.ToolWindowFactory
import com.intellij.ui.content.ContentFactory

class TerminalFlowToolWindowFactory : ToolWindowFactory, DumbAware {
    override fun createToolWindowContent(project: Project, toolWindow: ToolWindow) {
        val panel = TerminalFlowPanel(project.service(), toolWindow.disposable)
        toolWindow.contentManager.addContent(ContentFactory.getInstance().createContent(panel, "", false))
        toolWindow.setTitleActions(listOf(
            panelAction("Add", AllIcons.General.Add) { panel.hostAction("add") },
            panelAction("Import", AllIcons.ToolbarDecorator.Import) { panel.hostAction("import") },
            panelAction("Export", AllIcons.ToolbarDecorator.Export) { panel.hostAction("export") },
            panelAction("Collapse All", AllIcons.Actions.Collapseall) { panel.hostAction("collapseAll") },
        ))
    }

    private fun panelAction(text: String, icon: javax.swing.Icon, run: () -> Unit) = object : AnAction(text, null, icon), DumbAware {
        override fun actionPerformed(e: AnActionEvent) = run()
        override fun getActionUpdateThread() = ActionUpdateThread.BGT
    }
}

/** Pick a saved command or flow from a popup and run it. */
class SearchAndRunAction : AnAction(), DumbAware {
    override fun getActionUpdateThread() = ActionUpdateThread.BGT

    override fun update(e: AnActionEvent) { e.presentation.isEnabledAndVisible = e.project != null }

    override fun actionPerformed(e: AnActionEvent) {
        val project = e.project ?: return
        val service = project.service<TerminalFlowService>()
        ApplicationManager.getApplication().executeOnPooledThread {
            val entries = service.data.commands.all().map { Entry("Command", it.title, it.id, false) } +
                service.data.flows.all().map { Entry("Flow", it.title, it.id, true) }
            ApplicationManager.getApplication().invokeLater {
                if (entries.isEmpty()) return@invokeLater Ui.notify(project, "No commands or flows yet.")
                JBPopupFactory.getInstance().createPopupChooserBuilder(entries)
                    .setTitle("Terminal Flow: Search and Run")
                    .setNamerForFiltering { it.toString() }
                    .setItemChosenCallback { entry ->
                        ApplicationManager.getApplication().executeOnPooledThread {
                            if (entry.flow) service.runner.runFlow(entry.id, null) else service.runner.runCommand(entry.id, null)
                        }
                    }
                    .createPopup().showCenteredInCurrentWindow(project)
            }
        }
    }

    private data class Entry(val kind: String, val title: String, val id: String, val flow: Boolean) {
        override fun toString() = "$title  ($kind)"
    }
}
