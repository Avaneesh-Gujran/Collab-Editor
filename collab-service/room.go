package main

import (
	"log"

	"collab-service/ot"
)

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

// HistoryEntry records a single operation that was applied to the document,
// together with the server revision it produced. history[i] is the op that
// advanced the document from revision i to revision i+1.
type HistoryEntry struct {
	revision int
	op       *ot.Operation
}

// ClientMsg carries an operation from a client's readPump to the room.
type ClientMsg struct {
	client   *Client
	revision int          // server revision the client believes its op is based on
	op       *ot.Operation
}

// ---------------------------------------------------------------------------
// Room
// ---------------------------------------------------------------------------

// Room manages the collaborative state of a single document. All mutable
// fields (doc, revision, history, clients) are ONLY accessed inside room.run(),
// so no mutex is required for them.
type Room struct {
	docID string

	// Document state — only touched inside run()
	doc      string         // current document content
	revision int            // monotonically increasing; 0 = initial state
	history  []HistoryEntry // history[i].op moved the doc from rev i → i+1

	// Connected clients — only touched inside run()
	clients map[*Client]struct{}

	// Channels used to communicate with the room goroutine
	join     chan *Client  // register a new client
	leave    chan *Client  // unregister a client
	incoming chan ClientMsg // operations arriving from clients
}

// newRoom creates a Room with the given initial document content.
func newRoom(docID, initialContent string) *Room {
	return &Room{
		docID:    docID,
		doc:      initialContent,
		revision: 0,
		history:  make([]HistoryEntry, 0),
		clients:  make(map[*Client]struct{}),
		join:     make(chan *Client, 16),
		leave:    make(chan *Client, 16),
		incoming: make(chan ClientMsg, 256),
	}
}

// run is the room goroutine. It must be started with go room.run().
// It is the sole owner of the document state; no other goroutine may touch
// room.doc, room.revision, room.history, or room.clients.
func (r *Room) run() {
	log.Printf("room %s: started (initial revision %d)", r.docID, r.revision)

	for {
		select {

		// --- A new client has connected and joined this room ---
		case c := <-r.join:
			r.clients[c] = struct{}{}
			// Send the current document snapshot so the client starts in sync.
			c.send <- buildWelcomeMessage(r.docID, r.doc, r.revision, c.userID, c.userName)
			log.Printf("room %s: client %s joined (%d total)", r.docID, c.userID, len(r.clients))

		// --- A client has disconnected ---
		case c := <-r.leave:
			if _, ok := r.clients[c]; ok {
				delete(r.clients, c)
				// Closing the send channel signals writePump to send a close
				// frame and exit. This is the idiomatic gorilla/websocket pattern.
				close(c.send)
				log.Printf("room %s: client %s left (%d remaining)", r.docID, c.userID, len(r.clients))
			}

		// --- An operation arrived from a client ---
		case msg := <-r.incoming:
			r.handleOp(msg)
		}
	}
}

// ---------------------------------------------------------------------------
// OT Server Algorithm
// ---------------------------------------------------------------------------

// handleOp applies the OT server algorithm to an incoming client operation.
//
// The algorithm:
//
//  1. Validate that the client's revision is within [0, r.revision].
//  2. Transform the incoming op against every op in history that the client
//     has not yet seen (history[msg.revision:]).  The client op is always
//     passed as argument 'a' to Transform so that it takes priority on
//     positional ties (standard OT convention).
//  3. Apply the transformed op to the document.
//  4. Append to history and increment revision.
//  5. Send ACK to the originating client.
//  6. Broadcast the transformed op to all other clients.
//
// This function runs exclusively inside room.run(), so it may safely read and
// write all room fields.
func (r *Room) handleOp(msg ClientMsg) {
	// Step 1 — Validate revision
	if msg.revision < 0 || msg.revision > r.revision {
		log.Printf("room %s: invalid revision %d from client %s (server at %d)",
			r.docID, msg.revision, msg.client.userID, r.revision)
		select {
		case msg.client.send <- buildErrorMessage("invalid_revision",
			"client revision is out of range"):
		default:
		}
		return
	}

	// Step 2 — Transform the incoming op against the history gap
	//
	// history[msg.revision:] contains every op applied since the client last
	// synced. We transform the client's op against each of them in order,
	// accumulating the result so it applies cleanly to the current document.
	incoming := msg.op
	for _, entry := range r.history[msg.revision:] {
		transformed, _, err := ot.Transform(incoming, entry.op)
		if err != nil {
			log.Printf("room %s: transform error for client %s: %v",
				r.docID, msg.client.userID, err)
			select {
			case msg.client.send <- buildErrorMessage("transform_error", err.Error()):
			default:
			}
			return
		}
		incoming = transformed
	}

	// Step 3 — Apply the (now conflict-free) op to the document
	newDoc, err := ot.Apply(r.doc, incoming)
	if err != nil {
		log.Printf("room %s: apply error for client %s: %v",
			r.docID, msg.client.userID, err)
		select {
		case msg.client.send <- buildErrorMessage("apply_error", err.Error()):
		default:
		}
		return
	}

	// Step 4 — Commit the change
	r.doc = newDoc
	r.revision++
	r.history = append(r.history, HistoryEntry{
		revision: r.revision,
		op:       incoming,
	})

	log.Printf("room %s: applied op from %s → revision %d (doc len %d)",
		r.docID, msg.client.userID, r.revision, len(r.doc))

	// Step 5 — Acknowledge the originating client
	select {
	case msg.client.send <- buildAckMessage(r.revision):
	default:
		log.Printf("room %s: ACK to %s dropped (send buffer full)", r.docID, msg.client.userID)
	}

	// Step 6 — Broadcast the transformed op to all other clients
	//
	// Pre-serialise once, then share the same []byte across all sends.
	// Non-blocking select: if a client's send buffer is full we drop the
	// broadcast for that client rather than blocking the room goroutine.
	// A full buffer indicates the client is too slow; the MVP accepts this
	// trade-off (the client will need to reconnect to resync).
	broadcastPayload := buildBroadcastOpMessage(r.revision, incoming, msg.client.userID)
	for c := range r.clients {
		if c == msg.client {
			continue // don't echo back to the sender
		}
		select {
		case c.send <- broadcastPayload:
		default:
			log.Printf("room %s: broadcast to %s dropped (send buffer full)", r.docID, c.userID)
		}
	}
}
