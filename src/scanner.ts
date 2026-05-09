import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { JunkProject, JunkFolder } from './junkTreeProvider';

export interface ScanOptions {
  patterns: string[];
  excludePaths: string[];
  maxDepth: number;
}

export const DEFAULT_PATTERNS = [
  'node_modules', '.next', 'dist', 'build', 'out', '.cache',
  '.turbo', '.parcel-cache', '.vite', '.nuxt', 'coverage',
  '__pycache__', '.pytest_cache', 'target', '.gradle', '.dart_tool',
];

export const DEFAULT_OPTIONS: ScanOptions = {
  patterns: DEFAULT_PATTERNS,
  excludePaths: [],
  maxDepth: 5,
};

async function getDirSize(dirPath: string): Promise<number> {
  let total = 0;
  try {
    const entries = await fs.promises.readdir(dirPath, { withFileTypes: true });
    const sizes = await Promise.all(
      entries.map(async (e) => {
        if (e.isSymbolicLink()) return 0;
        const p = path.join(dirPath, e.name);
        if (e.isDirectory()) return getDirSize(p);
        try {
          const s = await fs.promises.stat(p);
          return s.size;
        } catch {
          return 0;
        }
      })
    );
    total = sizes.reduce((a, b) => a + b, 0);
  } catch {
    // unreadable directory — skip
  }
  return total;
}

function isExcluded(fullPath: string, excludePaths: string[]): boolean {
  const normalized = fullPath.replace(/\\/g, '/');
  return excludePaths.some((ex) => {
    const exNorm = ex.replace(/\\/g, '/');
    return normalized === exNorm || normalized.startsWith(exNorm + '/');
  });
}

type RawEntry = {
  name: string;
  fullPath: string;
  parentPath: string;
  sizeBytes: number;
  lastModified: Date;
};

async function walkDir(
  dirPath: string,
  depth: number,
  options: ScanOptions,
  results: RawEntry[],
  progress: vscode.Progress<{ message?: string }>,
  token: vscode.CancellationToken
): Promise<void> {
  if (depth > options.maxDepth || token.isCancellationRequested) return;

  let entries: fs.Dirent[];
  try {
    entries = await fs.promises.readdir(dirPath, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    if (token.isCancellationRequested) return;
    if (!entry.isDirectory()) continue;

    const fullPath = path.join(dirPath, entry.name);

    if (isExcluded(fullPath, options.excludePaths)) continue;

    if (options.patterns.includes(entry.name)) {
      progress.report({ message: `Measuring ${entry.name} in ${path.basename(dirPath)}…` });
      let mtime: Date;
      try {
        const stat = await fs.promises.stat(fullPath);
        mtime = stat.mtime;
      } catch {
        continue;
      }
      const sizeBytes = await getDirSize(fullPath);
      results.push({ name: entry.name, fullPath, parentPath: dirPath, sizeBytes, lastModified: mtime });
    } else {
      progress.report({ message: path.basename(fullPath) });
      await walkDir(fullPath, depth + 1, options, results, progress, token);
    }
  }
}

export async function scanDirectory(
  rootPath: string,
  options: ScanOptions,
  progress: vscode.Progress<{ message?: string }>,
  token: vscode.CancellationToken
): Promise<JunkProject[]> {
  const raw: RawEntry[] = [];
  progress.report({ message: `Starting scan of ${path.basename(rootPath)}…` });
  await walkDir(rootPath, 0, options, raw, progress, token);

  const map = new Map<string, JunkProject>();
  for (const item of raw) {
    if (!map.has(item.parentPath)) {
      map.set(item.parentPath, {
        kind: 'project',
        name: path.basename(item.parentPath),
        rootPath: item.parentPath,
        folders: [],
      });
    }
    const project = map.get(item.parentPath)!;
    const folder: JunkFolder = {
      kind: 'folder',
      name: item.name,
      fullPath: item.fullPath,
      sizeBytes: item.sizeBytes,
      lastModified: item.lastModified,
      parent: project,
    };
    project.folders.push(folder);
  }

  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
}
