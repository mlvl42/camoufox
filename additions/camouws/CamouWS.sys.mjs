/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * CamouWS - Minimal WebSocket Automation Protocol
 *
 * A lightweight alternative to Juggler for basic browser automation.
 * Keeps Camoufox fingerprinting, replaces Playwright/Juggler with simple WebSocket API.
 */

const { ServerSocket } = ChromeUtils.importESModule("resource://gre/modules/ServerSocket.sys.mjs");

const Cc = Components.classes;
const Ci = Components.interfaces;
const Cu = Components.utils;

export class CamouWS {
  get classDescription() { return "CamouWS WebSocket Automation"; }
  get classID() { return Components.ID('{a1b2c3d4-e5f6-4a5b-8c9d-0e1f2a3b4c5d}'); }
  get contractID() { return "@mozilla.org/remote/camouws;1"; }
  get QueryInterface() {
    return ChromeUtils.generateQI([Ci.nsICommandLineHandler, Ci.nsIObserver]);
  }
  get helpInfo() {
    return "  --camou-ws <port>    Enable CamouWS automation on specified port (default: 9222)\n";
  }

  handle(cmdLine) {
    cmdLine.handleFlag("camou-ws", false);
  }

  async observe(subject, topic) {
    switch (topic) {
      case "profile-after-change":
        Services.obs.addObserver(this, "command-line-startup");
        break;

      case "command-line-startup":
        Services.obs.removeObserver(this, topic);
        const cmdLine = subject;

        // Check for --camou-ws flag
        const wsFlag = cmdLine.handleFlag('camou-ws', false);
        if (!wsFlag)
          return;

        // Get port from arguments (default 9222)
        let port = 9222;
        try {
          const portArg = cmdLine.handleFlagWithParam('camou-ws', false);
          if (portArg) {
            port = parseInt(portArg, 10);
          }
        } catch (e) {
          // Use default port
        }

        Services.obs.addObserver(this, "final-ui-startup");
        this._port = port;
        break;

      case "final-ui-startup":
        Services.obs.removeObserver(this, topic);
        this._startServer();
        break;
    }
  }

  _startServer() {
    const server = new WebSocketServer(this._port);
    server.start();
    console.log(`[CamouWS] Server started on port ${this._port}`);
  }
}

/**
 * WebSocket Server Implementation
 */
class WebSocketServer {
  constructor(port) {
    this.port = port;
    this.clients = new Set();
    this.messageId = 0;
  }

  start() {
    try {
      this.serverSocket = new ServerSocket(this.port, { loopbackOnly: true }, -1);
      this.serverSocket.asyncListen(this);
      console.log(`[CamouWS] Listening on ws://localhost:${this.port}`);
    } catch (e) {
      console.error(`[CamouWS] Failed to start server:`, e);
    }
  }

  // ServerSocket listener
  onSocketAccepted(serverSocket, transport) {
    const client = new WebSocketClient(transport, this);
    this.clients.add(client);
  }

  onStopListening(serverSocket, status) {
    console.log(`[CamouWS] Server stopped`);
  }

  removeClient(client) {
    this.clients.delete(client);
  }
}

/**
 * WebSocket Client Handler
 */
class WebSocketClient {
  constructor(transport, server) {
    this.transport = transport;
    this.server = server;
    this.inputStream = transport.openInputStream(0, 0, 0);
    this.outputStream = transport.openOutputStream(0, 0, 0);
    this.scriptableInputStream = Cc["@mozilla.org/scriptableinputstream;1"]
      .createInstance(Ci.nsIScriptableInputStream);
    this.scriptableInputStream.init(this.inputStream);

    this.asyncInputStream = this.inputStream.QueryInterface(Ci.nsIAsyncInputStream);
    this.asyncInputStream.asyncWait(this, 0, 0, Services.tm.currentThread);

    this._performHandshake();
  }

  // WebSocket handshake (simplified)
  _performHandshake() {
    // Read HTTP request
    let available = this.scriptableInputStream.available();
    if (available > 0) {
      let data = this.scriptableInputStream.read(available);

      // Extract WebSocket key
      const keyMatch = data.match(/Sec-WebSocket-Key:\s*(.+)/);
      if (!keyMatch) {
        this.close();
        return;
      }

      const key = keyMatch[1].trim();
      const acceptKey = this._generateAcceptKey(key);

      // Send WebSocket handshake response
      const response = [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${acceptKey}`,
        '',
        ''
      ].join('\r\n');

      this._writeRaw(response);
      this.handshakeComplete = true;

      // Start reading WebSocket frames
      this._readFrames();
    }
  }

  _generateAcceptKey(key) {
    const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
    const hash = Cu.generateQI([Ci.nsICryptoHash]);
    const converter = Cc["@mozilla.org/intl/scriptableunicodeconverter"]
      .createInstance(Ci.nsIScriptableUnicodeConverter);
    converter.charset = "UTF-8";

    const data = converter.convertToByteArray(key + GUID);
    const hasher = Cc["@mozilla.org/security/hash;1"]
      .createInstance(Ci.nsICryptoHash);
    hasher.init(Ci.nsICryptoHash.SHA1);
    hasher.update(data, data.length);

    return hasher.finish(true); // base64
  }

  _readFrames() {
    // For simplicity, using nsIAsyncInputStream callback
    this.asyncInputStream.asyncWait(this, 0, 0, Services.tm.currentThread);
  }

  // nsIInputStreamCallback
  onInputStreamReady(stream) {
    try {
      const available = this.scriptableInputStream.available();
      if (available === 0) {
        this.close();
        return;
      }

      const frame = this._readWebSocketFrame();
      if (frame) {
        this._handleMessage(frame.payload);
      }

      // Continue reading
      this._readFrames();
    } catch (e) {
      console.error("[CamouWS] Error reading frame:", e);
      this.close();
    }
  }

  _readWebSocketFrame() {
    try {
      const available = this.scriptableInputStream.available();
      if (available < 2) return null;

      // Read first 2 bytes
      const byte1 = this.scriptableInputStream.read(1).charCodeAt(0);
      const byte2 = this.scriptableInputStream.read(1).charCodeAt(0);

      const fin = (byte1 & 0x80) !== 0;
      const opcode = byte1 & 0x0F;
      const masked = (byte2 & 0x80) !== 0;
      let payloadLength = byte2 & 0x7F;

      // Extended payload length
      if (payloadLength === 126) {
        const lengthBytes = this.scriptableInputStream.read(2);
        payloadLength = (lengthBytes.charCodeAt(0) << 8) | lengthBytes.charCodeAt(1);
      } else if (payloadLength === 127) {
        // For simplicity, we'll limit to 126 bytes extended length
        this.scriptableInputStream.read(8); // Skip 8 bytes
        return null;
      }

      // Read masking key
      let maskingKey = null;
      if (masked) {
        maskingKey = this.scriptableInputStream.read(4);
      }

      // Read payload
      const payload = this.scriptableInputStream.read(payloadLength);

      // Unmask if needed
      let unmaskedPayload = payload;
      if (masked && maskingKey) {
        unmaskedPayload = '';
        for (let i = 0; i < payload.length; i++) {
          unmaskedPayload += String.fromCharCode(
            payload.charCodeAt(i) ^ maskingKey.charCodeAt(i % 4)
          );
        }
      }

      return { opcode, payload: unmaskedPayload };
    } catch (e) {
      console.error("[CamouWS] Error parsing frame:", e);
      return null;
    }
  }

  _handleMessage(message) {
    try {
      const data = JSON.parse(message);
      console.log("[CamouWS] Received:", data);

      const handler = new ProtocolHandler();
      handler.handleCommand(data).then(result => {
        this.send({
          id: data.id,
          result: result
        });
      }).catch(error => {
        this.send({
          id: data.id,
          error: {
            message: error.message,
            stack: error.stack
          }
        });
      });
    } catch (e) {
      console.error("[CamouWS] Error handling message:", e);
      this.send({
        error: {
          message: "Invalid JSON",
          details: e.message
        }
      });
    }
  }

  send(data) {
    if (!this.handshakeComplete) return;

    const message = JSON.stringify(data);
    const payload = new TextEncoder().encode(message);

    // Create WebSocket frame (unmasked, text frame)
    const frame = new Uint8Array(2 + payload.length);
    frame[0] = 0x81; // FIN + text frame
    frame[1] = payload.length; // No mask, payload length
    frame.set(payload, 2);

    this._writeRaw(String.fromCharCode(...frame));
  }

  _writeRaw(data) {
    try {
      this.outputStream.write(data, data.length);
      this.outputStream.flush();
    } catch (e) {
      console.error("[CamouWS] Write error:", e);
      this.close();
    }
  }

  close() {
    try {
      this.inputStream.close();
      this.outputStream.close();
      this.transport.close(0);
      this.server.removeClient(this);
    } catch (e) {
      // Already closed
    }
  }
}

/**
 * Protocol Command Handler
 */
class ProtocolHandler {
  async handleCommand(cmd) {
    const method = cmd.method;
    const params = cmd.params || {};

    switch (method) {
      case 'Browser.getVersion':
        return this._getVersion();

      case 'Page.navigate':
        return this._navigate(params.url);

      case 'Page.evaluate':
        return this._evaluate(params.expression);

      case 'Page.getTitle':
        return this._getTitle();

      case 'Page.getURL':
        return this._getURL();

      case 'Page.querySelector':
        return this._querySelector(params.selector);

      case 'Page.click':
        return this._click(params.selector);

      case 'Page.type':
        return this._type(params.selector, params.text);

      case 'Page.screenshot':
        return this._screenshot();

      default:
        throw new Error(`Unknown method: ${method}`);
    }
  }

  _getCurrentBrowser() {
    const windowMediator = Cc["@mozilla.org/appshell/window-mediator;1"]
      .getService(Ci.nsIWindowMediator);
    const window = windowMediator.getMostRecentWindow("navigator:browser");
    if (!window) {
      throw new Error("No browser window found");
    }
    return window.gBrowser.selectedBrowser;
  }

  _getVersion() {
    return {
      version: Services.appinfo.version,
      userAgent: Cc["@mozilla.org/network/protocol;1?name=http"]
        .getService(Ci.nsIHttpProtocolHandler).userAgent
    };
  }

  async _navigate(url) {
    const browser = this._getCurrentBrowser();
    browser.loadURI(Services.io.newURI(url), {
      triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal()
    });

    // Wait for page load
    return new Promise((resolve) => {
      const progressListener = {
        onStateChange(webProgress, request, stateFlags, status) {
          if (stateFlags & Ci.nsIWebProgressListener.STATE_STOP &&
              stateFlags & Ci.nsIWebProgressListener.STATE_IS_NETWORK) {
            browser.removeProgressListener(progressListener);
            resolve({ success: true, url: browser.currentURI.spec });
          }
        },
        onLocationChange() {},
        onProgressChange() {},
        onStatusChange() {},
        onSecurityChange() {}
      };
      browser.addProgressListener(progressListener);
    });
  }

  _evaluate(expression) {
    const browser = this._getCurrentBrowser();
    const window = browser.contentWindow;

    try {
      const result = Cu.waiveXrays(window.eval(expression));
      return { value: this._serializeValue(result) };
    } catch (e) {
      throw new Error(`Evaluation failed: ${e.message}`);
    }
  }

  _serializeValue(value) {
    const type = typeof value;

    if (value === null) return null;
    if (value === undefined) return undefined;
    if (type === 'string' || type === 'number' || type === 'boolean') {
      return value;
    }
    if (Array.isArray(value)) {
      return value.map(v => this._serializeValue(v));
    }
    if (type === 'object') {
      // Simple object serialization
      const obj = {};
      for (const key in value) {
        obj[key] = this._serializeValue(value[key]);
      }
      return obj;
    }
    return String(value);
  }

  _getTitle() {
    const browser = this._getCurrentBrowser();
    return { title: browser.contentTitle };
  }

  _getURL() {
    const browser = this._getCurrentBrowser();
    return { url: browser.currentURI.spec };
  }

  _querySelector(selector) {
    const browser = this._getCurrentBrowser();
    const window = browser.contentWindow;
    const element = window.document.querySelector(selector);

    if (!element) {
      throw new Error(`Element not found: ${selector}`);
    }

    return {
      found: true,
      tagName: element.tagName,
      textContent: element.textContent.substring(0, 1000) // Limit text
    };
  }

  _click(selector) {
    const browser = this._getCurrentBrowser();
    const window = browser.contentWindow;
    const element = window.document.querySelector(selector);

    if (!element) {
      throw new Error(`Element not found: ${selector}`);
    }

    element.click();
    return { success: true };
  }

  _type(selector, text) {
    const browser = this._getCurrentBrowser();
    const window = browser.contentWindow;
    const element = window.document.querySelector(selector);

    if (!element) {
      throw new Error(`Element not found: ${selector}`);
    }

    element.value = text;
    element.dispatchEvent(new window.Event('input', { bubbles: true }));
    element.dispatchEvent(new window.Event('change', { bubbles: true }));

    return { success: true };
  }

  _screenshot() {
    const browser = this._getCurrentBrowser();
    const window = browser.contentWindow;

    const canvas = window.document.createElementNS("http://www.w3.org/1999/xhtml", "canvas");
    const context = canvas.getContext("2d");
    const width = window.innerWidth;
    const height = window.innerHeight;

    canvas.width = width;
    canvas.height = height;

    context.drawWindow(window, 0, 0, width, height, "rgb(255,255,255)");

    const dataUrl = canvas.toDataURL("image/png");
    return { screenshot: dataUrl };
  }
}
