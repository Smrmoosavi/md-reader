'use strict';

// MD Reader for VS Code: a preview page that respects the direction of the document, plus a
// bridge that hands the current file to the MD Reader desktop app. The Markdown itself is
// rendered by the editor's own Markdown extension, so no renderer is bundled and the preview
// always matches what VS Code already understands.

const fs = require('fs');
const https = require('https');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const vscode = require('vscode');

const MARKDOWN_EXTENSION_ID = 'vscode.markdown-language-features';
const RELEASES_URL = 'https://github.com/Smrmoosavi/md-reader/releases';
const LATEST_RELEASE_URL = 'https://api.github.com/repos/Smrmoosavi/md-reader/releases/latest';
const DIRECTIONS = ['auto', 'rtl', 'ltr'];
const UPDATE_DELAY = 350;
let extensionContext;

let preview;

function activate(context) {
    preview = new Preview(context);
    extensionContext = context;

    context.subscriptions.push(
        vscode.commands.registerCommand('mdreader.preview', () => preview.show(markdownDocument())),
        vscode.commands.registerCommand('mdreader.openInApp', () => openInApp(markdownDocument())),
        vscode.commands.registerCommand('mdreader.cycleDirection', () => preview.cycleDirection()),
        vscode.commands.registerCommand('mdreader.showVersion', () => showVersion()),
        vscode.workspace.onDidChangeTextDocument((event) => preview.textChanged(event.document)),
        vscode.workspace.onDidCloseTextDocument((document) => preview.documentClosed(document)),
        vscode.workspace.onDidChangeConfiguration((event) => {
            if (event.affectsConfiguration('mdreader')) {
                preview.settingsChanged();
            }
        })
    );
}

function deactivate() {
    preview?.dispose();
    preview = undefined;
}

/** The document the commands act on: the active editor, when it holds Markdown. */
function markdownDocument() {
    const editor = vscode.window.activeTextEditor;

    if (!editor || editor.document.languageId !== 'markdown') {
        vscode.window.showInformationMessage('MD Reader: فایل Markdown فعالی باز نیست.');
        return undefined;
    }

    return editor.document;
}

/** Expands %VAR% on Windows and a leading ~ so the setting accepts the paths the docs show. */
function expandPath(value) {
    let result = value;

    if (process.platform === 'win32') {
        result = result.replace(/%([^%]+)%/g, (match, name) => process.env[name] ?? match);
    }

    if (result === '~' || result.startsWith('~/') || result.startsWith('~\\')) {
        result = path.join(os.homedir(), result.slice(1));
    }

    return result;
}

/** Install locations the packages use, searched when mdreader.executablePath is empty. */
function defaultExecutables() {
    const home = os.homedir();

    if (process.platform === 'win32') {
        const local = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
        const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
        const programFilesX86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';

        return [
            path.join(local, 'Programs', 'MdReader', 'MdReader.exe'),
            path.join(programFiles, 'MdReader', 'MdReader.exe'),
            path.join(programFilesX86, 'MdReader', 'MdReader.exe'),
        ];
    }

    if (process.platform === 'darwin') {
        return [
            '/Applications/MdReader.app/Contents/MacOS/MdReader',
            path.join(home, 'Applications', 'MdReader.app', 'Contents', 'MacOS', 'MdReader'),
        ];
    }

    return [
        '/opt/mdreader/MdReader',
        '/usr/bin/mdreader',
        path.join(home, '.local', 'bin', 'MdReader'),
    ];
}

/** Hands the file to the desktop app. The setting wins; otherwise the default install path is used. */
function openInApp(document) {
    if (!document) {
        return;
    }

    if (document.uri.scheme !== 'file') {
        vscode.window.showInformationMessage('MD Reader: فقط فایل‌های ذخیره‌شده روی دیسک در برنامه باز می‌شوند.');
        return;
    }

    const configured = String(vscode.workspace.getConfiguration('mdreader').get('executablePath', '') || '').trim();
    let executable;

    if (configured) {
        executable = expandPath(configured);

        if (!fs.existsSync(executable)) {
            vscode.window.showErrorMessage(`MD Reader: فایل اجرایی پیدا نشد: ${executable}`);
            return;
        }
    } else {
        executable = defaultExecutables().find((candidate) => fs.existsSync(candidate));

        if (!executable) {
            vscode.window.showWarningMessage(
                'MD Reader: برنامه در مسیر پیش‌فرض نصب پیدا نشد. آن را نصب کنید یا مسیر «mdreader.executablePath» را در تنظیمات بگذارید.');
            return;
        }
    }

    try {
        const child = spawn(executable, [document.uri.fsPath], { detached: true, stdio: 'ignore' });
        child.on('error', (error) => vscode.window.showErrorMessage(`MD Reader: ${error.message}`));
        child.unref();
    } catch (error) {
        vscode.window.showErrorMessage(`MD Reader: ${error.message}`);
    }
}

/** Fetches the newest GitHub release so the version command can compare the extension with it. */
function fetchLatestRelease() {
    return new Promise((resolve, reject) => {
        const request = https.get(LATEST_RELEASE_URL, {
            headers: { 'User-Agent': 'mdreader-vscode', Accept: 'application/vnd.github+json' },
            timeout: 6000,
        }, (response) => {
            if (response.statusCode !== 200) {
                response.resume();
                reject(new Error(`HTTP ${response.statusCode}`));
                return;
            }

            let body = '';
            response.setEncoding('utf8');
            response.on('data', (chunk) => { body += chunk; });
            response.on('end', () => {
                try {
                    resolve(JSON.parse(body));
                } catch (error) {
                    reject(error);
                }
            });
        });

        request.on('timeout', () => request.destroy(new Error('timeout')));
        request.on('error', reject);
    });
}

/** Compares dotted versions like 0.10.0 and 0.2.1; missing parts count as zero. */
function compareVersions(a, b) {
    const left = String(a).split('.').map((part) => parseInt(part, 10) || 0);
    const right = String(b).split('.').map((part) => parseInt(part, 10) || 0);

    for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
        const difference = (left[index] || 0) - (right[index] || 0);

        if (difference !== 0) {
            return difference > 0 ? 1 : -1;
        }
    }

    return 0;
}

/** Shows the installed version and points to the release page when a newer .vsix exists. */
async function showVersion() {
    const current = extensionContext?.extension?.packageJSON?.version ?? '?';
    let release;

    try {
        release = await fetchLatestRelease();
    } catch {
        const choice = await vscode.window.showInformationMessage(
            `MD Reader: نسخهٔ نصب‌شدهٔ افزونه ${current} است. بررسی به‌روزرسانی ممکن نشد؛ اتصال به GitHub برقرار نشد.`,
            'باز کردن صفحهٔ ریلیزها');

        if (choice) {
            vscode.env.openExternal(vscode.Uri.parse(RELEASES_URL));
        }

        return;
    }

    const asset = (release.assets || []).find((item) => /^mdreader-.*\.vsix$/i.test(item.name));
    const latest = asset ? asset.name.replace(/^mdreader-/i, '').replace(/\.vsix$/i, '') : undefined;

    if (latest && compareVersions(latest, current) > 0) {
        const choice = await vscode.window.showInformationMessage(
            `MD Reader: نسخهٔ جدید افزونه ${latest} موجود است (نسخهٔ نصب‌شده: ${current}).`,
            'باز کردن صفحهٔ ریلیزها');

        if (choice) {
            vscode.env.openExternal(vscode.Uri.parse(release.html_url || RELEASES_URL));
        }

        return;
    }

    if (!latest) {
        vscode.window.showInformationMessage(
            `MD Reader: نسخهٔ نصب‌شدهٔ افزونه ${current} است. آخرین ریلیز فایل .vsix ندارد.`,
            'باز کردن صفحهٔ ریلیزها').then((choice) => {
            if (choice) {
                vscode.env.openExternal(vscode.Uri.parse(RELEASES_URL));
            }
        });
        return;
    }

    vscode.window.showInformationMessage(
        `MD Reader: افزونه به‌روز است (نسخهٔ ${current}، آخرین ریلیز ${latest}).`);
}

/** The renderer that ships with VS Code; the preview reuses it instead of bundling Markdown. */
function markdownApi() {
    const extension = vscode.extensions.getExtension(MARKDOWN_EXTENSION_ID);
    const api = extension && extension.exports;

    return api && typeof api.render === 'function' ? api : undefined;
}

/** Digits, brackets and punctuation count as Latin here, so a mostly English file stays LTR. */
function looksRtl(text) {
    const sample = text.slice(0, 4000);
    const rtl = (sample.match(/[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/g) || []).length;
    const latin = (sample.match(/[A-Za-z]/g) || []).length;

    return rtl > 0 && rtl >= latin * 0.3;
}

function escapeHtml(text) {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/** Relative images have to go through the webview origin, or the preview cannot show them. */
function rewriteImages(html, document, webview) {
    const folder = vscode.Uri.joinPath(document.uri, '..');

    return html.replace(/(<img\b[^>]*?\bsrc=")([^"]+)(")/gi, (match, start, source, end) => {
        if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(source)) {
            return match;
        }

        try {
            const target = vscode.Uri.joinPath(folder, decodeURIComponent(source));
            return start + webview.asWebviewUri(target).toString() + end;
        } catch {
            return match;
        }
    });
}

class Preview {
    constructor(context) {
        this.context = context;
        this.panel = undefined;
        this.document = undefined;
        this.direction = undefined;
        this.timer = undefined;
    }

    show(document) {
        if (!document) {
            return;
        }

        // A panel keeps the resource roots it was created with, so a file from another folder
        // gets its own panel rather than a page whose images silently fail to load.
        const sameFolder = this.panel && this.document &&
            vscode.Uri.joinPath(this.document.uri, '..').toString() === vscode.Uri.joinPath(document.uri, '..').toString();

        if (this.panel && !sameFolder) {
            this.dispose();
        }

        this.document = document;

        if (!this.panel) {
            this.panel = vscode.window.createWebviewPanel(
                'mdreader.preview',
                'MD Reader',
                vscode.ViewColumn.Beside,
                {
                    enableCommandUris: true,
                    retainContextWhenHidden: true,
                    localResourceRoots: this.resourceRoots(document),
                });

            const icon = vscode.Uri.joinPath(this.context.extensionUri, 'icon.png');
            this.panel.iconPath = { light: icon, dark: icon };
            this.panel.onDidDispose(() => this.dispose());
            this.panel.webview.html = this.html(this.panel.webview, document);
            return;
        }

        this.panel.reveal(this.panel.viewColumn, true);
        this.render();
    }

    /** Live updates while typing, without a rebuild for every keystroke. */
    textChanged(document) {
        if (!this.panel || !this.document || document.uri.toString() !== this.document.uri.toString()) {
            return;
        }

        this.document = document;

        if (this.timer) {
            clearTimeout(this.timer);
        }

        this.timer = setTimeout(() => {
            this.timer = undefined;
            this.render();
        }, UPDATE_DELAY);
    }

    documentClosed(document) {
        if (this.document && document.uri.toString() === this.document.uri.toString()) {
            this.dispose();
        }
    }

    settingsChanged() {
        this.direction = undefined;

        if (this.panel) {
            this.render();
        }
    }

    /** Auto, RTL, LTR, and back again. The chip in the page calls this through a command link. */
    cycleDirection() {
        if (!this.panel) {
            vscode.window.showInformationMessage('MD Reader: پیش‌نمایشی باز نیست. اول «MD Reader: Open Preview» را اجرا کنید.');
            return;
        }

        const current = this.preference();
        this.direction = DIRECTIONS[(DIRECTIONS.indexOf(current) + 1) % DIRECTIONS.length];
        this.render();
    }

    render() {
        if (!this.panel || !this.document) {
            return;
        }

        this.panel.title = `MD Reader — ${path.basename(this.document.fileName)}`;

        const text = this.document.getText();
        const api = markdownApi();
        const body = api
            ? rewriteImages(api.render(text), this.document, this.panel.webview)
            : `<p class="note">افزونهٔ Markdown داخلی VS Code در دسترس نیست، پس متن خام نشان داده می‌شود.</p><pre>${escapeHtml(text)}</pre>`;

        const direction = this.resolve(text);

        this.panel.webview.postMessage({
            type: 'update',
            html: body,
            dir: direction.resolved,
            lang: direction.resolved === 'rtl' ? 'fa' : 'en',
            label: direction.label,
        });
    }

    dispose() {
        if (this.timer) {
            clearTimeout(this.timer);
            this.timer = undefined;
        }

        const panel = this.panel;
        this.panel = undefined;
        this.document = undefined;

        if (panel) {
            panel.dispose();
        }
    }

    preference() {
        const configured = vscode.workspace.getConfiguration('mdreader').get('direction', 'auto');
        return this.direction ?? (DIRECTIONS.includes(configured) ? configured : 'auto');
    }

    resolve(text) {
        const preference = this.preference();
        const resolved = preference === 'auto' ? (looksRtl(text) ? 'rtl' : 'ltr') : preference;

        return {
            resolved,
            label: preference === 'auto' ? `Auto · ${resolved.toUpperCase()}` : resolved.toUpperCase(),
        };
    }

    resourceRoots(document) {
        const roots = [vscode.Uri.joinPath(document.uri, '..')];

        for (const folder of vscode.workspace.workspaceFolders ?? []) {
            roots.push(folder.uri);
        }

        return roots;
    }

    html(webview, document) {
        const nonce = Array.from({ length: 24 },
            () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
        const font = vscode.workspace.getConfiguration('mdreader').get('fontFamily', 'sans-serif');
        const text = document.getText();
        const api = markdownApi();
        const body = api
            ? rewriteImages(api.render(text), document, webview)
            : `<p class="note">افزونهٔ Markdown داخلی VS Code در دسترس نیست، پس متن خام نشان داده می‌شود.</p><pre>${escapeHtml(text)}</pre>`;
        const direction = this.resolve(text);

        return `<!DOCTYPE html>
<html lang="${direction.resolved === 'rtl' ? 'fa' : 'en'}" dir="${direction.resolved}">
<head>
<meta charset="UTF-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} https: data:; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(path.basename(document.fileName))}</title>
<style>${STYLES(font)}</style>
</head>
<body>
<header class="bar">
    <a class="chip" id="chip" href="command:mdreader.cycleDirection" title="تغییر جهت پیش‌نمایش">${direction.label}</a>
</header>
<main class="page" id="page">${body}</main>
<script nonce="${nonce}">${SCRIPT}</script>
</body>
</html>`;
    }
}

const STYLES = (font) => `
:root { color-scheme: light dark; }
html, body { min-height: 100%; }
body {
    margin: 0;
    background: var(--vscode-editor-background);
    color: var(--vscode-editor-foreground);
    font-family: ${font};
    font-size: 16px;
    line-height: 1.95;
    -webkit-font-smoothing: antialiased;
}
.bar {
    position: sticky;
    top: 0;
    z-index: 2;
    display: flex;
    justify-content: flex-end;
    padding: 8px 18px;
    background: var(--vscode-editor-background);
    border-bottom: 1px solid var(--vscode-panel-border, rgba(128, 128, 128, 0.25));
}
.chip {
    font: 600 11px/1 var(--vscode-editor-font-family);
    letter-spacing: 0.08em;
    padding: 6px 11px;
    border-radius: 999px;
    text-decoration: none;
    color: var(--vscode-textLink-foreground);
    background: color-mix(in srgb, var(--vscode-textLink-foreground) 12%, transparent);
    border: 1px solid color-mix(in srgb, var(--vscode-textLink-foreground) 35%, transparent);
}
.chip:hover { background: color-mix(in srgb, var(--vscode-textLink-foreground) 22%, transparent); }
.page { max-width: 840px; margin: 0 auto; padding: 34px 28px 72px; }
.page > :first-child { margin-top: 0; }
h1, h2, h3, h4, h5, h6 { line-height: 1.4; font-weight: 650; margin: 1.9em 0 0.6em; }
h1 { font-size: 1.9em; }
h2 { font-size: 1.45em; padding-bottom: 0.25em; border-bottom: 1px solid var(--vscode-panel-border, rgba(128, 128, 128, 0.25)); }
h3 { font-size: 1.2em; }
p, ul, ol, blockquote, table, pre { margin: 0 0 1.05em; }
a { color: var(--vscode-textLink-foreground); text-decoration: none; }
a:hover { text-decoration: underline; }
ul, ol { padding-inline-start: 1.5em; }
li { margin: 0.25em 0; }
li::marker { color: var(--vscode-textLink-foreground); }
img { max-width: 100%; height: auto; border-radius: 10px; }
hr { border: 0; border-top: 1px solid var(--vscode-panel-border, rgba(128, 128, 128, 0.25)); margin: 2em 0; }
blockquote {
    margin-inline: 0;
    padding: 0.2em 1em;
    border-inline-start: 3px solid var(--vscode-textLink-foreground);
    border-radius: 8px;
    color: var(--vscode-descriptionForeground);
    background: color-mix(in srgb, var(--vscode-textLink-foreground) 7%, transparent);
}
code {
    font-family: var(--vscode-editor-font-family);
    font-size: 0.9em;
    padding: 0.15em 0.4em;
    border-radius: 5px;
    background: var(--vscode-textCodeBlock-background, rgba(128, 128, 128, 0.15));
}
pre {
    background: var(--vscode-textCodeBlock-background, rgba(128, 128, 128, 0.15));
    padding: 14px 16px;
    border-radius: 10px;
    overflow-x: auto;
    direction: ltr;
    text-align: start;
}
pre code { padding: 0; background: none; }
table { border-collapse: collapse; width: 100%; }
th, td { border: 1px solid var(--vscode-panel-border, rgba(128, 128, 128, 0.3)); padding: 7px 12px; text-align: start; }
th { background: color-mix(in srgb, var(--vscode-textLink-foreground) 8%, transparent); font-weight: 650; }
.note { color: var(--vscode-descriptionForeground); }
`;

// The page only swaps its content, so the reading position survives while the file is typed.
const SCRIPT = `
(function () {
    var page = document.getElementById('page');
    var chip = document.getElementById('chip');

    window.addEventListener('message', function (event) {
        var message = event.data || {};
        if (message.type !== 'update') {
            return;
        }

        var offset = window.scrollY;
        page.innerHTML = message.html;
        chip.textContent = message.label;
        document.documentElement.setAttribute('dir', message.dir);
        document.documentElement.setAttribute('lang', message.lang);
        window.scrollTo(0, offset);
    });
})();
`;

module.exports = { activate, deactivate };
