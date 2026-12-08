package dev.terminalflow

/** Items stored in the `.terminal` folder. Field names match the JSON files shared with the VS Code extension. */
interface Item {
    var id: String
    var category: String?
    var source: String?
}

data class Command(
    override var id: String = "",
    var title: String = "",
    var description: String = "",
    override var category: String? = null,
    var command: String = "",
    var runInNewTerminal: Boolean? = null,
    override var source: String? = null,
    var cwd: String? = null,
    var env: Map<String, String>? = null,
    var tags: List<String>? = null,
    var dangerous: Boolean? = null,
) : Item

data class Flow(
    override var id: String = "",
    var title: String = "",
    var description: String = "",
    override var category: String? = null,
    var sequence: List<String> = emptyList(),
    var runInNewTerminal: Boolean? = null,
    override var source: String? = null,
    var tags: List<String>? = null,
    var continueOnError: Boolean? = null,
    var retries: Int? = null,
) : Item

object Steps {
    const val CONFIRM = "__confirm:"
    const val CMD = "__cmd:"
    const val SLEEP = "__sleep:"
    const val ECHO = "__echo:"
    fun isSpecial(id: String) = id.startsWith("__")
}
