package dev.terminalflow

import java.nio.file.Path

private const val UNCATEGORIZED = "Uncategorized"

/** Items of one kind (commands or flows) stored per scope (workspace and user) with a category order. */
class ItemService<T : Item>(
    private val items: Pair<JsonStore<MutableList<T>>, JsonStore<MutableList<T>>>,
    private val categories: Pair<JsonStore<MutableList<String>>, JsonStore<MutableList<String>>>,
    private val copy: (T, String) -> T,
) {
    private fun itemStore(source: String?) = if (source == USER) items.second else items.first
    private fun catStore(scope: String) = if (scope == USER) categories.second else categories.first
    private fun cat(i: Item) = i.category?.takeIf { it.isNotBlank() } ?: UNCATEGORIZED

    @Synchronized
    fun all(): List<T> =
        items.first.read().map { copy(it, WORKSPACE) } + items.second.read().map { copy(it, USER) }

    fun find(id: String): T? = all().firstOrNull { it.id == id }

    @Synchronized
    fun save(item: T) {
        itemStore(item.source).update { list ->
            val idx = list.indexOfFirst { it.id == item.id }
            if (idx >= 0) list[idx] = item else list.add(item)
            list
        }
        syncCategories(item.source ?: WORKSPACE)
    }

    @Synchronized
    fun delete(id: String) {
        val item = find(id) ?: return
        itemStore(item.source).update { list -> list.filterTo(mutableListOf()) { it.id != id } }
        syncCategories(item.source ?: WORKSPACE)
    }

    @Synchronized
    fun move(id: String, target: String) {
        val item = find(id) ?: return
        if ((item.source ?: WORKSPACE) == target) return
        delete(id)
        save(copy(item, target))
    }

    /** Replaces the stored items with `list` (used for reordering). */
    @Synchronized
    fun setAll(list: List<T>) {
        items.first.write(list.filterTo(mutableListOf()) { it.source != USER })
        items.second.write(list.filterTo(mutableListOf()) { it.source == USER })
    }

    fun categoryOrder(scope: String): List<String> = catStore(scope).read()

    @Synchronized
    fun saveCategoryOrder(order: List<String>, scope: String) {
        val existing = itemStore(scope).read().map { cat(it) }.toSet()
        catStore(scope).write(order.filterTo(mutableListOf()) { it in existing })
    }

    @Synchronized
    fun renameCategory(oldName: String, newName: String, scope: String) {
        val target = newName.trim()
        if (target.isEmpty() || target == oldName) return
        var changed = false
        itemStore(scope).update { list ->
            list.map {
                if (cat(it) == oldName) { changed = true; it.category = target }
                it
            }.toMutableList()
        }
        if (!changed) return
        catStore(scope).update { order -> order.map { if (it == oldName) target else it }.distinct().toMutableList() }
    }

    @Synchronized
    fun import(list: List<T>) {
        for (item in list) {
            itemStore(item.source).update { current ->
                val idx = current.indexOfFirst { it.id == item.id }
                if (idx >= 0) current[idx] = item else current.add(item)
                current
            }
        }
        syncCategories(WORKSPACE)
        syncCategories(USER)
    }

    private fun syncCategories(scope: String) {
        val existing = itemStore(scope).read().map { cat(it) }.toSet()
        catStore(scope).update { order -> order.filterTo(mutableListOf()) { it in existing } }
    }

    companion object {
        const val WORKSPACE = "workspace"
        const val USER = "user"

        inline fun <reified T : Item> create(
            workspaceDir: Path, userDir: Path, dataFile: String, categoryFile: String, noinline copy: (T, String) -> T,
        ) = ItemService(
            JsonStore.list<T>(workspaceDir.resolve(dataFile)) to JsonStore.list<T>(userDir.resolve(dataFile)),
            JsonStore.list<String>(workspaceDir.resolve(categoryFile)) to JsonStore.list<String>(userDir.resolve(categoryFile)),
            copy,
        )
    }
}
