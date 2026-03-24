package main

import "log"

// ---------------------------------------------------------------------------
// Request types sent to the Hub goroutine
// ---------------------------------------------------------------------------

// RegisterRequest is sent on hub.register when a new client wants to join a
// room. The hub replies on the result channel with the *Room pointer (or nil
// if the document could not be loaded).
type RegisterRequest struct {
	client *Client
	result chan *Room
}

// UnregisterRequest is sent on hub.unregister when a client disconnects.
type UnregisterRequest struct {
	client *Client
}

// ---------------------------------------------------------------------------
// Hub
// ---------------------------------------------------------------------------

// Hub owns the lifecycle of all active rooms. It is the single point of truth
// for which documents are currently being edited and by whom.
//
// All accesses to hub.rooms happen exclusively inside hub.run(), which means
// no mutex is needed for that map.
type Hub struct {
	// rooms maps documentID → *Room.
	// Only accessed inside run().
	rooms map[string]*Room

	register   chan RegisterRequest
	unregister chan UnregisterRequest
}

// NewHub creates and returns an uninitialised Hub. Call go hub.run() to start
// the hub goroutine before sending any requests to it.
func NewHub() *Hub {
	return &Hub{
		rooms:      make(map[string]*Room),
		register:   make(chan RegisterRequest),
		unregister: make(chan UnregisterRequest),
	}
}

// run is the Hub goroutine. It handles room creation and client routing.
// It must be started with go hub.run().
func (h *Hub) run() {
	log.Println("hub: started")

	for {
		select {

		// --- New client wants to join a document room ---
		case req := <-h.register:
			c := req.client
			room, exists := h.rooms[c.docID]

			if !exists {
				// First client for this document — fetch it from workspace-service
				// and create the room. This is done synchronously inside hub.run()
				// to serialise room creation and avoid TOCTOU races where two
				// clients simultaneously try to create the same room.
				content, err := fetchDocument(c.docID, c.userToken)
				if err != nil {
					log.Printf("hub: fetchDocument(%q) failed: %v", c.docID, err)
					req.result <- nil // signals: client should be rejected
					continue
				}

				room = newRoom(c.docID, content)
				h.rooms[c.docID] = room
				go room.run()
				log.Printf("hub: created room for document %q", c.docID)
			}

			// Queue the client for admission into the room. The room.run()
			// goroutine will send the welcome message once it processes the join.
			room.join <- c
			req.result <- room

		// --- A client has disconnected ---
		case req := <-h.unregister:
			c := req.client
			if room, ok := h.rooms[c.docID]; ok {
				room.leave <- c
			}
			// MVP: rooms are never garbage-collected. Even an empty room keeps
			// its goroutine running and its document state in memory. This is
			// acceptable for a demo; production would track client count and
			// shut down idle rooms after a grace period.
		}
	}
}
