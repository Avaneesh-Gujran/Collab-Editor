package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"time"
)

// documentResponse mirrors the JSON returned by workspace-service
// GET /api/documents/:id.
type documentResponse struct {
	ID        string `json:"id"`
	Title     string `json:"title"`
	Content   string `json:"content"`
	OwnerID   string `json:"owner_id"`
	CreatedAt string `json:"created_at"`
	UpdatedAt string `json:"updated_at"`
}

var (
	workspaceServiceURL = getEnv("WORKSPACE_SERVICE_URL", "http://localhost:3001")

	// collabServiceToken is the service-to-service Bearer token registered in
	// workspace-service's AuthClient serviceTokens map. When set, all document
	// fetches are made as the "collab-service" service account rather than
	// forwarding the end-user's session token.
	collabServiceToken = os.Getenv("COLLAB_SERVICE_TOKEN")

	workspaceHTTPClient = &http.Client{Timeout: 5 * time.Second}
)

// fetchDocument retrieves the content of a document from workspace-service.
//
// It uses the COLLAB_SERVICE_TOKEN for service-to-service authentication when
// available, falling back to the end-user's session token.
//
// Returns the document content string, or an error. A "not found" condition
// is surfaced as a distinct error message so callers can send a specific
// "doc_not_found" error to clients.
func fetchDocument(docID string, userToken string) (string, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	url := fmt.Sprintf("%s/api/documents/%s", workspaceServiceURL, docID)

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return "", fmt.Errorf("fetchDocument: build request: %w", err)
	}

	// Prefer the service token; fall back to the user's session token.
	token := collabServiceToken
	if token == "" {
		token = userToken
	}
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}

	resp, err := workspaceHTTPClient.Do(req)
	if err != nil {
		return "", fmt.Errorf("fetchDocument: http call: %w", err)
	}
	defer resp.Body.Close()

	switch resp.StatusCode {
	case http.StatusOK:
		// fall through to decode

	case http.StatusNotFound:
		return "", fmt.Errorf("fetchDocument: document %q not found", docID)

	case http.StatusUnauthorized, http.StatusForbidden:
		return "", fmt.Errorf("fetchDocument: access denied to document %q (status %d)", docID, resp.StatusCode)

	default:
		return "", fmt.Errorf("fetchDocument: unexpected status %d for document %q", resp.StatusCode, docID)
	}

	var doc documentResponse
	if err := json.NewDecoder(resp.Body).Decode(&doc); err != nil {
		return "", fmt.Errorf("fetchDocument: decode response: %w", err)
	}

	return doc.Content, nil
}
