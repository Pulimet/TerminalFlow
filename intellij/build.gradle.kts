import org.jetbrains.intellij.platform.gradle.TestFrameworkType

plugins {
    id("java")
    id("org.jetbrains.kotlin.jvm") version "2.5.0"
    id("org.jetbrains.intellij.platform") version "2.20.1"
}

group = "dev.terminalflow"
version = providers.gradleProperty("pluginVersion").get()

repositories {
    mavenCentral()
    intellijPlatform { defaultRepositories() }
}

dependencies {
    intellijPlatform {
        // -PlocalIde=/path/to/IDE.app builds against an installed IDE instead of downloading one
        val localIde = providers.gradleProperty("localIde")
        if (localIde.isPresent) local(localIde.get()) else intellijIdeaCommunity(providers.gradleProperty("platformVersion"))
        bundledPlugin("org.jetbrains.plugins.terminal")
        // JCEF is a separate bundled plugin from 2026.x onwards
        if (localIde.isPresent) bundledPlugin("com.intellij.modules.jcef")
        testFramework(TestFrameworkType.Platform)
    }
    testImplementation("junit:junit:4.13.2")
}

kotlin {
    jvmToolchain(21)
}

intellijPlatform {
    pluginConfiguration {
        version = providers.gradleProperty("pluginVersion")
        ideaVersion {
            sinceBuild = providers.gradleProperty("sinceBuild")
            untilBuild = provider { null }
        }
    }
    signing {
        certificateChain = providers.environmentVariable("CERTIFICATE_CHAIN")
        privateKey = providers.environmentVariable("PRIVATE_KEY")
        password = providers.environmentVariable("PRIVATE_KEY_PASSWORD")
    }
    publishing {
        token = providers.environmentVariable("PUBLISH_TOKEN")
    }
}

// The tool window UI is the same React app as the VS Code extension, built from the repository root.
val buildWebview by tasks.registering(Exec::class) {
    workingDir = rootDir.parentFile
    commandLine("npm", "run", "build:intellij-webview")
    inputs.dir(rootDir.parentFile.resolve("src"))
    inputs.file(rootDir.parentFile.resolve("package.json"))
    outputs.dir(layout.projectDirectory.dir("src/main/resources/webview"))
}

tasks {
    processResources { dependsOn(buildWebview) }
}
