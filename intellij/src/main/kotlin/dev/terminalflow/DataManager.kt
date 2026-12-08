package dev.terminalflow

import com.intellij.openapi.Disposable
import com.intellij.util.concurrency.AppExecutorUtil
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.Paths
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit

/** Owns the command and flow stores for a project (`<root>/.terminal`) and the user (`~/.terminal`). */
class DataManager(val rootPath: String, userHome: String = System.getProperty("user.home")) : Disposable {
    private val terminalDir: Path = Paths.get(rootPath, ".terminal")
    private val userDir: Path = Paths.get(userHome, ".terminal")

    val commands = ItemService.create<Command>(terminalDir, userDir, "commands.json", "commandCategories.json") { c, s -> c.copy(source = s) }
    val flows = ItemService.create<Flow>(terminalDir, userDir, "flows.json", "flowCategories.json") { f, s -> f.copy(source = s) }

    private val listeners = CopyOnWriteArrayList<() -> Unit>()
    private val watched = listOf("commands.json", "flows.json", "commandCategories.json", "flowCategories.json")
        .flatMap { listOf(terminalDir.resolve(it), userDir.resolve(it)) }
    private var snapshot = fingerprint()
    private val poller: ScheduledFuture<*> = AppExecutorUtil.getAppScheduledExecutorService()
        .scheduleWithFixedDelay({ poll() }, POLL_MS, POLL_MS, TimeUnit.MILLISECONDS)

    fun onChange(listener: () -> Unit) { listeners.add(listener) }

    /** Call after an in-process write so the UI refreshes without waiting for the next poll. */
    fun notifyChanged() {
        snapshot = fingerprint()
        listeners.forEach { it() }
    }

    private fun fingerprint(): List<Pair<Long, Long>> = watched.map {
        try { Files.getLastModifiedTime(it).toMillis() to Files.size(it) } catch (_: Exception) { -1L to -1L }
    }

    // Picks up edits made outside the IDE, e.g. `.terminal` files changed by hand or by git.
    private fun poll() {
        val current = fingerprint()
        if (current != snapshot) { snapshot = current; listeners.forEach { it() } }
    }

    /** Ids of saved commands referenced by flows (special steps excluded). */
    fun dependentCommandIds(flows: List<Flow>): List<String> =
        flows.flatMap { it.sequence }.filter { !Steps.isSpecial(it) }.distinct()

    override fun dispose() { poller.cancel(false) }

    companion object { private const val POLL_MS = 1500L }
}
