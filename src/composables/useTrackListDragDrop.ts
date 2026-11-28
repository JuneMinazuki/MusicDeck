import { ref, type Ref } from "vue";
import type { Track } from "../types";
import type { DirDropSlot } from "../types/trackList";

interface DragDropCallbacks {
  onReorder: (fromIndex: number, toIndex: number) => void;
  onMoveToDir: (trackId: string, dirPath?: string, dirName?: string) => void;
  onMoveDirectoryToSlot: (
    dirPath: string,
    targetItemId: string,
    targetKind: "track" | "directory",
    placeAfter: boolean
  ) => void;
}

export function useTrackListDragDrop(
  listRef: Ref<HTMLElement | null>,
  tracks: Ref<Track[]>,
  collapsedDirs: Ref<Record<string, boolean>>,
  renamingDirPath: Ref<string | null>,
  callbacks: DragDropCallbacks
) {
  const draggingTrackId = ref<string | null>(null);
  const draggingDirPath = ref<string | null>(null);
  const hoverTargetId = ref<string | null>(null);
  const hoverDirPath = ref<string | null>(null);
  const dirDropSlot = ref<DirDropSlot | null>(null);
  const didDrag = ref(false);
  let dragStartY = 0;

  function findHoveredDirectory(clientX: number, clientY: number): HTMLElement | null {
    if (!listRef.value) return null;
    const dirElements = Array.from(
      listRef.value.querySelectorAll<HTMLElement>("[data-dir-path]")
    );

    for (const dirEl of dirElements) {
      const rect = dirEl.getBoundingClientRect();
      if (
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom
      ) {
        return dirEl;
      }
    }
    return null;
  }

  function computeDirDropSlot(clientY: number, movingDirPath: string): DirDropSlot | null {
    if (!listRef.value) return null;

    const topLevelItems = Array.from(
      listRef.value.querySelectorAll<HTMLElement>(":scope > li")
    ).filter((el) => el.dataset.dirPath !== movingDirPath);

    for (const el of topLevelItems) {
      const elDirPath = el.dataset.dirPath;
      const elTrackId = el.dataset.trackId;
      const rect = el.getBoundingClientRect();
      const midY = rect.top + rect.height / 2;

      if (clientY < midY) {
        if (elDirPath) {
          return { targetId: elDirPath, targetKind: "directory", placeAfter: false };
        }
        if (elTrackId) {
          return { targetId: elTrackId, targetKind: "track", placeAfter: false };
        }
      }
    }

    const lastEl = topLevelItems[topLevelItems.length - 1];
    if (!lastEl) return null;

    if (lastEl.dataset.dirPath) {
      return {
        targetId: lastEl.dataset.dirPath,
        targetKind: "directory",
        placeAfter: true,
      };
    }
    if (lastEl.dataset.trackId) {
      return {
        targetId: lastEl.dataset.trackId,
        targetKind: "track",
        placeAfter: true,
      };
    }
    return null;
  }

  function onDirPointerDown(event: PointerEvent, dirPath: string) {
    if (
      event.button !== 0 ||
      renamingDirPath.value === dirPath ||
      (event.target as HTMLElement).closest("input")
    ) {
      return;
    }

    dragStartY = event.clientY;
    didDrag.value = false;

    const onPointerMove = (moveEvent: PointerEvent) => {
      if (!draggingDirPath.value) {
        if (Math.abs(moveEvent.clientY - dragStartY) < 4) return;
        draggingDirPath.value = dirPath;
        didDrag.value = true;
      }

      dirDropSlot.value = computeDirDropSlot(moveEvent.clientY, dirPath);
    };

    const onPointerUp = (upEvent: PointerEvent) => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);

      const activeDirPath = draggingDirPath.value;
      const slot = activeDirPath
        ? computeDirDropSlot(upEvent.clientY, activeDirPath)
        : null;

      if (activeDirPath && slot) {
        callbacks.onMoveDirectoryToSlot(
          activeDirPath,
          slot.targetId,
          slot.targetKind,
          slot.placeAfter
        );
      }

      draggingDirPath.value = null;
      dirDropSlot.value = null;

      setTimeout(() => {
        didDrag.value = false;
      }, 0);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  }

  function onRowPointerDown(event: PointerEvent, queueIndex: number) {
    if (event.button !== 0 || (event.target as HTMLElement).closest("button")) {
      return;
    }

    const track = tracks.value[queueIndex];
    if (!track) return;

    dragStartY = event.clientY;
    didDrag.value = false;

    const onPointerMove = (moveEvent: PointerEvent) => {
      if (!draggingTrackId.value) {
        if (Math.abs(moveEvent.clientY - dragStartY) < 4) return;
        draggingTrackId.value = track.id;
        didDrag.value = true;
      }

      if (!listRef.value) return;

      const currentTrack = tracks.value.find((t) => t.id === draggingTrackId.value);
      if (!currentTrack) return;

      const currentIdx = tracks.value.indexOf(currentTrack);
      if (currentIdx === -1) return;

      const hoveredDirEl = findHoveredDirectory(moveEvent.clientX, moveEvent.clientY);
      const hoveredDirPath = hoveredDirEl?.dataset.dirPath ?? null;

      if (hoveredDirPath && hoveredDirPath !== currentTrack.dirPath) {
        hoverDirPath.value = hoveredDirPath;
        hoverTargetId.value = null;

        if (collapsedDirs.value[hoveredDirPath]) {
          collapsedDirs.value[hoveredDirPath] = false;
        }
        return;
      }

      hoverDirPath.value = null;

      const trackElements = Array.from(
        listRef.value.querySelectorAll<HTMLElement>("[data-track-id]")
      );
      hoverTargetId.value = null;

      for (const el of trackElements) {
        const targetId = el.dataset.trackId;
        if (!targetId || targetId === draggingTrackId.value) continue;

        const targetTrack = tracks.value.find((t) => t.id === targetId);
        if (!targetTrack) continue;

        const sameGroup =
          (currentTrack.dirPath ?? undefined) === (targetTrack.dirPath ?? undefined);
        if (!sameGroup) continue;

        const targetIdx = tracks.value.indexOf(targetTrack);
        const rect = el.getBoundingClientRect();
        const midY = rect.top + rect.height / 2;

        if (targetIdx < currentIdx && moveEvent.clientY < midY) {
          hoverTargetId.value = targetId;
          callbacks.onReorder(currentIdx, targetIdx);
          break;
        } else if (targetIdx > currentIdx && moveEvent.clientY > midY) {
          hoverTargetId.value = targetId;
          callbacks.onReorder(currentIdx, targetIdx);
          break;
        }
      }
    };

    const onPointerUp = (upEvent: PointerEvent) => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);

      const activeId = draggingTrackId.value;
      if (activeId) {
        const movedTrack = tracks.value.find((t) => t.id === activeId);
        const hoveredDirEl = findHoveredDirectory(upEvent.clientX, upEvent.clientY);
        const hoveredDirPath = hoveredDirEl?.dataset.dirPath;

        if (hoveredDirPath && hoveredDirPath !== movedTrack?.dirPath) {
          const targetDirName = hoveredDirEl?.dataset.dirName ?? hoveredDirPath;
          callbacks.onMoveToDir(activeId, hoveredDirPath, targetDirName);
        } else if (movedTrack?.dirPath && !hoveredDirPath) {
          callbacks.onMoveToDir(activeId, undefined, undefined);
        }
      }

      draggingTrackId.value = null;
      hoverTargetId.value = null;
      hoverDirPath.value = null;

      setTimeout(() => {
        didDrag.value = false;
      }, 0);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  }

  return {
    draggingTrackId,
    draggingDirPath,
    hoverTargetId,
    hoverDirPath,
    dirDropSlot,
    didDrag,
    onDirPointerDown,
    onRowPointerDown,
  };
}
