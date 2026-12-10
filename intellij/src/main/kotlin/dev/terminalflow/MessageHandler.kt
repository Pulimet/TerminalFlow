package dev.terminalflow

import com.google.gson.JsonArray
import com.google.gson.JsonElement
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import com.google.gson.reflect.TypeToken
import com.intellij.notification.NotificationType
import com.intellij.openapi.fileChooser.FileChooser
import com.intellij.openapi.fileChooser.FileChooserDescriptorFactory
import com.intellij.openapi.fileChooser.FileSaverDescriptor
import com.intellij.openapi.fileChooser.FileChooserFactory
import com.intellij.openapi.ide.CopyPasteManager
import java.awt.datatransfer.StringSelection
import java.nio.file.Files
import java.nio.file.Path

/** Handles messages from the webview, mirroring the VS Code extension's message handler. */
class MessageHandler(private val service: TerminalFlowService, private val post: (JsonObject) -> Unit) {
    private val project get() = service.project
    private val data get() = service.data
    private val commands get() = data.commands
    private val flows get() = data.flows

    private fun JsonObject.str(key: String) = get(key)?.takeIf { it.isJsonPrimitive }?.asString
    private fun <T> JsonObject.obj(key: String, cls: Class<T>): T? = get(key)?.takeIf { it.isJsonObject }?.let { GSON.fromJson(it, cls) }
    private inline fun <reified T> JsonObject.list(key: String): List<T> =
        get(key)?.takeIf { it.isJsonArray }?.let { GSON.fromJson<List<T>>(it, object : TypeToken<List<T>>() {}.type) }.orEmpty()

    private fun variables(m: JsonObject): Map<String, String>? =
        m.get("variables")?.takeIf { it.isJsonObject }?.asJsonObject?.entrySet()?.associate { it.key to it.value.asString }

    private fun changed() = data.notifyChanged()

    fun handle(m: JsonObject) {
        val type = m.str("type") ?: return
        val id = m.str("id").orEmpty()
        when (type) {
            "runCommand" -> service.runner.runCommand(id, variables(m))
            "runFlow" -> service.runner.runFlow(id, m.get("fromIndex")?.takeIf { it.isJsonPrimitive }?.asInt, m.get("only")?.takeIf { it.isJsonPrimitive }?.asBoolean == true)
            "copyToClipboard" -> copy(m.str("text").orEmpty())
            "copyCommand" -> service.runner.resolveText(id, variables(m))?.let { copy(it) }
            "saveCommand" -> m.obj("data", Command::class.java)?.takeIf { it.id.isNotBlank() }?.let { commands.save(it); changed() }
            "saveFlow" -> m.obj("data", Flow::class.java)?.takeIf { it.id.isNotBlank() }?.let { flows.save(it); changed() }
            "deleteCommand" -> deleteCommand(id)
            "deleteFlow" -> if (Ui.confirm(project, "Delete flow", "Are you sure you want to delete this flow?", "Delete")) { flows.delete(id); changed() }
            "reorderCommands" -> { commands.setAll(m.list<Command>("data")); changed() }
            "reorderFlows" -> { flows.setAll(m.list<Flow>("data")); changed() }
            "saveCommandCategoryOrder" -> { commands.saveCategoryOrder(m.list<String>("data"), service.scope); changed() }
            "saveFlowCategoryOrder" -> { flows.saveCategoryOrder(m.list<String>("data"), service.scope); changed() }
            "renameCommandCategory" -> { commands.renameCategory(m.str("oldName").orEmpty(), m.str("newName").orEmpty(), service.scope); changed() }
            "renameFlowCategory" -> { flows.renameCategory(m.str("oldName").orEmpty(), m.str("newName").orEmpty(), service.scope); changed() }
            "moveCommand" -> { commands.move(id, m.str("targetSource") ?: ItemService.WORKSPACE); changed() }
            "moveFlow" -> { flows.move(id, m.str("targetSource") ?: ItemService.WORKSPACE); changed() }
            "saveScope" -> { m.str("scope")?.let { service.scope = it }; changed() }
            "saveTab" -> { m.str("tab")?.let { service.tab = it }; changed() }
            "refresh" -> changed()
            "togglePin" -> { service.togglePin(m.str("key").orEmpty()); changed() }
            "cancelRun" -> service.tracker.cancel(m.str("key").orEmpty())
            "clearHistory" -> service.tracker.clearHistory()
            "pickVariable" -> pick(m) { pickVariable(m.str("kind"), m.str("name").orEmpty()) }
            "pickFlowStep" -> pick(m) { pickFlowStep() }
            "exportCommands" -> export(inScope(commands.all(), idsOf(m)), "commands.json")
            "exportFlows" -> {
                val selected = inScope(flows.all(), idsOf(m))
                val deps = data.dependentCommandIds(selected).toSet()
                export(mapOf("flows" to selected, "commands" to commands.all().filter { it.id in deps }), "flows.json")
            }
            "importCommands" -> importCommands()
            "importFlows" -> importFlows()
            "setLocked", "refreshDetected", "saveDetected", "exportFlowAs" -> Unit
        }
    }

    private fun copy(text: String) = CopyPasteManager.getInstance().setContents(StringSelection(text))

    private fun idsOf(m: JsonObject): List<String>? = if (m.has("ids")) m.list<String>("ids") else null

    private fun <T : Item> inScope(items: List<T>, ids: List<String>?) =
        if (ids != null) items.filter { it.id in ids } else items.filter { (it.source ?: ItemService.WORKSPACE) == service.scope }

    private fun deleteCommand(id: String) {
        val using = flows.all().filter { id in it.sequence }
        if (using.isNotEmpty()) return Ui.notify(project, "Cannot delete: command is used in flows: ${using.joinToString { "\"${it.title}\"" }}", NotificationType.ERROR)
        if (Ui.confirm(project, "Delete command", "Are you sure you want to delete this command?", "Delete")) { commands.delete(id); changed() }
    }

    private fun pick(m: JsonObject, compute: () -> String?) {
        val value = compute()
        post(JsonObject().apply {
            addProperty("type", "pickResult")
            addProperty("requestId", m.str("requestId").orEmpty())
            if (value != null) addProperty("value", value)
        })
    }

    private fun pickVariable(kind: String?, name: String): String? = when (kind) {
        "file" -> Ui.pickFile(project)
        else -> Ui.gitBranches(project.basePath.orEmpty()).takeIf { it.isNotEmpty() }?.let { Ui.choose(project, "Branch for $name", "Terminal Flow", it) }
    }

    private fun pickFlowStep(): String? {
        val special = linkedMapOf("Custom shell command" to "cmd", "Sleep" to "sleep", "Echo message" to "echo", "Confirm before continuing" to "confirm")
        val saved = commands.all().associateBy { "${it.title}  (${it.category ?: "Uncategorized"})" }
        val choice = Ui.choose(project, "Add a step to the flow", "Terminal Flow", special.keys.toList() + saved.keys) ?: return null
        saved[choice]?.let { return it.id }
        return when (special[choice]) {
            "cmd" -> Ui.input(project, "Shell command", "Custom step")?.trim()?.takeIf { it.isNotEmpty() }?.let { Steps.CMD + it }
            "sleep" -> Ui.input(project, "Sleep duration in milliseconds", "Sleep step", "1000")?.trim()?.takeIf { it.matches(Regex("\\d+")) && it.toLong() > 0 }?.let { Steps.SLEEP + it }
            "echo" -> Ui.input(project, "Message to print", "Echo step")?.takeIf { it.isNotEmpty() }?.let { Steps.ECHO + it }
            else -> Ui.input(project, "Confirmation question", "Confirm step", "Continue?")?.let { Steps.CONFIRM + it }
        }
    }

    private fun export(payload: Any, fileName: String) {
        val target = Ui.onEdt {
            FileChooserFactory.getInstance().createSaveFileDialog(FileSaverDescriptor("Export", "Choose where to save", "json"), project).save(null as com.intellij.openapi.vfs.VirtualFile?, fileName)?.file?.toPath()
        } ?: return
        Files.writeString(target, GSON.toJson(payload))
        Ui.notify(project, "Exported to ${target.fileName}.")
    }

    private fun readJson(): JsonElement? {
        val file = Ui.onEdt { FileChooser.chooseFile(FileChooserDescriptorFactory.createSingleFileDescriptor("json"), project, null)?.path } ?: return null
        return try { JsonParser.parseString(Files.readString(Path.of(file))) } catch (e: Exception) {
            Ui.notify(project, "Import failed: the file is not valid JSON (${e.message}).", NotificationType.ERROR)
            null
        }
    }

    private fun <T> parseList(array: JsonElement?, cls: Class<T>, valid: (T) -> Boolean): List<T>? {
        if (array == null || !array.isJsonArray) return null
        val items = array.asJsonArray.map { GSON.fromJson(it, cls) }
        return if (items.all(valid)) items else null
    }

    private fun parseCommands(json: JsonElement?) = parseList(json, Command::class.java) { it.id.isNotBlank() && it.title.isNotBlank() && it.command.isNotBlank() }
    private fun parseFlows(json: JsonElement?) = parseList(json, Flow::class.java) { it.id.isNotBlank() && it.title.isNotBlank() && it.sequence.isNotEmpty() }

    private fun confirmOverwrite(count: Int) = count == 0 || Ui.confirm(project, "Import", "$count imported item(s) have the same id as existing items and will overwrite them.", "Overwrite")

    private fun importCommands() {
        val list = parseCommands(readJson()) ?: return Ui.notify(project, "Import failed: the file does not contain valid commands.", NotificationType.ERROR)
        val existing = commands.all().map { it.id }.toSet()
        if (!confirmOverwrite(list.count { it.id in existing })) return
        commands.import(list); changed()
        Ui.notify(project, "Imported ${list.size} command(s).")
    }

    private fun importFlows() {
        val json = readJson()?.takeIf { it.isJsonObject }?.asJsonObject ?: return Ui.notify(project, "Import failed: the file does not contain valid flows.", NotificationType.ERROR)
        val newFlows = parseFlows(json.get("flows")) ?: return Ui.notify(project, "Import failed: the file does not contain valid flows.", NotificationType.ERROR)
        val newCommands = if (json.has("commands")) parseCommands(json.get("commands")) ?: return Ui.notify(project, "Import failed: invalid commands.", NotificationType.ERROR) else emptyList()
        val collisions = newCommands.count { c -> commands.all().any { it.id == c.id } } + newFlows.count { f -> flows.all().any { it.id == f.id } }
        if (!confirmOverwrite(collisions)) return
        flows.import(newFlows); commands.import(newCommands); changed()
        Ui.notify(project, "Imported successfully.")
    }

    /** The `updateData` message the webview renders. */
    fun dataMessage(): JsonObject = JsonObject().apply {
        addProperty("type", "updateData")
        add("commands", GSON.toJsonTree(commands.all()))
        add("flows", GSON.toJsonTree(flows.all()))
        add("commandCategoryOrder", GSON.toJsonTree(commands.categoryOrder(service.scope)))
        add("flowCategoryOrder", GSON.toJsonTree(flows.categoryOrder(service.scope)))
        addProperty("scope", service.scope)
        addProperty("tab", service.tab)
        add("detected", JsonArray())
        add("pinned", GSON.toJsonTree(service.pinned))
    }

    fun runStateMessage(): JsonObject = JsonObject().apply {
        addProperty("type", "runState")
        add("runs", GSON.toJsonTree(service.tracker.runs()))
        add("history", GSON.toJsonTree(service.tracker.history()))
    }
}
