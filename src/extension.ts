import * as vscode from 'vscode';
import * as path from 'path';
import { JunkTreeProvider, JunkFolder, JunkTreeNode, formatBytes } from './junkTreeProvider';
import { scanDirectory, DEFAULT_PATTERNS, ScanOptions } from './scanner';
import { deleteFolders, safetyCheck } from './deleter';

let lastScanRoot: string | undefined;

function getOptions(): ScanOptions {
  const cfg = vscode.workspace.getConfiguration('nodekiller');
  return {
    patterns: cfg.get<string[]>('patterns', DEFAULT_PATTERNS),
    excludePaths: cfg.get<string[]>('excludePaths', []),
    maxDepth: cfg.get<number>('scanDepth', 5),
  };
}

async function runScan(provider: JunkTreeProvider, rootPath: string): Promise<void> {
  lastScanRoot = rootPath;
  provider.setData([]);

  await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Notification, title: 'DevSpace Cleaner: Scanning', cancellable: true },
    async (progress, token) => {
      const projects = await scanDirectory(rootPath, getOptions(), progress, token);
      if (token.isCancellationRequested) return;

      provider.setData(projects);

      const totalFolders = projects.reduce((s, p) => s + p.folders.length, 0);
      const totalBytes = projects.reduce((s, p) => s + p.folders.reduce((s2, f) => s2 + f.sizeBytes, 0), 0);

      if (totalFolders === 0) {
        vscode.window.showInformationMessage(`DevSpace Cleaner: No junk folders found in ${path.basename(rootPath)}.`);
      } else {
        vscode.window.setStatusBarMessage(
          `DevSpace Cleaner: ${totalFolders} folder${totalFolders !== 1 ? 's' : ''} · ${formatBytes(totalBytes)} reclaimable`,
          6000
        );
      }
    }
  );
}

async function performDelete(provider: JunkTreeProvider, folders: JunkFolder[], scanRoot: string): Promise<void> {
  for (const folder of folders) {
    const err = safetyCheck(folder.fullPath, scanRoot);
    if (err) {
      vscode.window.showErrorMessage(`DevSpace Cleaner: ${err}\n${folder.fullPath}`);
      return;
    }
  }

  const cfg = vscode.workspace.getConfiguration('nodekiller');
  const confirm = cfg.get<boolean>('confirmBeforeDelete', false);

  if (confirm) {
    const totalBytes = folders.reduce((s, f) => s + f.sizeBytes, 0);
    const label = folders.length === 1 ? `Delete ${folders[0].name}` : `Delete ${folders.length} folders`;
    const detail =
      folders.length === 1
        ? `${folders[0].fullPath}\n\nSize: ${formatBytes(totalBytes)}`
        : `${folders.map((f) => `• ${f.name}  (${formatBytes(f.sizeBytes)})`).join('\n')}\n\nTotal: ${formatBytes(totalBytes)}`;
    const answer = await vscode.window.showWarningMessage(
      `${label}? This cannot be undone.`,
      { modal: true, detail },
      label
    );
    if (answer !== label) return;
  }

  const paths = folders.map((f) => f.fullPath);
  let freedBytes = 0;

  await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Notification, title: 'DevSpace Cleaner: Deleting', cancellable: true },
    async (progress, token) => {
      const result = await deleteFolders(paths, progress, token);

      const deletedSet = new Set(result.deleted);
      freedBytes = folders.filter((f) => deletedSet.has(f.fullPath)).reduce((s, f) => s + f.sizeBytes, 0);
      provider.removeFolders(deletedSet);

      if (result.failed.length > 0) {
        const failList = result.failed.map((e) => `${path.basename(e.path)}: ${e.error}`).join('\n');
        vscode.window.showErrorMessage(
          `DevSpace Cleaner: ${result.failed.length} folder${result.failed.length !== 1 ? 's' : ''} could not be deleted.`,
          { modal: false, detail: failList } as vscode.MessageOptions
        );
      }
    }
  );

  if (freedBytes > 0) {
    vscode.window.setStatusBarMessage(`DevSpace Cleaner: Freed ${formatBytes(freedBytes)}`, 8000);
  }
}

async function scanWorkspace(provider: JunkTreeProvider): Promise<void> {
  const folders = vscode.workspace.workspaceFolders;
  if (!folders || folders.length === 0) {
    vscode.window.showWarningMessage('DevSpace Cleaner: No workspace folder open. Use "Scan Folder…" to pick a directory.');
    return;
  }
  await runScan(provider, folders[0].uri.fsPath);
}

export function activate(context: vscode.ExtensionContext) {
  const provider = new JunkTreeProvider();

  const treeView = vscode.window.createTreeView('nodekiller.junkView', {
    treeDataProvider: provider,
    showCollapseAll: true,
    canSelectMany: true,
  });

  treeView.onDidChangeCheckboxState((e) => {
    for (const [node, state] of e.items) {
      if (node.data.kind === 'folder') {
        provider.setChecked(node.data.fullPath, state === vscode.TreeItemCheckboxState.Checked);
      }
    }
    vscode.commands.executeCommand('setContext', 'nodekiller.hasChecked', provider.hasChecked());
  }, null, context.subscriptions);

  context.subscriptions.push(
    vscode.commands.registerCommand('nodekiller.refresh', async () => {
      if (lastScanRoot) await runScan(provider, lastScanRoot);
      else await scanWorkspace(provider);
    }),

    vscode.commands.registerCommand('nodekiller.scanParent', async () => {
      const uris = await vscode.window.showOpenDialog({
        canSelectFiles: false,
        canSelectFolders: true,
        canSelectMany: false,
        title: 'DevSpace Cleaner: Select folder to scan',
      });
      if (uris && uris.length > 0) await runScan(provider, uris[0].fsPath);
    }),

    vscode.commands.registerCommand('nodekiller.deleteItem', async (node: JunkTreeNode) => {
      if (!lastScanRoot || node?.data?.kind !== 'folder') return;
      await performDelete(provider, [node.data], lastScanRoot);
    }),

    vscode.commands.registerCommand('nodekiller.deleteSelected', async () => {
      if (!lastScanRoot) return;
      const checked = provider.getCheckedFolders();
      if (checked.length === 0) {
        vscode.window.showInformationMessage('DevSpace Cleaner: No folders checked. Tick checkboxes first.');
        return;
      }
      await performDelete(provider, checked, lastScanRoot);
      vscode.commands.executeCommand('setContext', 'nodekiller.hasChecked', provider.hasChecked());
    }),

    vscode.commands.registerCommand('nodekiller.deleteAll', async () => {
      if (!lastScanRoot) return;
      const all = provider.getAllFolders();
      if (all.length === 0) {
        vscode.window.showInformationMessage('DevSpace Cleaner: Nothing to delete — run a scan first.');
        return;
      }
      await performDelete(provider, all, lastScanRoot);
    }),

    vscode.commands.registerCommand('nodekiller.openInExplorer', async (node: JunkTreeNode) => {
      if (node?.data?.kind !== 'folder') return;
      await vscode.commands.executeCommand('revealFileInOS', vscode.Uri.file(node.data.fullPath));
    }),

    vscode.commands.registerCommand('nodekiller.revealInVSCode', async (node: JunkTreeNode) => {
      if (node?.data?.kind !== 'folder') return;
      await vscode.commands.executeCommand('revealInExplorer', vscode.Uri.file(node.data.fullPath));
    }),

    treeView
  );

  scanWorkspace(provider);
}

export function deactivate() {}
