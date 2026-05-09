import * as vscode from 'vscode';
import * as path from 'path';

export type JunkItemKind = 'project' | 'folder';

export interface JunkFolder {
  kind: 'folder';
  name: string;
  fullPath: string;
  sizeBytes: number;
  lastModified: Date;
  parent: JunkProject;
}

export interface JunkProject {
  kind: 'project';
  name: string;
  rootPath: string;
  folders: JunkFolder[];
}

export type JunkTreeItem = JunkProject | JunkFolder;

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

export class JunkTreeNode extends vscode.TreeItem {
  constructor(
    public readonly data: JunkTreeItem,
    checked = false
  ) {
    super(
      data.name,
      data.kind === 'project'
        ? vscode.TreeItemCollapsibleState.Expanded
        : vscode.TreeItemCollapsibleState.None
    );

    if (data.kind === 'project') {
      this.contextValue = 'junkProject';
      this.iconPath = new vscode.ThemeIcon('folder');
      const totalSize = data.folders.reduce((sum, f) => sum + f.sizeBytes, 0);
      this.description = `${data.folders.length} folder${data.folders.length !== 1 ? 's' : ''} · ${formatBytes(totalSize)}`;
      this.tooltip = data.rootPath;
    } else {
      this.contextValue = 'junkFolder';
      this.iconPath = new vscode.ThemeIcon('trash', new vscode.ThemeColor('errorForeground'));
      this.description = `${formatBytes(data.sizeBytes)} · ${data.lastModified.toLocaleDateString()}`;
      this.tooltip = new vscode.MarkdownString(
        `**${data.fullPath}**\n\nSize: ${formatBytes(data.sizeBytes)}\nModified: ${data.lastModified.toLocaleString()}`
      );
      this.resourceUri = vscode.Uri.file(data.fullPath);
      this.checkboxState = checked
        ? vscode.TreeItemCheckboxState.Checked
        : vscode.TreeItemCheckboxState.Unchecked;
    }
  }
}

export class JunkTreeProvider implements vscode.TreeDataProvider<JunkTreeNode> {
  private _onDidChangeTreeData = new vscode.EventEmitter<JunkTreeNode | undefined | void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  private projects: JunkProject[] = [];
  private checkedPaths = new Set<string>();

  setData(projects: JunkProject[]) {
    this.projects = projects;
    this.checkedPaths.clear();
    this._onDidChangeTreeData.fire();
  }

  refresh() {
    this._onDidChangeTreeData.fire();
  }

  setChecked(fullPath: string, checked: boolean) {
    if (checked) {
      this.checkedPaths.add(fullPath);
    } else {
      this.checkedPaths.delete(fullPath);
    }
  }

  clearChecked() {
    this.checkedPaths.clear();
  }

  hasChecked(): boolean {
    return this.checkedPaths.size > 0;
  }

  getCheckedFolders(): JunkFolder[] {
    return this.projects
      .flatMap((p) => p.folders)
      .filter((f) => this.checkedPaths.has(f.fullPath));
  }

  getAllFolders(): JunkFolder[] {
    return this.projects.flatMap((p) => p.folders);
  }

  removeFolders(paths: Set<string>) {
    for (const project of this.projects) {
      project.folders = project.folders.filter((f) => !paths.has(f.fullPath));
    }
    this.projects = this.projects.filter((p) => p.folders.length > 0);
    for (const p of paths) this.checkedPaths.delete(p);
    this._onDidChangeTreeData.fire();
  }

  getTreeItem(element: JunkTreeNode): vscode.TreeItem {
    return element;
  }

  getChildren(element?: JunkTreeNode): JunkTreeNode[] {
    if (!element) {
      return this.projects.map((p) => new JunkTreeNode(p));
    }
    if (element.data.kind === 'project') {
      return element.data.folders.map(
        (f) => new JunkTreeNode(f, this.checkedPaths.has(f.fullPath))
      );
    }
    return [];
  }

  getParent(element: JunkTreeNode): JunkTreeNode | undefined {
    if (element.data.kind === 'folder') {
      return new JunkTreeNode(element.data.parent);
    }
    return undefined;
  }
}
