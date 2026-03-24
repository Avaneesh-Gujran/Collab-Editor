package main

import (
	"encoding/json"
	"fmt"

	"collab-service/ot"
)

// ---------------------------------------------------------------------------
// Discriminator
// ---------------------------------------------------------------------------

// MsgType is the "type" field present on every WebSocket frame.
type MsgType string

const (
	// Client → Server
	MsgTypeOp MsgType = "op"

	// Server → Client
	MsgTypeWelcome     MsgType = "welcome"
	MsgTypeAck         MsgType = "ack"
	MsgTypeBroadcastOp MsgType = "broadcast_op"
	MsgTypeError       MsgType = "error"
)

// ---------------------------------------------------------------------------
// Client → Server
// ---------------------------------------------------------------------------

// IncomingEnvelope is decoded first to read the discriminator before
// full deserialization.
type IncomingEnvelope struct {
	Type MsgType `json:"type"`
}

// OpMessage is sent by a client to apply an edit to the document.
type OpMessage struct {
	Type     MsgType `json:"type"`     // "op"
	Revision int     `json:"revision"` // server revision the op is based on
	Op       WireOp  `json:"op"`
}

// ---------------------------------------------------------------------------
// Server → Client
// ---------------------------------------------------------------------------

// WelcomeMessage is sent to a client immediately after it joins a room.
// It carries the full document snapshot so the client can start from a
// known state.
type WelcomeMessage struct {
	Type     MsgType `json:"type"`     // "welcome"
	DocID    string  `json:"docId"`
	Content  string  `json:"content"`  // full document text at join time
	Revision int     `json:"revision"` // server revision corresponding to Content
	UserID   string  `json:"userId"`
	UserName string  `json:"userName"`
}

// AckMessage is sent back to the originating client to confirm its op was
// accepted and applied. The client uses the revision to advance its local
// revision counter.
type AckMessage struct {
	Type     MsgType `json:"type"`     // "ack"
	Revision int     `json:"revision"` // new server revision after this op
}

// BroadcastOpMessage is broadcast to all OTHER clients in the room after an
// op is applied. The receiver must apply the op to its local document at the
// given revision.
type BroadcastOpMessage struct {
	Type     MsgType `json:"type"`     // "broadcast_op"
	Revision int     `json:"revision"` // new server revision after this op
	Op       WireOp  `json:"op"`       // transformed op, ready to apply locally
	UserID   string  `json:"userId"`   // who authored the edit
}

// ErrorMessage is sent to a client when the server cannot process a request.
// After sending a fatal error the server closes the connection.
type ErrorMessage struct {
	Type    MsgType `json:"type"`    // "error"
	Code    string  `json:"code"`    // machine-readable code, e.g. "unauthorized"
	Message string  `json:"message"` // human-readable description
}

// ---------------------------------------------------------------------------
// Wire operation types
// ---------------------------------------------------------------------------

// WireOp is the JSON-serialisable form of ot.Operation. We keep it separate
// from the internal type to decouple the wire format from the OT internals.
type WireOp struct {
	BaseLen    int             `json:"baseLen"`
	TargetLen  int             `json:"targetLen"`
	Components []WireComponent `json:"components"`
}

// WireComponent maps directly to ot.Component but uses a string type
// discriminator ("retain", "insert", "delete") for readability over the wire.
type WireComponent struct {
	Type string `json:"type"`           // "retain" | "insert" | "delete"
	N    int    `json:"n,omitempty"`    // for "retain" and "delete"
	Text string `json:"text,omitempty"` // for "insert"
}

// ---------------------------------------------------------------------------
// Conversion helpers
// ---------------------------------------------------------------------------

// wireOpToOT converts a WireOp (from JSON) into an *ot.Operation.
func wireOpToOT(w WireOp) (*ot.Operation, error) {
	op := ot.NewOperation(w.BaseLen)

	for _, wc := range w.Components {
		switch wc.Type {
		case "retain":
			if wc.N <= 0 {
				return nil, fmt.Errorf("wireOpToOT: retain component has non-positive n=%d", wc.N)
			}
			op.Retain(wc.N)
		case "insert":
			if wc.Text == "" {
				return nil, fmt.Errorf("wireOpToOT: insert component has empty text")
			}
			op.Insert(wc.Text)
		case "delete":
			if wc.N <= 0 {
				return nil, fmt.Errorf("wireOpToOT: delete component has non-positive n=%d", wc.N)
			}
			op.Delete(wc.N)
		default:
			return nil, fmt.Errorf("wireOpToOT: unknown component type %q", wc.Type)
		}
	}

	// Override TargetLen with the value the client declared so we carry it
	// faithfully; the Apply function will catch any mismatch.
	op.TargetLen = w.TargetLen

	return op, nil
}

// otToWireOp converts an *ot.Operation into a WireOp for transmission.
func otToWireOp(op *ot.Operation) WireOp {
	wcs := make([]WireComponent, 0, len(op.Components))
	for _, c := range op.Components {
		switch c.Type {
		case ot.Retain:
			wcs = append(wcs, WireComponent{Type: "retain", N: c.N})
		case ot.Insert:
			wcs = append(wcs, WireComponent{Type: "insert", Text: c.Text})
		case ot.Delete:
			wcs = append(wcs, WireComponent{Type: "delete", N: c.N})
		}
	}
	return WireOp{
		BaseLen:    op.BaseLen,
		TargetLen:  op.TargetLen,
		Components: wcs,
	}
}

// ---------------------------------------------------------------------------
// Message builders — return pre-serialised []byte so a single allocation is
// shared when broadcasting the same payload to N clients.
// ---------------------------------------------------------------------------

func buildWelcomeMessage(docID, content string, revision int, userID, userName string) []byte {
	data, _ := json.Marshal(WelcomeMessage{
		Type:     MsgTypeWelcome,
		DocID:    docID,
		Content:  content,
		Revision: revision,
		UserID:   userID,
		UserName: userName,
	})
	return data
}

func buildAckMessage(revision int) []byte {
	data, _ := json.Marshal(AckMessage{
		Type:     MsgTypeAck,
		Revision: revision,
	})
	return data
}

func buildBroadcastOpMessage(revision int, op *ot.Operation, userID string) []byte {
	data, _ := json.Marshal(BroadcastOpMessage{
		Type:     MsgTypeBroadcastOp,
		Revision: revision,
		Op:       otToWireOp(op),
		UserID:   userID,
	})
	return data
}

func buildErrorMessage(code, message string) []byte {
	data, _ := json.Marshal(ErrorMessage{
		Type:    MsgTypeError,
		Code:    code,
		Message: message,
	})
	return data
}
