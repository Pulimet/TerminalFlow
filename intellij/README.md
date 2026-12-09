# Terminal Flow for IntelliJ IDEA

IntelliJ port of the Terminal Flow VS Code extension. It reads and writes the same `.terminal` JSON files, so projects work in both IDEs. The UI is the shared React webview, hosted in JCEF.

Version 0.1.0, the first release, is published on the [JetBrains Marketplace](https://plugins.jetbrains.com/plugin/37166-terminal-flow). Install it from **Settings > Plugins > Marketplace** by searching for "Terminal Flow".

## Build

```sh
npm ci                      # repo root, once
cd intellij
./gradlew test buildPlugin  # builds the webview via npm, then the plugin zip in build/distributions
./gradlew runIde            # sandbox IDE
```

To build against an installed IDE instead of downloading one: `-PlocalIde="/path/to/IntelliJ IDEA.app"`.

## Release

Push a tag `intellij-vX.Y.Z`. The workflow needs the secrets `CERTIFICATE_CHAIN`, `PRIVATE_KEY`, `PRIVATE_KEY_PASSWORD` and `PUBLISH_TOKEN`.

## Known limitations compared with VS Code

- No exit codes: IDE terminal runs finish with status `unknown`.
- No command detection from package.json and similar files.
- No status bar widget and no chat participant.
- No per-command approval; only the IDE project trust check applies.
- Run history is not persisted.
