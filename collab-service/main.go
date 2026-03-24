package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"time"

	"github.com/gorilla/websocket"
)

var upgrader = websocket.Upgrader{
	// Allow all origins in development. In production, replace this with an
	// explicit origin allowlist.
	CheckOrigin:     func(r *http.Request) bool { return true },
	ReadBufferSize:  4096,
	WriteBufferSize: 4096,
}

func main() {
	hub := NewHub()
	go hub.run()

	port := getEnv("PORT", "3003")

	http.HandleFunc("/health", handleHealth)
	http.HandleFunc("/ws", makeHandleWebSocket(hub))

	log.Printf("collab-service running on port %s", port)
	log.Fatal(http.ListenAndServe(fmt.Sprintf(":%s", port), nil))
}

// handleHealth returns a simple JSON health check response.
func handleHealth(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{
		"status":  "ok",
		"service": "collab-service",
	})
}

// makeHandleWebSocket returns the HTTP handler for the /ws endpoint. It
// closes over the Hub so that all connections share the same room registry.
//
// Connection flow:
//  1. Extract ?doc= and ?token= query parameters.
//  2. Authenticate the token against auth-service BEFORE the WebSocket
//     upgrade. This allows the server to return a plain HTTP 401, which is
//     far easier for clients to handle than a close frame post-upgrade.
//  3. Upgrade the connection to WebSocket.
//  4. Register the client with the Hub (which may trigger a document fetch).
//  5. Start readPump and writePump goroutines.
func makeHandleWebSocket(hub *Hub) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {

		// --- Step 1: Extract parameters ---
		docID := r.URL.Query().Get("doc")
		token := r.URL.Query().Get("token")

		if docID == "" {
			http.Error(w, `{"error":"missing doc parameter"}`, http.StatusBadRequest)
			return
		}

		// --- Step 2: Authenticate BEFORE upgrade ---
		ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
		defer cancel()

		user, err := verifyToken(ctx, token)
		if err != nil {
			log.Printf("ws auth: verifyToken error for doc %q: %v", docID, err)
			http.Error(w, `{"error":"authentication service unavailable"}`, http.StatusServiceUnavailable)
			return
		}
		if user == nil {
			http.Error(w, `{"error":"unauthorized"}`, http.StatusUnauthorized)
			return
		}

		// --- Step 3: Upgrade to WebSocket ---
		conn, err := upgrader.Upgrade(w, r, nil)
		if err != nil {
			// Upgrade writes its own HTTP error response on failure.
			log.Printf("ws upgrade error for user %s on doc %q: %v", user.ID, docID, err)
			return
		}

		// --- Step 4: Build Client and register with Hub ---
		client := &Client{
			hub:       hub,
			conn:      conn,
			send:      make(chan []byte, 256),
			docID:     docID,
			userID:    user.ID,
			userName:  user.Name,
			userToken: token,
		}

		resultCh := make(chan *Room, 1)
		hub.register <- RegisterRequest{client: client, result: resultCh}
		room := <-resultCh

		if room == nil {
			// Document not found or fetch failed. Send a WebSocket error frame
			// before closing — the upgrade already succeeded so we cannot use
			// plain HTTP here.
			conn.WriteMessage(
				websocket.TextMessage,
				buildErrorMessage("doc_not_found", "could not load document"),
			)
			conn.Close()
			return
		}

		client.room = room

		// --- Step 5: Start pumps ---
		// writePump must start before readPump so the send channel is drained
		// even if readPump writes to it immediately (e.g. on a bad message).
		go client.writePump()
		go client.readPump()
		// The HTTP handler returns here; the connection lifetime is owned by
		// readPump and writePump.
	}
}
