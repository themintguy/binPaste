# binPaste API Documentation

Base URL (local): `http://localhost:3131`

All JSON endpoints expect and return `Content-Type: application/json` unless noted otherwise.

---

## Endpoints

### 1. Server Status
Check if the server is running.

- **Method & Path:** `GET /`
- **Response (`200 OK`):**
```json
{
  "status": "ok"
}
```

---

### 2. Health Check (Database)
Verify server and PostgreSQL connectivity (`SELECT 1`).

- **Method & Path:** `GET /api/healthz`
- **Responses:**
  - `200 OK`
    ```json
    {
      "ok": true
    }
    ```
  - `500 Internal Server Error`
    ```json
    {
      "ok": false
    }
    ```

**Example:**
```bash
curl http://localhost:3131/api/healthz
```

---

### 3. Create a Paste
Create a new text paste with optional TTL (time-to-live) and/or maximum view limit, and receive a unique shareable URL.

- **Method & Path:** `POST /api/pastes`
- **Request Body:**

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `content` | `string` | Yes | Non-empty text content (whitespace-only is rejected). |
| `ttl_seconds` | `integer` | No | Expiration time in seconds from creation (`>= 1`). |
| `max_views` | `integer` | No | Maximum number of times the paste can be viewed (`>= 1`). |

- **Responses:**
  - `201 Created`
    ```json
    {
      "id": "aB3dE9_x",
      "url": "http://localhost:3131/p/aB3dE9_x"
    }
    ```
  - `400 Bad Request` — Validation error or malformed JSON:
    ```json
    {
      "error": "content is required and must be a non-empty string"
    }
    ```
    Other possible `400` messages:
    - `"ttl_seconds must be an integer >= 1"`
    - `"max_views must be an integer >= 1"`
    - `"Invalid JSON payload"`

**Examples:**
```bash
# Simple paste (no expiration)
curl -X POST http://localhost:3131/api/pastes \
  -H "Content-Type: application/json" \
  -d '{"content": "hello world"}'

# Paste expiring in 60 seconds OR after 3 views
curl -X POST http://localhost:3131/api/pastes \
  -H "Content-Type: application/json" \
  -d '{"content": "secret note", "ttl_seconds": 60, "max_views": 3}'
```

---

### 4. Retrieve a Paste (JSON)
Fetch a paste's content. Each successful request atomically increments `view_count` in PostgreSQL. Once `expires_at` has passed or `view_count` reaches `max_views`, the paste is no longer accessible.

- **Method & Path:** `GET /api/pastes/:id`
- **Optional Headers (Test Mode only):**
  - `x-test-now-ms`: Epoch milliseconds used as the current time when `TEST_MODE=1`.
- **Responses:**
  - `200 OK`
    ```json
    {
      "id": "aB3dE9_x",
      "content": "secret note",
      "remaining_views": 2,
      "expires_at": "2026-12-18T13:35:00.000Z"
    }
    ```
    - `remaining_views` is `null` if `max_views` was not set.
    - `expires_at` is `null` if `ttl_seconds` was not set.
  - `404 Not Found` — Paste does not exist, has expired, or has reached its view limit:
    ```json
    {
      "error": "Paste not found or expired"
    }
    ```

**Example:**
```bash
curl http://localhost:3131/api/pastes/aB3dE9_x
```

---

### 5. View a Paste (HTML)
Render a paste directly as an HTML page (`<pre>` with escaped HTML entities to prevent XSS). Counts as a view and enforces TTL and `max_views` atomically.

- **Method & Path:** `GET /p/:id`
- **Responses:**
  - `200 OK` — `text/html` containing the escaped paste content inside `<pre>...</pre>`.
  - `404 Not Found` — `text/html` (`404 - Paste not found or expired`).

**Example:**
```bash
curl http://localhost:3131/p/aB3dE9_x
```

---

## Error Responses Summary

| Status | Meaning | Example Body |
| :--- | :--- | :--- |
| `400` | Validation error or malformed JSON | `{"error": "..."}` |
| `404` | Paste not found, expired, or unknown route | `{"error": "Paste not found or expired"}` / `{"error": "Not found"}` |
| `500` | Unexpected server or database error | `{"error": "Internal server error"}` |
