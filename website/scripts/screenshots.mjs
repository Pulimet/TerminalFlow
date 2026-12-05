// Captures documentation screenshots from a real VS Code window running the extension.
// Usage: npm run screenshots (from website/). Uses the installed VS Code when found.
// Optional env: VSCODE_PATH (binary), VSCODE_VERSION (download this version), SHOTS (comma list), THEMES (dark,light).
import { _electron as electron } from 'playwright';
import { downloadAndUnzipVSCode } from '@vscode/test-electron';
import sharp from 'sharp';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const extensionRoot = path.resolve(here, '../..');
const outRoot = path.resolve(here, '../public/screenshots');
const WIDTH = 1280;
const HEIGHT = 800;
const SIDEBAR = 430;
const THEMES = { dark: 'Default Dark Modern', light: 'Default Light Modern' };
const only = process.env.SHOTS?.split(',');
const themes = (process.env.THEMES ?? 'dark,light').split(',');
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- Placeholder workspace ----------

const commands = [
    { id: 'build', title: 'Build app', category: 'Build', command: 'npm run build', description: 'Production bundle in dist/', tags: ['build'] },
    { id: 'dev', title: 'Start dev server', category: 'Build', command: 'npm run dev -- --port ${port:text:3000}', description: 'Hot reload on localhost', tags: ['dev'], runInNewTerminal: true },
    { id: 'test', title: 'Run tests', category: 'Quality', command: 'npm test', description: 'Unit tests', tags: ['test', 'ci'] },
    { id: 'lint', title: 'Lint', category: 'Quality', command: 'npm run lint', tags: ['ci'] },
    { id: 'checkout', title: 'Checkout branch', category: 'Git', command: 'git checkout ${branch:branch}', tags: ['git'] },
    { id: 'commit', title: 'Commit all', category: 'Git', command: 'git commit -am ${msg:text:Update docs}', tags: ['git'] },
    { id: 'deploy', title: 'Deploy', category: 'Release', command: './scripts/deploy.sh --env ${env:choice:staging|production}', description: 'Ship the current build', tags: ['deploy'], dangerous: true },
    { id: 'logs', title: 'Tail API logs', category: 'Release', command: 'docker compose logs -f api', runInNewTerminal: true, cwd: 'services', env: { LOG_LEVEL: 'debug' } }
];
const flows = [
    { id: 'ci', title: 'CI check', category: 'Quality', description: 'Lint, test and build like CI', sequence: ['__echo:Running CI checks', 'lint', 'test', 'build'], continueOnError: true, tags: ['ci'] },
    { id: 'release', title: 'Release', category: 'Release', description: 'Test, build and deploy to staging', sequence: ['test', 'build', '__confirm:Deploy to staging?', 'deploy'], tags: ['deploy'] },
    { id: 'fresh', title: 'Fresh start', category: 'Maintenance', description: 'Clean, rebuild and test', sequence: ['__echo:Cleaning build output', '__cmd:rm -rf dist', '__sleep:6000', 'build', 'test'], retries: 2 }
];
const personal = [
    { id: 'ports', title: 'Who is on port', category: 'Network', command: 'lsof -i :${port:text:3000}', tags: ['debug'] },
    { id: 'disk', title: 'Disk usage', category: 'System', command: 'du -sh * | sort -h' },
    { id: 'serve', title: 'Serve folder', category: 'Network', command: 'npx serve ${dir:file}' }
];
const pkg = {
    name: 'example-app', version: '1.0.0', private: true,
    scripts: {
        dev: 'echo "Dev server on http://localhost:3000"',
        build: 'echo "Bundling example-app..." && sleep 1 && echo "dist/app.js  42.1 kB" && echo "Build complete"',
        test: 'echo "Running 42 tests" && sleep 1 && echo "42 passing (1.2s)"',
        lint: 'echo "src/app.ts:12:7  warning  unused variable \'tmp\'" && echo "src/api.ts:3:1  error  missing return type" && exit 1',
        'db:seed': 'echo "Seeded 10 example users"'
    }
};

function writeJson(file, data) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data, null, 4) + '\n');
}

function createFixture() {
    const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tf-shots-')));
    const home = path.join(root, 'home');
    const ws = path.join(root, 'example-app');
    fs.mkdirSync(path.join(ws, 'src'), { recursive: true });
    fs.mkdirSync(path.join(ws, 'scripts'), { recursive: true });
    fs.mkdirSync(path.join(ws, 'services'), { recursive: true });
    writeJson(path.join(ws, 'package.json'), pkg);
    writeJson(path.join(ws, '.terminal/commands.json'), commands);
    writeJson(path.join(ws, '.terminal/flows.json'), flows);
    writeJson(path.join(ws, '.terminal/commandCategories.json'), ['Build', 'Quality', 'Git', 'Release']);
    writeJson(path.join(ws, '.terminal/flowCategories.json'), ['Quality', 'Release', 'Maintenance']);
    writeJson(path.join(home, '.terminal/commands.json'), personal.map(c => ({ ...c, description: '' })));
    writeJson(path.join(home, '.terminal/flows.json'), []);
    fs.writeFileSync(path.join(ws, 'Makefile'), 'setup:\n\tnpm install\n\nclean:\n\trm -rf dist\n\nrelease: clean\n\tnpm run build\n');
    fs.writeFileSync(path.join(ws, 'docker-compose.yml'), 'services:\n  api:\n    image: example/api:latest\n  db:\n    image: postgres:16\n');
    fs.writeFileSync(path.join(ws, 'scripts/deploy.sh'), '#!/bin/sh\necho "Deploying example-app to $2"\n');
    fs.chmodSync(path.join(ws, 'scripts/deploy.sh'), 0o755);
    fs.writeFileSync(path.join(ws, 'src/app.ts'), 'export const greet = (name: string) => `Hello, ${name}!`;\n');
    fs.writeFileSync(path.join(ws, 'README.md'), '# example-app\n\nPlaceholder project used for Terminal Flow screenshots.\n');
    fs.writeFileSync(path.join(home, '.zshrc'), "PROMPT='%F{cyan}example-app%f $ '\nunsetopt BEEP\n");
    fs.writeFileSync(path.join(home, '.bashrc'), "PS1='example-app $ '\n");
    const git = (...args) => execFileSync('git', ['-c', 'user.name=Example Dev', '-c', 'user.email=dev@example.com', ...args], { cwd: ws, env: { ...process.env, HOME: home }, stdio: 'ignore' });
    git('init', '-q', '-b', 'main');
    git('add', '-A');
    git('commit', '-q', '-m', 'Initial commit');
    git('branch', 'feature/login');
    git('branch', 'fix/typo');

    const user = path.join(root, 'user-data');
    writeJson(path.join(user, 'User/settings.json'), {
        'workbench.startupEditor': 'none',
        'workbench.tips.enabled': false,
        'workbench.enableExperiments': false,
        'workbench.secondarySideBar.defaultVisibility': 'hidden',
        'workbench.layoutControl.enabled': false,
        'workbench.editor.empty.hint': 'hidden',
        'window.commandCenter': true,
        'window.dialogStyle': 'custom',
        'window.menuStyle': 'custom',
        'window.restoreWindows': 'none',
        'chat.disableAIFeatures': true,
        'chat.commandCenter.enabled': false,
        'update.mode': 'none',
        'telemetry.telemetryLevel': 'off',
        'extensions.ignoreRecommendations': true,
        'extensions.autoCheckUpdates': false,
        'security.workspace.trust.enabled': false,
        'editor.minimap.enabled': false,
        'editor.fontSize': 13,
        'git.openRepositoryInParentFolders': 'never',
        'terminal.integrated.defaultProfile.osx': 'zsh',
        'terminal.integrated.defaultProfile.linux': 'bash',
        'terminal.integrated.fontSize': 12,
        'terminal.integrated.env.osx': { npm_config_update_notifier: 'false', npm_config_fund: 'false' },
        'terminal.integrated.env.linux': { npm_config_update_notifier: 'false', npm_config_fund: 'false' },
        'terminalFlow.notifyOnCompletion': 'off'
    });
    return { root, home, ws, user, ext: path.join(root, 'extensions') };
}

// ---------- VS Code driving helpers ----------

async function launch(executablePath, fx, theme) {
    const settingsFile = path.join(fx.user, 'User/settings.json');
    writeJson(settingsFile, { ...JSON.parse(fs.readFileSync(settingsFile, 'utf8')), 'workbench.colorTheme': THEMES[theme] });
    const env = { PATH: process.env.PATH, HOME: fx.home, TMPDIR: os.tmpdir(), LANG: 'en_US.UTF-8', SHELL: '/bin/zsh', USER: 'dev', VSCODE_SKIP_PRELAUNCH: '1' };
    const app = await electron.launch({
        executablePath, env,
        args: [fx.ws, `--extensionDevelopmentPath=${extensionRoot}`, `--user-data-dir=${fx.user}`, `--extensions-dir=${fx.ext}`,
            '--password-store=basic', '--disable-workspace-trust', '--skip-welcome', '--skip-release-notes', '--disable-telemetry',
            '--disable-updates', '--new-window', '--force-device-scale-factor=2']
    });
    const page = await app.firstWindow();
    await page.waitForSelector('.monaco-workbench', { timeout: 60000 });
    await app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows().forEach(win => { win.setBounds({ x: 0, y: 0, width: w, height: h }); win.focus(); }), [WIDTH, HEIGHT]);
    await sleep(3000);
    return { app, page };
}

async function palette(page, label) {
    await page.keyboard.press('F1');
    await page.waitForSelector('.quick-input-widget .input', { state: 'visible' });
    await page.keyboard.type(label);
    await sleep(500);
    await page.keyboard.press('Enter');
    await sleep(500);
}

async function webview(page) {
    for (let i = 0; i < 60; i++) {
        for (const f of page.frames()) {
            try { if (await f.locator('.tf-app .tf-tab').count()) return f; } catch { /* frame detached */ }
        }
        await sleep(500);
    }
    throw new Error('Terminal Flow webview not found');
}

async function setSidebarWidth(page, width) {
    const box = await page.locator('.part.sidebar').boundingBox();
    const x = box.x + box.width;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 20, y, { steps: 2 });
    await page.mouse.move(box.x + width, y, { steps: 5 });
    await page.mouse.up();
    await sleep(400);
}

async function clearNotifications(page) {
    await palette(page, 'Notifications: Clear All Notifications');
}

const row = (f, id) => f.locator(`[data-row="${id}"]`).first();
const tab = (f, name) => f.getByRole('tab', { name: new RegExp(name) }).click();
const button = (f, label) => f.locator(`button[aria-label="${label}"]`).first();

async function capture(page, theme, name) {
    if (only && !only.includes(name)) return;
    await sleep(700);
    // VS Code always prefixes the title of a development window; hide that label.
    await page.evaluate(() => {
        const walker = document.createTreeWalker(document.querySelector('.part.titlebar') ?? document.body, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) n.nodeValue = n.nodeValue.replace('[Extension Development Host] ', '');
    });
    const png = await page.screenshot({ animations: 'disabled', caret: 'hide' });
    const dir = path.join(outRoot, theme);
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${name}.webp`);
    await sharp(png).webp({ quality: 82, effort: 6 }).toFile(file);
    const { width, height } = await sharp(file).metadata();
    console.log(`  ${theme}/${name}.webp ${width}x${height} ${(fs.statSync(file).size / 1024).toFixed(0)} kB`);
}

async function hoverRow(f, id) {
    await row(f, id).scrollIntoViewIfNeeded();
    await row(f, id).hover();
    await sleep(300);
}

// ---------- Scenario ----------

async function run(executablePath, theme) {
    const fx = createFixture();
    console.log(`${theme}: workspace ${fx.ws}`);
    const { app, page } = await launch(executablePath, fx, theme);
    try {
        await page.locator('.activitybar [aria-label^="Terminal Flow"]').first().click();
        let f = await webview(page);
        await setSidebarWidth(page, SIDEBAR);
        f = await webview(page);

        // Seed run status and history.
        await button(row(f, 'build'), 'Pin to top').evaluate(el => el.click());
        for (const id of ['test', 'lint', 'build']) {
            await button(row(f, id), 'Run (Enter)').evaluate(el => el.click());
            await sleep(id === 'test' ? 5000 : 3500);
        }
        await page.keyboard.press('Meta+P');
        await page.keyboard.type('.terminal/commands.json');
        await sleep(700);
        await page.keyboard.press('Enter');
        await sleep(1200);
        await clearNotifications(page);
        await capture(page, theme, 'overview');

        await row(f, 'deploy').scrollIntoViewIfNeeded();
        await capture(page, theme, 'variables');

        await f.locator('input[aria-label="Search"]').fill('#ci');
        await capture(page, theme, 'search');
        await f.locator('input[aria-label="Search"]').fill('');

        await f.locator('.tf-cat__toggle', { hasText: 'Detected in project' }).scrollIntoViewIfNeeded();
        await capture(page, theme, 'detected');

        await f.getByRole('radio', { name: 'Personal' }).click();
        await capture(page, theme, 'personal');
        await f.getByRole('radio', { name: 'Workspace' }).click();

        await button(f, 'Unlock to edit').click();
        await f.locator('.tf-scroll').evaluate(el => el.scrollTo(0, 0));
        await hoverRow(f, 'test');
        await capture(page, theme, 'unlocked');

        await row(f, 'test').click({ button: 'right' });
        await page.waitForSelector('.context-view .monaco-menu', { timeout: 5000 }).catch(() => {});
        await capture(page, theme, 'context-menu');
        await page.keyboard.press('Escape');

        await hoverRow(f, 'deploy');
        await button(row(f, 'deploy'), 'Edit (F2)').click();
        await sleep(400);
        await f.locator('#cmd-title').evaluate(el => el.blur());
        await capture(page, theme, 'command-form');
        await f.getByRole('button', { name: 'Cancel' }).click();

        await tab(f, 'Flows');
        await button(row(f, 'ci'), 'Run flow (Enter)').evaluate(el => el.click());
        await sleep(9000);
        await row(f, 'ci').locator('.tf-row__steps-toggle').click();
        await capture(page, theme, 'flows');

        await hoverRow(f, 'release');
        await button(row(f, 'release'), 'Edit (F2)').click();
        await sleep(400);
        await f.locator('#flow-title').evaluate(el => el.blur());
        await capture(page, theme, 'flow-form');
        await f.getByRole('button', { name: 'Cancel' }).click();

        await hoverRow(f, 'ci');
        await button(row(f, 'ci'), 'Export as script, Markdown or GitHub Actions').click();
        await page.waitForSelector('.quick-input-widget', { state: 'visible' });
        await capture(page, theme, 'export-flow');
        await page.keyboard.press('Escape');

        await button(row(f, 'fresh'), 'Run flow (Enter)').evaluate(el => el.click());
        await sleep(2500);
        const toggle = row(f, 'fresh').locator('.tf-row__steps-toggle');
        if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
        await capture(page, theme, 'flow-running');
        await sleep(9000);

        await tab(f, 'History');
        await capture(page, theme, 'history');

        await tab(f, 'Commands');
        await button(f, 'Lock editing').click();
        await button(row(f, 'deploy'), 'Run (Enter)').evaluate(el => el.click());
        await page.waitForSelector('.monaco-dialog-box', { timeout: 5000 }).catch(() => {});
        await capture(page, theme, 'confirm');
        await page.keyboard.press('Escape');
        await sleep(400);

        await palette(page, 'Terminal Flow: Search and Run');
        await page.waitForSelector('.quick-input-widget', { state: 'visible' });
        await capture(page, theme, 'search-and-run');
        await page.keyboard.press('Escape');

        await f.locator('.tf-scroll').evaluate(el => el.scrollTo(0, 0));
        await setSidebarWidth(page, 250);
        await capture(page, theme, 'narrow');
    } finally {
        await app.close();
        try { fs.rmSync(fx.root, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 }); } catch { console.warn(`  could not remove ${fx.root}`); }
    }
}

// Prefer VSCODE_PATH, then a locally installed VS Code, and download one only as a fallback.
const installed = [
    '/Applications/Visual Studio Code.app/Contents/MacOS/Code',
    '/Applications/Visual Studio Code.app/Contents/MacOS/Electron',
    '/usr/share/code/code'
].find(p => fs.existsSync(p));
const executablePath = process.env.VSCODE_PATH || (!process.env.VSCODE_VERSION && installed) || await downloadAndUnzipVSCode(process.env.VSCODE_VERSION ?? 'stable');
console.log(`Using VS Code at ${executablePath}`);
for (const theme of themes) await run(executablePath, theme);
console.log(`Screenshots written to ${path.relative(process.cwd(), outRoot)}`);
