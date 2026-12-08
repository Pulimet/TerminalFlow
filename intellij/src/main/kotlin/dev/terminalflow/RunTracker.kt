package dev.terminalflow

private const val MAX_HISTORY = 50

data class RunRecord(
    val key: String,
    val kind: String,
    val id: String,
    val title: String,
    var status: String = "running",
    var exitCode: Int? = null,
    val startedAt: Long = System.currentTimeMillis(),
    var durationMs: Long? = null,
    val steps: MutableList<String?>? = null,
)

class RunHandle internal constructor(private val tracker: RunTracker, val record: RunRecord) {
    @Volatile var cancelled = false
    private var done = false

    fun step(index: Int, status: String) {
        val steps = record.steps ?: return
        if (done || index !in steps.indices) return
        steps[index] = status
        tracker.changed()
    }

    fun finish(status: String, exitCode: Int? = null) {
        if (done) return
        done = true
        record.status = if (cancelled) "cancelled" else status
        record.exitCode = exitCode
        record.durationMs = System.currentTimeMillis() - record.startedAt
        tracker.finished(this)
    }
}

/**
 * Tracks active runs and keeps a short in-memory history. The IDE terminal does not report exit codes,
 * so runs finish with status `unknown` once the command has been sent.
 */
class RunTracker {
    private val active = LinkedHashMap<String, RunHandle>()
    private val past = ArrayList<RunRecord>()
    private val listeners = java.util.concurrent.CopyOnWriteArrayList<() -> Unit>()

    fun onChange(listener: () -> Unit) { listeners.add(listener) }
    internal fun changed() = listeners.forEach { it() }

    @Synchronized
    fun runs(): Map<String, RunRecord> = active.mapValues { it.value.record.copy(steps = it.value.record.steps?.toMutableList()) }

    @Synchronized
    fun history(): List<RunRecord> = past.toList()

    fun start(kind: String, id: String, title: String, stepCount: Int? = null): RunHandle {
        val key = "${if (kind == "command") "cmd" else "flow"}:$id"
        val record = RunRecord(key, kind, id, title, steps = stepCount?.let { MutableList<String?>(it) { null } })
        val handle = RunHandle(this, record)
        synchronized(this) { active[key]?.cancelled = true; active[key] = handle }
        changed()
        return handle
    }

    internal fun finished(handle: RunHandle) {
        synchronized(this) {
            if (active[handle.record.key] === handle) active.remove(handle.record.key)
            past.add(0, handle.record.copy(steps = handle.record.steps?.toMutableList()))
            while (past.size > MAX_HISTORY) past.removeAt(past.size - 1)
        }
        changed()
    }

    fun cancel(key: String): Boolean {
        val handle = synchronized(this) { active[key] } ?: return false
        handle.cancelled = true
        return true
    }

    fun clearHistory() {
        synchronized(this) { past.clear() }
        changed()
    }
}
