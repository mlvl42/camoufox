# CamouWS Integration Guide

This guide explains how to integrate CamouWS into the Camoufox build.

## Quick Start (For Testing)

The simplest way to test CamouWS without modifying the build system:

### 1. Manual Component Registration

After building Camoufox, manually register the component by adding to `browser/omni.ja`:

```bash
cd /path/to/firefox/build/browser
unzip -q omni.ja -d omni_temp
cp /path/to/CamouWS.sys.mjs omni_temp/modules/
zip -qr omni.ja omni_temp/
rm -rf omni_temp
```

### 2. Launch with Flag

```bash
./firefox --camou-ws 9222
```

## Proper Integration (Build System)

For a permanent integration into Camoufox:

### Option 1: Add to Root moz.build

Create a patch file: `patches/camouws-integration.patch`

```diff
diff --git a/toolkit/components/moz.build b/toolkit/components/moz.build
index abc123..def456 100644
--- a/toolkit/components/moz.build
+++ b/toolkit/components/moz.build
@@ -100,6 +100,7 @@ DIRS += [
     "telemetry",
     "terminator",
     "translation",
+    "../../additions/camouws",
 ]
```

### Option 2: Add alongside Juggler

If Juggler is integrated, add CamouWS similarly.

Check where Juggler's jar is registered in `browser/installer/package-manifest.in`:

```diff
diff --git a/browser/installer/package-manifest.in b/browser/installer/package-manifest.in
index abc123..def456 100644
--- a/browser/installer/package-manifest.in
+++ b/browser/installer/package-manifest.in
@@ -103,6 +103,9 @@
 @RESPATH@/chrome/juggler@JAREXT@
 @RESPATH@/chrome/juggler.manifest

+@RESPATH@/chrome/camouws@JAREXT@
+@RESPATH@/chrome/camouws.manifest
+
 ; Modules
 @RESPATH@/browser/modules/*
```

## Build Steps

After adding the integration patch:

```bash
# Apply all patches
make apply

# Build Firefox
make build

# Test
make run ARGS="--camou-ws 9222"
```

## Python Launcher Integration

Update `pythonlib/camoufox/utils.py` to support WebSocket mode:

```python
def launch_options(
    config: Optional[Dict[str, Any]] = None,
    os: Union[str, List[str]] = ...,
    # ... existing params
    use_websocket: bool = False,  # NEW
    ws_port: int = 9222,  # NEW
) -> dict:
    """Generate launch options for Camoufox."""

    # ... existing code

    # Add WebSocket args if requested
    if use_websocket:
        args.append('--camou-ws')
        args.append(str(ws_port))
    else:
        # Use Juggler (default)
        args.append('--juggler-pipe')

    return {
        'executablePath': firefox_path,
        'args': args,
        'env': env_vars,
        # ...
    }
```

Then users can choose:

```python
from camoufox import Camoufox

# Option 1: Juggler/Playwright (default)
browser = Camoufox(config={...})

# Option 2: WebSocket (CamouWS)
browser = Camoufox(
    config={...},
    use_websocket=True,
    ws_port=9222
)
```

## Testing

### 1. Verify Component Registration

```bash
./firefox --camou-ws 9222 2>&1 | grep -i camouws
```

You should see:
```
[CamouWS] Server started on port 9222
[CamouWS] Listening on ws://localhost:9222
```

### 2. Test Connection

```python
import websocket
ws = websocket.create_connection("ws://localhost:9222")
ws.send('{"id": 1, "method": "Browser.getVersion"}')
print(ws.recv())
ws.close()
```

### 3. Run Example Client

```bash
cd additions/camouws/examples
python example_client.py
```

## Troubleshooting

### Component Not Found

If you get "component not found" errors:

1. Check that `components.conf` is properly registered
2. Verify `moz.build` includes `XPCOM_MANIFESTS`
3. Ensure the component is packaged in `browser/installer/package-manifest.in`

### WebSocket Connection Refused

1. Check Firefox is running with `--camou-ws` flag
2. Verify port is not in use: `lsof -i :9222`
3. Check Firefox console for startup errors

### Handshake Fails

The WebSocket handshake implementation is simplified. If it fails:

1. Use a WebSocket library (not raw sockets)
2. Check browser console for errors
3. Test with a different WebSocket client

## Security Notes

- WebSocket server binds to `127.0.0.1` (localhost only)
- No authentication (assumes local use only)
- For production, add authentication tokens

## Performance

CamouWS uses Firefox's main thread for command execution. For heavy automation:

- Batch commands when possible
- Use `Page.evaluate()` to run complex operations in the page context
- Consider worker threads for long-running operations

## Limitations vs Juggler

CamouWS is intentionally minimal. It does NOT support:

- Multi-tab/multi-window management
- Network interception
- Request/response modification
- Download management
- Video recording
- Advanced input (drag & drop, file upload)
- Worker/ServiceWorker control
- Cross-process navigation handling

For these features, use Juggler/Playwright instead.

## Roadmap

Potential future enhancements:

- [ ] Multi-tab support
- [ ] Basic network monitoring
- [ ] File upload
- [ ] Better screenshot options (full page, element)
- [ ] Authentication/security
- [ ] Performance monitoring
- [ ] Event streaming (page load, console, etc.)

## Contributing

Improvements welcome! Keep the protocol minimal and focused.

## License

MPL-2.0 (same as Firefox)
