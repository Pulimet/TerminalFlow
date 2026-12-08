package dev.terminalflow

import com.google.gson.Gson
import com.google.gson.GsonBuilder
import com.google.gson.reflect.TypeToken
import com.intellij.openapi.diagnostic.Logger
import java.lang.reflect.Type
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.StandardCopyOption
import java.nio.file.attribute.PosixFilePermissions

val GSON: Gson = GsonBuilder().setPrettyPrinting().disableHtmlEscaping().create()
private val LOG = Logger.getInstance("TerminalFlow.Store")

/** JSON file storage with serialized access and atomic writes; files are created lazily on first write. */
class JsonStore<T>(private val file: Path, private val type: Type, private val empty: () -> T) {
    val path: Path get() = file

    @Synchronized
    fun read(): T {
        if (!Files.exists(file)) return empty()
        return try {
            val text = Files.readString(file)
            if (text.isBlank()) empty() else GSON.fromJson<T>(text, type) ?: empty()
        } catch (e: Exception) {
            backupCorrupt()
            LOG.warn("Failed to read $file", e)
            empty()
        }
    }

    @Synchronized
    fun write(data: T) {
        val dir = file.parent
        Files.createDirectories(dir)
        val tmp = dir.resolve("${file.fileName}.${System.nanoTime()}.tmp")
        Files.writeString(tmp, GSON.toJson(data, type))
        try {
            Files.setPosixFilePermissions(tmp, PosixFilePermissions.fromString("rw-------"))
        } catch (_: UnsupportedOperationException) {
        }
        Files.move(tmp, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE)
    }

    @Synchronized
    fun update(fn: (T) -> T) = write(fn(read()))

    private fun backupCorrupt() {
        try {
            Files.copy(file, file.resolveSibling("${file.fileName}.${System.currentTimeMillis()}.bak"))
        } catch (_: Exception) {
        }
    }

    companion object {
        inline fun <reified E> list(file: Path) = JsonStore<MutableList<E>>(file, object : TypeToken<MutableList<E>>() {}.type) { mutableListOf() }
    }
}
