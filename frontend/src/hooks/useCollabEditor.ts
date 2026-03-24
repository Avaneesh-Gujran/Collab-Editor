import { useState, useEffect, useRef, useCallback } from 'react';
import { buildWsUrl } from '../lib/api';
import { applyOp, computeOp, transformOp, composeOps } from '../lib/ot';
import type { WireOp, WsMessage, Collaborator } from '../types';

// ---------------------------------------------------------------------------
// Client state machine
//
//  SYNC       — no in-flight op, can send immediately
//  AWAITING   — sent an op, waiting for ACK; incoming broadcast ops are
//               transformed against pendingOp and applied locally
//  BUFFERING  — have local changes accumulated since pendingOp was sent;
//               when ACK arrives, send bufferOp
// ---------------------------------------------------------------------------

type ClientMode = 'sync' | 'awaiting' | 'buffering';

interface CollabEditorState {
  content: string;
  revision: number;
  connected: boolean;
  collaborators: Collaborator[];
  error: string | null;
}

interface UseCollabEditorOptions {
  docId: string;
  token: string | null;
  /** Called once when the initial document content is received. */
  onReady?: (content: string) => void;
}

export function useCollabEditor({ docId, token, onReady }: UseCollabEditorOptions) {
  const [state, setState] = useState<CollabEditorState>({
    content: '',
    revision: 0,
    connected: false,
    collaborators: [],
    error: null,
  });

  const wsRef = useRef<WebSocket | null>(null);
  const modeRef = useRef<ClientMode>('sync');
  const pendingOpRef = useRef<WireOp | null>(null);
  const bufferOpRef = useRef<WireOp | null>(null);
  const revisionRef = useRef(0);
  const contentRef = useRef('');

  // -------------------------------------------------------------------------
  // Connect
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (!token || !docId) return;

    const url = buildWsUrl(docId, token);
    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => {
      setState(s => ({ ...s, connected: true, error: null }));
    };

    ws.onclose = () => {
      setState(s => ({ ...s, connected: false, collaborators: [] }));
      modeRef.current = 'sync';
      pendingOpRef.current = null;
      bufferOpRef.current = null;
    };

    ws.onerror = () => {
      setState(s => ({ ...s, error: 'WebSocket connection error' }));
    };

    ws.onmessage = (event: MessageEvent) => {
      let msg: WsMessage;
      try {
        msg = JSON.parse(event.data as string) as WsMessage;
      } catch {
        console.error('collab: failed to parse message', event.data);
        return;
      }
      handleMessage(msg);
    };

    return () => {
      ws.close();
      wsRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId, token]);

  // -------------------------------------------------------------------------
  // Message handler
  // -------------------------------------------------------------------------
  const handleMessage = useCallback((msg: WsMessage) => {
    switch (msg.type) {
      case 'welcome': {
        contentRef.current = msg.content;
        revisionRef.current = msg.revision;
        setState(s => ({
          ...s,
          content: msg.content,
          revision: msg.revision,
          collaborators: [...s.collaborators, { userId: msg.userId, userName: msg.userName }],
        }));
        onReady?.(msg.content);
        break;
      }

      case 'ack': {
        revisionRef.current = msg.revision;

        if (modeRef.current === 'buffering' && bufferOpRef.current) {
          // Send the buffered op now
          const opToSend = bufferOpRef.current;
          bufferOpRef.current = null;
          pendingOpRef.current = opToSend;
          modeRef.current = 'awaiting';
          sendRaw({ type: 'op', revision: revisionRef.current, op: opToSend });
        } else {
          pendingOpRef.current = null;
          modeRef.current = 'sync';
        }

        setState(s => ({ ...s, revision: msg.revision }));
        break;
      }

      case 'broadcast_op': {
        const serverOp = msg.op;
        revisionRef.current = msg.revision;

        if (modeRef.current === 'sync') {
          // Apply directly
          try {
            const newContent = applyOp(contentRef.current, serverOp);
            contentRef.current = newContent;
            setState(s => ({ ...s, content: newContent, revision: msg.revision }));
          } catch (err) {
            console.error('collab: apply error in sync mode', err);
          }
        } else {
          // We have a pending op. Transform the incoming server op against it.
          // Transform(clientOp, serverOp) → [clientOp', serverOp']
          // We want serverOp' to apply after our pending op.
          try {
            const pending = pendingOpRef.current!;
            const [newPending, serverOpPrime] = transformOp(pending, serverOp);
            pendingOpRef.current = newPending;

            if (modeRef.current === 'buffering' && bufferOpRef.current) {
              const [newBuffer] = transformOp(bufferOpRef.current, serverOp);
              bufferOpRef.current = newBuffer;
            }

            const newContent = applyOp(contentRef.current, serverOpPrime);
            contentRef.current = newContent;
            setState(s => ({ ...s, content: newContent, revision: msg.revision }));
          } catch (err) {
            console.error('collab: transform/apply error in awaiting mode', err);
          }
        }

        // Track collaborator presence
        setState(s => {
          const exists = s.collaborators.some(c => c.userId === msg.userId);
          if (exists) return s;
          return {
            ...s,
            collaborators: [...s.collaborators, { userId: msg.userId, userName: msg.userId }],
          };
        });
        break;
      }

      case 'error': {
        console.error(`collab server error [${msg.code}]: ${msg.message}`);
        setState(s => ({ ...s, error: msg.message }));
        break;
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onReady]);

  // -------------------------------------------------------------------------
  // Send helpers
  // -------------------------------------------------------------------------
  const sendRaw = (msg: object) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg));
    }
  };

  /**
   * Called by the editor whenever the document content changes.
   * Computes the diff, builds an OT op, and feeds it into the state machine.
   */
  const sendEdit = useCallback((newContent: string) => {
    const oldContent = contentRef.current;
    if (newContent === oldContent) return;

    const op = computeOp(oldContent, newContent);
    contentRef.current = newContent;
    setState(s => ({ ...s, content: newContent }));

    switch (modeRef.current) {
      case 'sync':
        pendingOpRef.current = op;
        modeRef.current = 'awaiting';
        sendRaw({ type: 'op', revision: revisionRef.current, op });
        break;

      case 'awaiting':
        bufferOpRef.current = op;
        modeRef.current = 'buffering';
        break;

      case 'buffering':
        // Compose the new op onto the existing buffer
        bufferOpRef.current = bufferOpRef.current
          ? composeOps(bufferOpRef.current, op)
          : op;
        break;
    }
  }, []);

  return {
    ...state,
    sendEdit,
  };
}
