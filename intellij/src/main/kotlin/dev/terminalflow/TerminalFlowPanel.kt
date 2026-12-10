package dev.terminalflow

import com.google.gson.JsonObject
import com.google.gson.JsonParser
import com.intellij.ide.ui.LafManagerListener
import com.intellij.openapi.Disposable
import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.editor.colors.EditorColorsManager
import com.intellij.openapi.util.Disposer
import com.intellij.ui.JBColor
import com.intellij.ui.components.JBLabel
import com.intellij.ui.jcef.JBCefApp
import com.intellij.ui.jcef.JBCefBrowser
import com.intellij.ui.jcef.JBCefBrowserBase
import com.intellij.ui.jcef.JBCefJSQuery
import com.intellij.util.ui.JBUI
import com.intellij.util.ui.UIUtil
import java.awt.BorderLayout
import java.awt.Color
import javax.swing.JPanel
import javax.swing.UIManager

/** Hosts the shared React UI in an embedded browser and bridges it to the plugin. */
class TerminalFlowPanel(private val service: TerminalFlowService, parent: Disposable) : JPanel(BorderLayout()), Disposable {
    private var browser: JBCefBrowser? = null
    private var query: JBCefJSQuery? = null
    private val handler = MessageHandler(service) { post(it) }
    @Volatile private var disposed = false
    @Volatile private var pageLoaded = false

    init {
        Disposer.register(parent, this)
        if (!JBCefApp.isSupported()) {
            add(JBLabel("Terminal Flow needs the embedded browser (JCEF), which this IDE runtime does not support."), BorderLayout.NORTH)
        } else {
            setup()
        }
    }

    private fun setup() {
        val log = com.intellij.openapi.diagnostic.Logger.getInstance(TerminalFlowPanel::class.java)
        val b = JBCefBrowser()
        browser = b
        Disposer.register(this, b)
        val q = JBCefJSQuery.create(b as JBCefBrowserBase)
        query = q
        q.addHandler { raw ->
            log.warn("webview message from page: ${raw.take(80)}")
            val message = try { JsonParser.parseString(raw).asJsonObject } catch (_: Exception) { null }
            if (message != null) ApplicationManager.getApplication().executeOnPooledThread { dispatch(message) }
            null
        }
        b.jbCefClient.addDisplayHandler(object : org.cef.handler.CefDisplayHandlerAdapter() {
            override fun onConsoleMessage(browser: org.cef.browser.CefBrowser?, level: org.cef.CefSettings.LogSeverity?, message: String?, source: String?, line: Int): Boolean {
                log.warn("webview console [$level] $message ($source:$line)")
                return false
            }
        }, b.cefBrowser)
        b.jbCefClient.addLoadHandler(object : org.cef.handler.CefLoadHandlerAdapter() {
            override fun onLoadEnd(browser: org.cef.browser.CefBrowser?, frame: org.cef.browser.CefFrame?, httpStatusCode: Int) {
                log.warn("webview load end status=$httpStatusCode main=${frame?.isMain} url=${browser?.url?.take(60)}")
            }
            override fun onLoadError(browser: org.cef.browser.CefBrowser?, frame: org.cef.browser.CefFrame?, errorCode: org.cef.handler.CefLoadHandler.ErrorCode?, errorText: String?, failedUrl: String?) {
                log.warn("webview load error $errorCode $errorText $failedUrl")
            }
        }, b.cefBrowser)
        add(b.component, BorderLayout.CENTER)
        // Loading before the native browser is attached to a visible window is silently dropped.
        b.component.addHierarchyListener { e ->
            if (e.changeFlags and java.awt.event.HierarchyEvent.SHOWING_CHANGED.toLong() != 0L && b.component.isShowing) {
                log.warn("webview component showing, size=${b.component.size}")
            }
        }
        b.component.addComponentListener(object : java.awt.event.ComponentAdapter() {
            override fun componentResized(e: java.awt.event.ComponentEvent?) {
                log.warn("webview resized ${b.component.size} showing=${b.component.isShowing} loading=${b.cefBrowser.isLoading}")
                if (!pageLoaded && b.component.isShowing && b.component.width > 0 && b.component.height > 0) {
                    pageLoaded = true
                    javax.swing.SwingUtilities.invokeLater { loadPage() }
                }
            }
        })

        service.data.onChange { push() }
        service.tracker.onChange { pushRunState() }
        ApplicationManager.getApplication().messageBus.connect(this)
            .subscribe(LafManagerListener.TOPIC, LafManagerListener { loadPage() })
    }

    private fun dispatch(message: JsonObject) {
        try {
            handler.handle(message)
        } catch (e: Exception) {
            com.intellij.openapi.diagnostic.Logger.getInstance(TerminalFlowPanel::class.java).warn("Failed to handle webview message", e)
        }
        if (message.get("type")?.asString == "refresh") pushRunState()
    }

    private fun loadPage() {
        val b = browser ?: return
        val q = query ?: return
        val html = buildHtml(q.inject("JSON.stringify(message)"))
        com.intellij.openapi.diagnostic.Logger.getInstance(TerminalFlowPanel::class.java).warn("webview loading html, ${html.length} chars")
        b.loadHTML(html)
    }

    fun post(message: JsonObject) {
        if (disposed) return
        val b = browser ?: return
        b.cefBrowser.executeJavaScript("window.dispatchEvent(new MessageEvent('message', { data: $message }));", b.cefBrowser.url, 0)
    }

    private fun push() = ApplicationManager.getApplication().executeOnPooledThread { post(handler.dataMessage()); post(handler.runStateMessage()) }
    private fun pushRunState() { if (!disposed) post(handler.runStateMessage()) }

    /** Sends a toolbar action (`add`, `import`, `export`, `collapseAll`, `focusSearch`) to the webview. */
    fun hostAction(action: String) = post(JsonObject().apply { addProperty("type", "hostAction"); addProperty("action", action) })

    private fun resource(name: String): String =
        TerminalFlowPanel::class.java.getResourceAsStream("/webview/$name")?.bufferedReader()?.readText().orEmpty()

    private fun buildHtml(postMessageCall: String): String {
        val js = resource("webview.js").replace("</script", "<\\/script")
        val css = resource("webview.css").replace("</style", "<\\/style")
        return """<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>Terminal Flow</title>
<style>${themeCss()}</style><style>$css</style>
<script>
(function () {
  var state;
  window.terminalFlowHost = {
    kind: "intellij",
    postMessage: function (message) { $postMessageCall },
    getState: function () { return state; },
    setState: function (s) { state = s; }
  };
})();
</script></head>
<body><div id="root"></div><script>$js</script></body></html>"""
    }

    override fun dispose() { disposed = true; query?.let { Disposer.dispose(it) } }

    private fun hex(c: Color?, fallback: Color = JBColor.GRAY): String {
        val v = c ?: fallback
        return if (v.alpha == 255) "#%06x".format(v.rgb and 0xFFFFFF) else "rgba(${v.red},${v.green},${v.blue},${"%.2f".format(v.alpha / 255.0)})"
    }

    /** Maps the IDE theme onto the `--vscode-*` variables the shared stylesheet reads. */
    private fun themeCss(): String {
        val label = UIUtil.getLabelFont()
        val scheme = EditorColorsManager.getInstance().globalScheme
        val panel = UIUtil.getPanelBackground()
        val fg = UIUtil.getLabelForeground()
        val accent = JBUI.CurrentTheme.Button.defaultButtonColorStart()
        val border = JBColor.border()
        val btnBg = UIManager.getColor("Button.background") ?: panel
        val vars = linkedMapOf(
            "foreground" to hex(fg), "descriptionForeground" to hex(UIUtil.getContextHelpForeground()),
            "editor-background" to hex(panel), "sideBar-background" to hex(panel), "editorWidget-background" to hex(panel),
            "input-background" to hex(UIUtil.getTextFieldBackground()), "input-foreground" to hex(fg),
            "input-border" to hex(border), "input-placeholderForeground" to hex(UIUtil.getInactiveTextColor()),
            "widget-border" to hex(border), "panel-border" to hex(border), "checkbox-border" to hex(border),
            "checkbox-background" to hex(UIUtil.getTextFieldBackground()), "button-border" to hex(border),
            "button-background" to hex(accent), "button-hoverBackground" to hex(JBUI.CurrentTheme.Button.defaultButtonColorEnd()),
            "button-foreground" to hex(UIManager.getColor("Button.default.foreground"), JBColor.WHITE),
            "button-secondaryBackground" to hex(btnBg), "button-secondaryHoverBackground" to hex(UIUtil.getListBackground(true, false)),
            "button-secondaryForeground" to hex(fg),
            "focusBorder" to hex(JBUI.CurrentTheme.Focus.focusColor()), "panelTitle-activeBorder" to hex(accent),
            "list-hoverBackground" to hex(JBUI.CurrentTheme.List.Hover.background(true)),
            "list-focusBackground" to hex(UIUtil.getListSelectionBackground(false)),
            "list-activeSelectionBackground" to hex(UIUtil.getListSelectionBackground(true)),
            "list-activeSelectionForeground" to hex(UIUtil.getListSelectionForeground(true)),
            "toolbar-hoverBackground" to hex(JBUI.CurrentTheme.List.Hover.background(true)),
            "toolbar-activeBackground" to hex(UIUtil.getListSelectionBackground(false)),
            "badge-background" to hex(accent), "badge-foreground" to hex(JBColor.WHITE),
            "textLink-foreground" to hex(JBUI.CurrentTheme.Link.Foreground.ENABLED),
            "textCodeBlock-background" to hex(UIUtil.getTextFieldBackground()),
            "errorForeground" to hex(JBColor.RED), "inputValidation-errorBorder" to hex(JBColor.RED),
            "editorWarning-foreground" to hex(JBColor.ORANGE),
            "testing-iconPassed" to hex(JBColor.GREEN), "terminal-ansiGreen" to hex(JBColor.GREEN),
            "widget-shadow" to "rgba(0,0,0,0.3)",
        )
        val declarations = vars.entries.joinToString("") { "--vscode-${it.key}:${it.value};" } +
            "--vscode-font-family:'${label.family}',system-ui,sans-serif;--vscode-font-size:${label.size}px;" +
            "--vscode-editor-font-family:'${scheme.editorFontName}',monospace;--vscode-editor-font-size:${scheme.editorFontSize}px;"
        return ":root{$declarations}html,body{margin:0;padding:0;color:var(--vscode-foreground);background:var(--vscode-sideBar-background);" +
            "font-family:var(--vscode-font-family);font-size:var(--vscode-font-size);}"
    }
}
