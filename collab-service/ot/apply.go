package ot

import "fmt"

// Apply applies op to doc and returns the resulting string.
//
// It returns an error if:
//   - op.BaseLen does not match len(doc)
//   - a Retain or Delete component tries to consume beyond the end of doc
//   - not all characters are consumed after all components are processed
//
// NOTE: BaseLen, TargetLen, and component N values are all measured in BYTES,
// matching Go's len(string) semantics. This is correct for ASCII documents.
// For full Unicode support, switch the entire OT layer to rune-indexed slices.
func Apply(doc string, op *Operation) (string, error) {
	if op.BaseLen != len(doc) {
		return "", fmt.Errorf(
			"ot.Apply: doc length %d does not match op.BaseLen %d",
			len(doc), op.BaseLen,
		)
	}

	result := make([]byte, 0, op.TargetLen)
	pos := 0 // byte cursor into doc

	for _, comp := range op.Components {
		switch comp.Type {
		case Retain:
			end := pos + comp.N
			if end > len(doc) {
				return "", fmt.Errorf(
					"ot.Apply: Retain(%d) at pos %d would exceed doc length %d",
					comp.N, pos, len(doc),
				)
			}
			result = append(result, doc[pos:end]...)
			pos = end

		case Insert:
			result = append(result, comp.Text...)
			// pos does not advance — insert is at the current position

		case Delete:
			end := pos + comp.N
			if end > len(doc) {
				return "", fmt.Errorf(
					"ot.Apply: Delete(%d) at pos %d would exceed doc length %d",
					comp.N, pos, len(doc),
				)
			}
			pos = end // skip the deleted characters; do not copy them

		default:
			return "", fmt.Errorf("ot.Apply: unknown component type %d", comp.Type)
		}
	}

	// Every character in doc must be consumed (retained or deleted).
	if pos != len(doc) {
		return "", fmt.Errorf(
			"ot.Apply: %d unconsumed bytes remain after processing all components (pos=%d, len=%d)",
			len(doc)-pos, pos, len(doc),
		)
	}

	return string(result), nil
}
