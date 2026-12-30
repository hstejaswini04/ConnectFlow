
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  MAX_ATTACHMENTS,
  uploadAttachment,
  cancelAttachment,
  getAttachmentError,
  validateAttachment,
} from "../services/attachment.service";

const MAX_CONCURRENT_UPLOADS = 1;

const createLocalId = () =>
  crypto.randomUUID();

const releasePreview = (item) => {
  if (item?.previewUrl) {
    URL.revokeObjectURL(item.previewUrl);
  }
};

const safelyCancel = async (attachmentId) => {
  if (!attachmentId) return;

  try {
    await cancelAttachment(attachmentId);
  } catch {
    // Unlinked files are handled by server cleanup.
  }
};

export default function useAttachments(
  conversationId
) {
  const [attachments, setAttachments] =
    useState([]);

  const [error, setError] = useState("");

  const itemsRef = useRef([]);
  const controllersRef = useRef(new Map());
  const generationRef = useRef(0);
  const mountedRef = useRef(false);

  // KEEP STATE AND INTERNAL QUEUE SYNCHRONIZED

  const updateItems = useCallback((updater) => {
    const nextItems = updater(itemsRef.current);

    itemsRef.current = nextItems;

    if (mountedRef.current) {
      setAttachments(nextItems);
    }

    return nextItems;
  }, []);

  const updateItem = useCallback(
    (localId, changes) => {
      updateItems((items) =>
        items.map((item) =>
          item.localId === localId
            ? { ...item, ...changes }
            : item
        )
      );
    },
    [updateItems]
  );

  // CLEAN UP QUEUE

  const disposeQueue = useCallback(
    (cancelPending = true) => {
      generationRef.current += 1;

      for (const controller of
        controllersRef.current.values()) {
        controller.abort();
      }

      controllersRef.current.clear();

      const previousItems = itemsRef.current;

      updateItems(() => []);

      for (const item of previousItems) {
        releasePreview(item);

        if (
          cancelPending &&
          item.attachmentId
        ) {
          void safelyCancel(
            item.attachmentId
          );
        }
      }
    },
    [updateItems]
  );

  // RESET WHEN CONVERSATION CHANGES

  useEffect(() => {
    mountedRef.current = true;

    setAttachments(itemsRef.current);
    setError("");

    return () => {
      mountedRef.current = false;

      disposeQueue(true);
    };
  }, [conversationId, disposeQueue]);

  // ADD FILES TO QUEUE

  const addAttachments = useCallback(
    (files) => {
      if (!conversationId) return;

      setError("");

      const remaining =
        MAX_ATTACHMENTS -
        itemsRef.current.length;

      if (remaining <= 0) {
        setError(
          `Maximum ${MAX_ATTACHMENTS} attachments allowed.`
        );

        return;
      }

      const selected = Array.from(files || []);

      if (selected.length > remaining) {
        setError(
          `You can add only ${remaining} more file(s).`
        );

        return;
      }

      const accepted = [];
      const errors = [];

      for (const input of selected) {
        try {
          const validated =
            validateAttachment(
              input.file || input,
              input.category || null
            );

          const previewUrl =
            validated.category === "image"
              ? URL.createObjectURL(
                  validated.file
                )
              : null;

          accepted.push({
            localId: createLocalId(),

            file: validated.file,

            name: validated.name,
            size: validated.size,
            mimeType: validated.mimeType,
            category: validated.category,

            previewUrl,

            attachmentId: null,
            metadata: null,

            progress: 0,
            status: "queued",
            error: "",
          });

        } catch (err) {
          errors.push(err.message);
        }
      }

      if (errors.length) {
        setError(errors.join(" "));
      }

      if (accepted.length) {
        updateItems((items) => [
          ...items,
          ...accepted,
        ]);
      }
    },
    [conversationId, updateItems]
  );

  // START INDIVIDUAL UPLOAD

  const startUpload = useCallback(
    async (item) => {
      if (
        !conversationId ||
        controllersRef.current.has(item.localId)
      ) {
        return;
      }

      const generation =
        generationRef.current;

      const controller =
        new AbortController();

      controllersRef.current.set(
        item.localId,
        controller
      );

      updateItem(item.localId, {
        status: "uploading",
        progress: 0,
        error: "",
      });

      const isCurrent = () =>
        mountedRef.current &&
        generation === generationRef.current &&
        itemsRef.current.some(
          (entry) =>
            entry.localId === item.localId
        ) &&
        !controller.signal.aborted;

      try {
        const attachment =
          await uploadAttachment(
            conversationId,
            item.file,
            {
              category: item.category,

              signal: controller.signal,

              onProgress: (progress) => {
                if (!isCurrent()) return;

                updateItem(item.localId, {
                  progress,
                });
              },
            }
          );

        if (!isCurrent()) {
          void safelyCancel(attachment._id);
          return;
        }

        updateItem(item.localId, {
          attachmentId: attachment._id,
          metadata: attachment,

          status: "ready",
          progress: 100,
          error: "",
        });

      } catch (err) {
        if (!isCurrent()) return;

        updateItem(item.localId, {
          status: "error",
          error: getAttachmentError(err),
        });

      } finally {
        if (
          controllersRef.current.get(
            item.localId
          ) === controller
        ) {
          controllersRef.current.delete(
            item.localId
          );
        }

        if (
          mountedRef.current &&
          generation === generationRef.current
        ) {
          updateItems((items) => [...items]);
        }
      }
    },
    [
      conversationId,
      updateItem,
      updateItems,
    ]
  );

  // PROCESS UPLOAD QUEUE

  useEffect(() => {
    if (!conversationId) return;

    const availableSlots =
      MAX_CONCURRENT_UPLOADS -
      controllersRef.current.size;

    if (availableSlots <= 0) return;

    const queued = itemsRef.current
      .filter(
        (item) => item.status === "queued"
      )
      .slice(0, availableSlots);

    for (const item of queued) {
      void startUpload(item);
    }
  }, [
    attachments,
    conversationId,
    startUpload,
  ]);

  // REMOVE OR CANCEL ATTACHMENT

  const removeAttachment = useCallback(
    (localId) => {
      const item = itemsRef.current.find(
        (entry) => entry.localId === localId
      );

      if (!item) return;

      const controller =
        controllersRef.current.get(localId);

      if (controller) {
        controller.abort();

        controllersRef.current.delete(
          localId
        );
      }

      updateItems((items) =>
        items.filter(
          (entry) =>
            entry.localId !== localId
        )
      );

      releasePreview(item);

      if (item.attachmentId) {
        void safelyCancel(
          item.attachmentId
        );
      }
    },
    [updateItems]
  );

  // RETRY FAILED UPLOAD

  const retryAttachment = useCallback(
    (localId) => {
      const item = itemsRef.current.find(
        (entry) =>
          entry.localId === localId
      );

      if (
        !item ||
        item.status !== "error" ||
        controllersRef.current.has(localId)
      ) {
        return;
      }

      updateItem(localId, {
        status: "queued",
        progress: 0,
        error: "",
      });
    },
    [updateItem]
  );

  // CLEAR UNSENT ATTACHMENTS

  const clearAttachments = useCallback(() => {
    disposeQueue(true);
    setError("");
  }, [disposeQueue]);

  // CLEAR AFTER SUCCESSFUL MESSAGE SEND

  const markAttachmentsSent = useCallback(() => {
    // Do not cancel files already linked
    // to a successfully saved message.

    disposeQueue(false);
    setError("");
  }, [disposeQueue]);

  // DERIVED STATE

  const readyAttachmentIds = attachments
    .filter(
      (item) =>
        item.status === "ready" &&
        item.attachmentId
    )
    .map(
      (item) => item.attachmentId
    );

  const isUploading = attachments.some(
    (item) =>
      item.status === "queued" ||
      item.status === "uploading"
  );

  const hasFailedUploads = attachments.some(
    (item) => item.status === "error"
  );

  const allAttachmentsReady =
    attachments.length > 0 &&
    readyAttachmentIds.length ===
      attachments.length;

  return {
    attachments,
    error,

    addAttachments,
    removeAttachment,
    retryAttachment,

    clearAttachments,
    markAttachmentsSent,

    readyAttachmentIds,

    isUploading,
    hasFailedUploads,
    allAttachmentsReady,

    hasAttachments: attachments.length > 0,

    remainingSlots:
      MAX_ATTACHMENTS - attachments.length,
  };
}
