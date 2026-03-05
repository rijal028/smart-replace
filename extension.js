const vscode = require('vscode');

function normalizeIndent(code) {
    const lines = code.split('\n');
    const indents = lines
        .filter(l => l.trim().length > 0)
        .map(l => l.match(/^(\s*)/)[1].length);
    const minIndent = indents.length > 0 ? Math.min(...indents) : 0;
    return lines.map(l => l.slice(minIndent)).join('\n');
}

function fixIndentation(oldCode, newCode, contextCode) {
    const oldNorm = normalizeIndent(oldCode).trim();
    const contextLines = contextCode.split('\n');
    let baseIndent = '';
    const oldFirstLine = oldNorm.split('\n')[0].trim();
    for (const line of contextLines) {
        if (line.trim() === oldFirstLine) {
            baseIndent = line.match(/^(\s*)/)[1];
            break;
        }
    }
    const newNorm = normalizeIndent(newCode);
    return newNorm.split('\n')
        .map(l => l.trim() === '' ? '' : baseIndent + l)
        .join('\n');
}

function findCodeInDocument(document, searchCode) {
    const docLines = document.getText()
        .replace(/\r\n/g, '\n')
        .split('\n');

    function stripAll(line) {
        return line.replace(/\s/g, '');
    }

    const docStripped = docLines.map(stripAll);
    const searchStripped = searchCode
        .replace(/\r\n/g, '\n')
        .split('\n')
        .map(stripAll)
        .filter(l => l.length > 0);

    for (let i = 0; i < docLines.length; i++) {
        if (docStripped[i] === '') continue;
        let matched = 0;
        let docIndex = i;
        for (let j = 0; j < searchStripped.length; j++) {
            while (docIndex < docLines.length && docStripped[docIndex] === '') {
                docIndex++;
            }
            if (docIndex >= docLines.length) break;
            if (docStripped[docIndex] === searchStripped[j]) {
                matched++;
                docIndex++;
            } else {
                break;
            }
        }
        if (matched === searchStripped.length) {
            const startPos = new vscode.Position(i, 0);
            const endPos = new vscode.Position(docIndex - 1, docLines[docIndex - 1].length);
            return new vscode.Range(startPos, endPos);
        }
    }
    return null;
}

function getWebviewContent() {
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: 'Segoe UI', sans-serif;
    background: #1e1e1e;
    color: #d4d4d4;
    padding: 16px;
    height: 100vh;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  h2 { font-size: 13px; color: #9cdcfe; letter-spacing: 0.5px; text-transform: uppercase; }
  .block { display: flex; flex-direction: column; gap: 6px; flex: 1; }
  label { font-size: 11px; color: #888; text-transform: uppercase; letter-spacing: 0.4px; }
  textarea {
    flex: 1;
    background: #2d2d2d;
    color: #d4d4d4;
    border: 1px solid #3e3e3e;
    border-radius: 4px;
    padding: 10px;
    font-family: 'Consolas', monospace;
    font-size: 12px;
    resize: none;
    outline: none;
    transition: border-color 0.2s;
  }
  textarea:focus { border-color: #0078d4; }
  button {
    flex: 1;
    background: #0078d4;
    color: white;
    border: none;
    border-radius: 4px;
    padding: 10px;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.2s;
  }
  button:hover { background: #005fa3; }
  button.secondary {
    background: #3e3e3e;
    color: #9cdcfe;
  }
  button.secondary:hover { background: #505050; }
  #status { font-size: 12px; min-height: 18px; color: #4ec9b0; text-align: center; }
  #status.error { color: #f48771; }
  #status.info { color: #dcdcaa; }
</style>
</head>
<body>
<h2>⚡ Smart Replace</h2>

<div class="block">
  <label>① Locate — paste AI old code to find & highlight</label>
  <textarea id="locateCode" placeholder="Paste old code from AI here to highlight it in file..."></textarea>
</div>

<button class="secondary" onclick="doLocate()">🔍 Find & Highlight in File</button>
<div id="status"></div>

<div class="block">
  <label>② Old Code — copy from highlighted selection in file</label>
  <textarea id="oldCode" placeholder="After highlight, Ctrl+C from file then paste here..."></textarea>
</div>

<div class="block">
  <label>③ New Code — paste new code from AI</label>
  <textarea id="newCode" placeholder="Paste new code from AI here..."></textarea>
</div>

<button onclick="doReplace()">⚡ Replace with correct indentation</button>

<script>
  const vscode = acquireVsCodeApi();

  function doLocate() {
    const locateCode = document.getElementById('locateCode').value;
    const status = document.getElementById('status');
    if (!locateCode.trim()) {
      status.className = 'error';
      status.textContent = '❌ Paste AI old code first!';
      return;
    }
    status.className = 'info';
    status.textContent = '🔍 Searching...';
    vscode.postMessage({ command: 'locate', locateCode });
  }

  function doReplace() {
    const oldCode = document.getElementById('oldCode').value;
    const newCode = document.getElementById('newCode').value;
    const status = document.getElementById('status');
    if (!oldCode.trim() || !newCode.trim()) {
      status.className = 'error';
      status.textContent = '❌ Both old and new code must be filled!';
      return;
    }
    status.className = 'info';
    status.textContent = 'Replacing...';
    vscode.postMessage({ command: 'replace', oldCode, newCode });
  }

  window.addEventListener('message', e => {
    const status = document.getElementById('status');
    const d = e.data;
    if (d.command === 'located') {
      if (d.success) {
        status.className = '';
        status.textContent = '✅ Found! Code highlighted in file. Now Ctrl+C and paste to box ②';
      } else {
        status.className = 'error';
        status.textContent = '❌ ' + d.message;
      }
    }
    if (d.command === 'replaced') {
      if (d.success) {
        status.className = '';
        status.textContent = '✅ Replaced successfully!';
        document.getElementById('locateCode').value = '';
        document.getElementById('oldCode').value = '';
        document.getElementById('newCode').value = '';
      } else {
        status.className = 'error';
        status.textContent = '❌ ' + d.message;
      }
    }
  });
</script>
</body>
</html>`;
}

let panel = null;

async function smartReplace(context) {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        vscode.window.showErrorMessage('No active file open!');
        return;
    }

    const targetDocument = editor.document;

    if (panel) {
        panel.reveal(vscode.ViewColumn.Beside);
        return;
    }

    panel = vscode.window.createWebviewPanel(
        'smartReplace',
        'Smart Replace',
        vscode.ViewColumn.Beside,
        { enableScripts: true }
    );

    panel.webview.html = getWebviewContent();

    panel.webview.onDidReceiveMessage(async msg => {
        const ed = vscode.window.visibleTextEditors.find(
            e => e.document === targetDocument
        );

        if (!ed) {
            panel.webview.postMessage({
                command: msg.command === 'locate' ? 'located' : 'replaced',
                success: false,
                message: 'Cannot find the file. Close panel and try again.'
            });
            return;
        }

        if (msg.command === 'locate') {
            const range = findCodeInDocument(ed.document, msg.locateCode);
            if (!range) {
                panel.webview.postMessage({
                    command: 'located',
                    success: false,
                    message: 'Could not find that code. Try with more lines for context.'
                });
                return;
            }
            ed.selection = new vscode.Selection(range.start, range.end);
            ed.revealRange(range, vscode.TextEditorRevealType.InCenter);
            vscode.window.showTextDocument(ed.document, ed.viewColumn);
            panel.webview.postMessage({ command: 'located', success: true });
        }

        if (msg.command === 'replace') {
            const range = findCodeInDocument(ed.document, msg.oldCode);
            if (!range) {
                panel.webview.postMessage({
                    command: 'replaced',
                    success: false,
                    message: 'Could not find that code. Make sure it matches exactly.'
                });
                return;
            }
            const fixed = fixIndentation(msg.oldCode, msg.newCode, ed.document.getText());
            await ed.edit(eb => eb.replace(range, fixed));
            panel.webview.postMessage({ command: 'replaced', success: true });
        }

    }, undefined, context.subscriptions);

    panel.onDidDispose(() => { panel = null; });
}

function activate(context) {
    context.subscriptions.push(
        vscode.commands.registerCommand('smartReplace.run', () => smartReplace(context))
    );
}

function deactivate() {}

module.exports = { activate, deactivate };
