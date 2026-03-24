package ot

import "fmt"

// Transform takes two concurrent operations a and b (both applied to the same
// document state) and returns a' and b' such that:
//
//	apply(apply(doc, a), b') == apply(apply(doc, b), a')
func Transform(a, b *Operation) (aPrime, bPrime *Operation, err error) {
	if a.BaseLen != b.BaseLen {
		return nil, nil, fmt.Errorf("base lengths differ: %d vs %d", a.BaseLen, b.BaseLen)
	}

	aPrime = NewOperation(b.TargetLen)
	bPrime = NewOperation(a.TargetLen)

	ai, bi := 0, 0

	for ai < len(a.Components) || bi < len(b.Components) {
		aComp := getComp(a, ai)
		bComp := getComp(b, bi)

		// Insert from a takes priority
		if aComp != nil && aComp.Type == Insert {
			aPrime.Insert(aComp.Text)
			bPrime.Retain(len(aComp.Text))
			ai++
			continue
		}

		// Insert from b
		if bComp != nil && bComp.Type == Insert {
			aPrime.Retain(len(bComp.Text))
			bPrime.Insert(bComp.Text)
			bi++
			continue
		}

		if aComp == nil || bComp == nil {
			break
		}

		aLen := compLen(aComp)
		bLen := compLen(bComp)
		minLen := min(aLen, bLen)

		switch {
		case aComp.Type == Retain && bComp.Type == Retain:
			aPrime.Retain(minLen)
			bPrime.Retain(minLen)

		case aComp.Type == Delete && bComp.Type == Delete:
			// Both delete the same region — skip

		case aComp.Type == Delete && bComp.Type == Retain:
			aPrime.Delete(minLen)

		case aComp.Type == Retain && bComp.Type == Delete:
			bPrime.Delete(minLen)
		}

		// Consume minLen from both sides
		ai, a = consumeComp(a, ai, aComp, minLen)
		bi, b = consumeComp(b, bi, bComp, minLen)
	}

	return aPrime, bPrime, nil
}

func getComp(op *Operation, i int) *Component {
	if i >= len(op.Components) {
		return nil
	}
	return &op.Components[i]
}

func compLen(c *Component) int {
	switch c.Type {
	case Retain, Delete:
		return c.N
	case Insert:
		return len(c.Text)
	default:
		return 0
	}
}

func consumeComp(op *Operation, i int, c *Component, n int) (int, *Operation) {
	l := compLen(c)
	if n >= l {
		return i + 1, op
	}
	// Split: reduce the component by n
	switch c.Type {
	case Retain:
		op.Components[i] = Component{Type: Retain, N: l - n}
	case Delete:
		op.Components[i] = Component{Type: Delete, N: l - n}
	case Insert:
		op.Components[i] = Component{Type: Insert, Text: c.Text[n:]}
	}
	return i, op
}

func min(a, b int) int {
	if a < b {
		return a
	}
	return b
}
