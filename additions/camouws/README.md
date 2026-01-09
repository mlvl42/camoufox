# CamouWS - Minimal WebSocket Automation Protocol

A lightweight alternative to Juggler/Playwright for basic browser automation.

## Overview

CamouWS provides a simple WebSocket-based protocol for automating Camoufox while keeping all the fingerprinting capabilities intact.

**Key Features:**
- ✅ WebSocket-based (easier than pipes)
- ✅ Minimal API surface (10 commands vs Juggler's 100+)
- ✅ Keeps all Camoufox fingerprinting
- ✅ No Playwright dependency
- ✅ Simple JSON protocol

## Protocol API

### Commands

#### `Browser.getVersion`
Get browser version and user agent.

**Request:**
```json
{
  "id": 1,
  "method": "Browser.getVersion"
}
```

**Response:**
```json
{
  "id": 1,
  "result": {
    "version": "133.0",
    "userAgent": "Mozilla/5.0 ..."
  }
}
```

#### `Page.navigate`
Navigate to a URL.

**Request:**
```json
{
  "id": 2,
  "method": "Page.navigate",
  "params": {
    "url": "https://example.com"
  }
}
```

**Response:**
```json
{
  "id": 2,
  "result": {
    "success": true,
    "url": "https://example.com/"
  }
}
```

#### `Page.evaluate`
Execute JavaScript in the page context.

**Request:**
```json
{
  "id": 3,
  "method": "Page.evaluate",
  "params": {
    "expression": "document.title"
  }
}
```

**Response:**
```json
{
  "id": 3,
  "result": {
    "value": "Example Domain"
  }
}
```

#### `Page.getTitle`
Get current page title.

**Request:**
```json
{
  "id": 4,
  "method": "Page.getTitle"
}
```

**Response:**
```json
{
  "id": 4,
  "result": {
    "title": "Example Domain"
  }
}
```

#### `Page.getURL`
Get current page URL.

**Request:**
```json
{
  "id": 5,
  "method": "Page.getURL"
}
```

**Response:**
```json
{
  "id": 5,
  "result": {
    "url": "https://example.com/"
  }
}
```

#### `Page.querySelector`
Find an element by CSS selector.

**Request:**
```json
{
  "id": 6,
  "method": "Page.querySelector",
  "params": {
    "selector": "h1"
  }
}
```

**Response:**
```json
{
  "id": 6,
  "result": {
    "found": true,
    "tagName": "H1",
    "textContent": "Example Domain"
  }
}
```

#### `Page.click`
Click an element by CSS selector.

**Request:**
```json
{
  "id": 7,
  "method": "Page.click",
  "params": {
    "selector": "#submit-button"
  }
}
```

**Response:**
```json
{
  "id": 7,
  "result": {
    "success": true
  }
}
```

#### `Page.type`
Type text into an input element.

**Request:**
```json
{
  "id": 8,
  "method": "Page.type",
  "params": {
    "selector": "#username",
    "text": "myuser"
  }
}
```

**Response:**
```json
{
  "id": 8,
  "result": {
    "success": true
  }
}
```

#### `Page.screenshot`
Capture a screenshot.

**Request:**
```json
{
  "id": 9,
  "method": "Page.screenshot"
}
```

**Response:**
```json
{
  "id": 9,
  "result": {
    "screenshot": "data:image/png;base64,iVBORw0KG..."
  }
}
```

### Error Response

```json
{
  "id": 123,
  "error": {
    "message": "Element not found: #missing",
    "stack": "..."
  }
}
```

## Usage

### 1. Launch Camoufox with CamouWS

```python
from camoufox import Camoufox

# Launch with WebSocket protocol instead of Juggler
browser = Camoufox(
    config={
        'navigator.userAgent': 'Custom UA',
        'screen.width': 1920,
        'screen.height': 1080
    },
    os='windows',
    # Add --camou-ws flag
    firefox_args=['--camou-ws', '9222']
)
```

### 2. Connect with WebSocket Client

See `examples/` directory for client implementations in:
- Python (websockets library)
- JavaScript/Node.js (ws library)
- Any language with WebSocket support

## Integration

### Option 1: Patch Firefox Build

Add to `moz.build` in the root:

```python
DIRS += ["additions/camouws"]
```

### Option 2: Manual Install (Development)

Copy `CamouWS.sys.mjs` to Firefox's modules directory and register the component manually.

## Advantages over Juggler

| Feature | Juggler | CamouWS |
|---------|---------|---------|
| Protocol Complexity | 100+ commands | 10 commands |
| Transport | Pipes (FD 3/4) | WebSocket |
| Dependencies | Playwright required | None |
| Learning Curve | Steep | Minimal |
| Use Case | Full automation | Simple scripts |

## Limitations

- Single tab support (always uses selected tab)
- No advanced features (network interception, downloads, etc.)
- No worker/iframe isolation
- Basic screenshot only

For advanced automation, use Juggler/Playwright instead.

## Examples

See `examples/` directory for full working examples.

## License

MPL-2.0 (same as Firefox)
