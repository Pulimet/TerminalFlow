package dev.terminalflow

import com.intellij.ide.util.PropertiesComponent
import com.intellij.openapi.Disposable
import com.intellij.openapi.components.Service
import com.intellij.openapi.project.Project

/** Per-project state shared by the tool window, actions and the message handler. */
@Service(Service.Level.PROJECT)
class TerminalFlowService(val project: Project) : Disposable {
    val data = DataManager(project.basePath ?: "")
    val tracker = RunTracker()
    val terminal = TerminalService(project)
    val runner = Runner(project, data, terminal, tracker)

    private val props = PropertiesComponent.getInstance(project)

    var scope: String
        get() = props.getValue("terminalFlow.scope", ItemService.WORKSPACE)
        set(value) = props.setValue("terminalFlow.scope", value)

    var tab: String
        get() = props.getValue("terminalFlow.tab", "commands")
        set(value) = props.setValue("terminalFlow.tab", value)

    var pinned: List<String>
        get() = props.getValues("terminalFlow.pinned")?.toList().orEmpty()
        set(value) = props.setValues("terminalFlow.pinned", value.toTypedArray())

    fun togglePin(key: String) { pinned = if (key in pinned) pinned - key else pinned + key }

    override fun dispose() = data.dispose()
}
