package main

import (
	"encoding/json"
	"log"
	"time"

	"github.com/gorilla/websocket"
)

const (
	// writeWait is the deadline for a single write to complete.
	writeWait = 10 * time.Second

	// pongWait is how long we wait for a pong before assuming the client
	// is gone.
	pongWait = 60 * time.Second

	// pingPeriod is how often we send pings. Must be less than pongWait.
	pingPeriod = (pongWait * 9) / 10

	// maxMessageSize caps incoming WebSocket frames at 64 KB. A single OT
	// operation should never be anywhere near this limit.
	maxMessageSize = 64 * 1024
)

// Client is the bridge between a single WebSocket connection and its Room.
// One Client is created per connection; two goroutines (readPump, writePump)
// manage the connection for its lifetime.
type Client struct {
	hub  *Hub
	room *Room // set after Hub.register succeeds

	conn *websocket.Conn
	send chan []byte // outbound frames; buffered to absorb brief bursts

	docID     string
	userID    string
	userName  string
	userToken string // raw session token, kept for workspace-service fallback
}

// readPump pumps inbound messages from the WebSocket to the room's incoming
// channel. It runs in its own goroutine per connection.
//
// When the pump exits (connection closed or error) it unregisters the client
// from the hub, which in turn removes it from the room.
func (c *Client) readPump() {
	defer func() {
		c.hub.unregister <- UnregisterRequest{client: c}
		c.conn.Close()
	}()

	c.conn.SetReadLimit(maxMessageSize)
	c.conn.SetReadDeadline(time.Now().Add(pongWait))
	c.conn.SetPongHandler(func(string) error {
		c.conn.SetReadDeadline(time.Now().Add(pongWait))
		return nil
	})

	for {
		_, data, err := c.conn.ReadMessage()
		if err != nil {
			if websocket.IsUnexpectedCloseError(
				err,
				websocket.CloseGoingAway,
				websocket.CloseAbnormalClosure,
				websocket.CloseNormalClosure,
			) {
				log.Printf("client %s (%s): unexpected close: %v", c.userID, c.docID, err)
			}
			return
		}

		// Decode the type discriminator first, then dispatch.
		var env IncomingEnvelope
		if err := json.Unmarshal(data, &env); err != nil {
			log.Printf("client %s: bad envelope: %v", c.userID, err)
			continue
		}

		switch env.Type {
		case MsgTypeOp:
			c.handleOpMessage(data)

		default:
			log.Printf("client %s: unknown message type %q — ignored", c.userID, env.Type)
		}
	}
}

// handleOpMessage decodes an OpMessage frame and forwards it to the room.
func (c *Client) handleOpMessage(data []byte) {
	var m OpMessage
	if err := json.Unmarshal(data, &m); err != nil {
		log.Printf("client %s: bad op message: %v", c.userID, err)
		c.send <- buildErrorMessage("bad_message", "could not parse op message")
		return
	}

	op, err := wireOpToOT(m.Op)
	if err != nil {
		log.Printf("client %s: wire→ot conversion failed: %v", c.userID, err)
		c.send <- buildErrorMessage("bad_op", err.Error())
		return
	}

	msg := ClientMsg{
		client:   c,
		revision: m.Revision,
		op:       op,
	}

	// Non-blocking send to the room. If the buffer is full (room is under heavy
	// load), drop this op and inform the client so it can retry.
	select {
	case c.room.incoming <- msg:
	default:
		log.Printf("room %s incoming buffer full, dropping op from %s", c.docID, c.userID)
		c.send <- buildErrorMessage("server_busy", "operation dropped, please retry")
	}
}

// writePump pumps outbound messages from the send channel to the WebSocket.
// It also sends periodic WebSocket pings to keep the connection alive and to
// detect dead peers. It runs in its own goroutine per connection.
func (c *Client) writePump() {
	ticker := time.NewTicker(pingPeriod)
	defer func() {
		ticker.Stop()
		c.conn.Close()
	}()

	for {
		select {
		case msg, ok := <-c.send:
			c.conn.SetWriteDeadline(time.Now().Add(writeWait))
			if !ok {
				// The hub or room closed the channel — send a WebSocket close
				// frame and exit cleanly.
				c.conn.WriteMessage(websocket.CloseMessage, []byte{})
				return
			}
			if err := c.conn.WriteMessage(websocket.TextMessage, msg); err != nil {
				log.Printf("client %s: write error: %v", c.userID, err)
				return
			}

		case <-ticker.C:
			c.conn.SetWriteDeadline(time.Now().Add(writeWait))
			if err := c.conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				return
			}
		}
	}
}
