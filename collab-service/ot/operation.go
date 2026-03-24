package ot

// OpType represents the type of an OT operation component.
type OpType int

const (
	Retain OpType = iota
	Insert
	Delete
)

// Component is a single unit in an OT operation.
type Component struct {
	Type OpType
	N    int    // character count for Retain/Delete
	Text string // text for Insert
}

// Operation is an ordered sequence of components that transforms a document.
type Operation struct {
	Components []Component
	BaseLen    int // expected length of the document before applying
	TargetLen  int // length of the document after applying
}

// NewOperation creates an empty operation.
func NewOperation(baseLen int) *Operation {
	return &Operation{BaseLen: baseLen, TargetLen: baseLen}
}

// Retain keeps n characters unchanged.
func (op *Operation) Retain(n int) *Operation {
	if n <= 0 {
		return op
	}
	op.Components = append(op.Components, Component{Type: Retain, N: n})
	return op
}

// Insert adds text at the current position.
func (op *Operation) Insert(text string) *Operation {
	if text == "" {
		return op
	}
	op.Components = append(op.Components, Component{Type: Insert, Text: text})
	op.TargetLen += len(text)
	return op
}

// Delete removes n characters at the current position.
func (op *Operation) Delete(n int) *Operation {
	if n <= 0 {
		return op
	}
	op.Components = append(op.Components, Component{Type: Delete, N: n})
	op.TargetLen -= n
	return op
}
