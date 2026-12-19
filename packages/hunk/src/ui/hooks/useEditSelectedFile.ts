import { useCallback, useLayoutEffect, useRef } from "react";
import type { AppBootstrap } from "../../core/bootstrap";
import { isVcsReviewInput } from "../../core/vcs";
import type { ExtensionDialogQueue } from "../lib/extensionDialogs";
import { openSelectedFileInEditor } from "../lib/openInEditor";

type EditSelection = Omit<Parameters<typeof openSelectedFileInEditor>[0], "basePath">;

interface EditSelectedFileOptions extends EditSelection {
  bootstrap: AppBootstrap;
  createDialogs: ExtensionDialogQueue["createDialogs"];
  showNotice: (message: string) => void;
  refresh?: () => void;
}

/** Open the selected review line and retire pending lookups when the review changes. */
export function useEditSelectedFile({
  bootstrap,
  createDialogs,
  file,
  lineCursor,
  renderer,
  selectedHunk,
  showNotice,
  refresh,
}: EditSelectedFileOptions) {
  const pending = useRef<AbortController | null>(null);

  useLayoutEffect(
    () => () => {
      pending.current?.abort();
      pending.current = null;
    },
    [bootstrap],
  );

  return useCallback(async () => {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    const { signal } = controller;
    try {
      let basePath = isVcsReviewInput(bootstrap.input)
        ? bootstrap.changeset.sourceLabel
        : undefined;
      if (bootstrap.resolveEditorRoot && file && process.env.EDITOR?.trim()) {
        const root = await bootstrap.resolveEditorRoot(file.path, signal);
        if (signal.aborted || renderer.isDestroyed) return;
        if (root === null && !(await confirmCurrentCopy(createDialogs, file.path))) return;
        basePath = root ?? bootstrap.reloadContext.repoRoot ?? basePath;
      }
      if (signal.aborted) return;

      const message = await openSelectedFileInEditor({
        basePath,
        file,
        lineCursor,
        renderer,
        selectedHunk,
      });

      if (signal.aborted || renderer.isDestroyed) return;
      if (message) showNotice(message);
      else refresh?.();
    } catch (error) {
      if (!signal.aborted && !renderer.isDestroyed)
        showNotice(error instanceof Error ? error.message : String(error));
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }, [bootstrap, createDialogs, file, lineCursor, renderer, selectedHunk, showNotice, refresh]);
}

/** Ask before using a file whose history may not include the reviewed change. */
function confirmCurrentCopy(createDialogs: ExtensionDialogQueue["createDialogs"], path: string) {
  const dialogs = createDialogs("hunk.review.editSelectedFile", { showAttribution: false });
  return dialogs.confirm({
    title: "Open in current working copy?",
    body: `No working copy with the reviewed change and ${path} was found. Open the current copy anyway?`,
    confirmLabel: "open",
  });
}
