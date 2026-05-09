import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';

export type DeleteResult = {
  deleted: string[];
  failed: { path: string; error: string }[];
};

export async function deleteFolders(
  paths: string[],
  progress: vscode.Progress<{ message?: string; increment?: number }>,
  token: vscode.CancellationToken
): Promise<DeleteResult> {
  const result: DeleteResult = { deleted: [], failed: [] };
  const step = paths.length > 0 ? 100 / paths.length : 100;

  for (const folderPath of paths) {
    if (token.isCancellationRequested) break;
    progress.report({ message: path.basename(folderPath), increment: step });
    try {
      await fs.promises.rm(folderPath, {
        recursive: true,
        force: true,
        maxRetries: 3,
        retryDelay: 500,
      });
      result.deleted.push(folderPath);
    } catch (err: unknown) {
      result.failed.push({
        path: folderPath,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return result;
}

export function safetyCheck(folderPath: string, scanRoot: string): string | null {
  const target = path.resolve(folderPath);
  const root = path.resolve(scanRoot);

  if (target === root) return 'Cannot delete the scan root itself.';

  if (!target.startsWith(root + path.sep)) {
    return `Path is outside the scan root — refusing to delete.`;
  }

  const segments = target.split(path.sep).filter(Boolean);
  if (segments.length < 3) {
    return 'Path is too shallow (< 3 segments) — refusing to delete.';
  }

  return null;
}
