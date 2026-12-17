// apps/desktop/electron/services/diagnostics/exportFile.ts

import { app, BrowserWindow, dialog, type WebContents } from "electron";
import { promises as fs } from "node:fs";
import path from "node:path";

import type { ExportResult } from "../../../src/types/diagnostics";
import { validateExport } from "./exportRules";

/** Asks the user where to save, then writes the text there. Nothing is written without a chosen path. */
export async function saveExport(sender: WebContents, input: unknown): Promise<ExportResult> {
  const check = validateExport(input);
  if (!check.ok) throw new Error(check.error);

  const options = {
    title: "Export",
    defaultPath: path.join(app.getPath("documents"), check.fileName),
    filters: [
      check.ext === "md"
        ? { name: "Markdown", extensions: ["md"] }
        : { name: "JSON", extensions: ["json"] },
    ],
  };

  const win = BrowserWindow.fromWebContents(sender);
  const result = win
    ? await dialog.showSaveDialog(win, options)
    : await dialog.showSaveDialog(options);

  if (result.canceled || !result.filePath) return { saved: false };

  const target = path.extname(result.filePath) ? result.filePath : `${result.filePath}.${check.ext}`;
  await fs.writeFile(target, check.request.content, "utf8");

  return { saved: true, path: target };
}