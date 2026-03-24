package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"time"
)

// AuthUser mirrors the user object returned by auth-service GET /api/auth/me.
type AuthUser struct {
	ID    string `json:"id"`
	Email string `json:"email"`
	Name  string `json:"name"`
	Role  string `json:"role"`
}

var (
	authServiceURL = getEnv("AUTH_SERVICE_URL", "http://localhost:3002")

	authHTTPClient = &http.Client{Timeout: 5 * time.Second}
)

// verifyToken calls auth-service and returns the authenticated user.
//
// Return values:
//   - (*AuthUser, nil)  — token is valid, user is authenticated
//   - (nil, nil)        — token is missing or invalid (not a network error)
//   - (nil, err)        — network or decode failure; treat as service unavailable
func verifyToken(ctx context.Context, token string) (*AuthUser, error) {
	if token == "" {
		return nil, nil
	}

	req, err := http.NewRequestWithContext(
		ctx,
		http.MethodGet,
		authServiceURL+"/api/auth/me",
		nil,
	)
	if err != nil {
		return nil, fmt.Errorf("verifyToken: build request: %w", err)
	}
	req.Header.Set("Authorization", "Bearer "+token)

	resp, err := authHTTPClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("verifyToken: http call: %w", err)
	}
	defer resp.Body.Close()

	// Any non-200 response from the auth service means the token is invalid
	// (e.g. 401 for expired/unknown session). Do not treat this as an error.
	if resp.StatusCode != http.StatusOK {
		return nil, nil
	}

	var body struct {
		User *AuthUser `json:"user"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&body); err != nil {
		return nil, fmt.Errorf("verifyToken: decode response: %w", err)
	}

	// body.User == nil means the auth service confirmed "no user" (logged out).
	return body.User, nil
}

// getEnv returns the value of the environment variable named by key, or
// fallback if it is not set or empty.
func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
