#!/usr/bin/env node
/**
 * CamouWS JavaScript/Node.js Client Example
 *
 * Shows how to connect to Camoufox via WebSocket and perform basic automation.
 *
 * Requirements:
 *     npm install ws
 *
 * Usage:
 *     node example_client.js
 */

const WebSocket = require('ws');

class CamouWSClient {
    constructor(url = 'ws://localhost:9222') {
        this.url = url;
        this.ws = null;
        this.messageId = 0;
        this.pendingCallbacks = new Map();
    }

    async connect() {
        return new Promise((resolve, reject) => {
            this.ws = new WebSocket(this.url);

            this.ws.on('open', () => {
                console.log(`Connected to ${this.url}`);
                resolve();
            });

            this.ws.on('message', (data) => {
                const response = JSON.parse(data.toString());
                const callback = this.pendingCallbacks.get(response.id);

                if (callback) {
                    this.pendingCallbacks.delete(response.id);

                    if (response.error) {
                        callback.reject(new Error(response.error.message));
                    } else {
                        callback.resolve(response.result || {});
                    }
                }
            });

            this.ws.on('error', (error) => {
                console.error('WebSocket error:', error);
                reject(error);
            });

            this.ws.on('close', () => {
                console.log('Disconnected');
            });
        });
    }

    disconnect() {
        if (this.ws) {
            this.ws.close();
        }
    }

    async sendCommand(method, params = null) {
        return new Promise((resolve, reject) => {
            this.messageId++;
            const message = {
                id: this.messageId,
                method: method
            };

            if (params) {
                message.params = params;
            }

            this.pendingCallbacks.set(this.messageId, { resolve, reject });
            this.ws.send(JSON.stringify(message));
            console.log(`→ ${method}`);
        }).then(result => {
            console.log(`← ${method} OK`);
            return result;
        });
    }

    async getVersion() {
        return this.sendCommand('Browser.getVersion');
    }

    async navigate(url) {
        return this.sendCommand('Page.navigate', { url });
    }

    async evaluate(expression) {
        const result = await this.sendCommand('Page.evaluate', { expression });
        return result.value;
    }

    async getTitle() {
        const result = await this.sendCommand('Page.getTitle');
        return result.title;
    }

    async getURL() {
        const result = await this.sendCommand('Page.getURL');
        return result.url;
    }

    async querySelector(selector) {
        return this.sendCommand('Page.querySelector', { selector });
    }

    async click(selector) {
        return this.sendCommand('Page.click', { selector });
    }

    async type(selector, text) {
        return this.sendCommand('Page.type', { selector, text });
    }

    async screenshot() {
        const result = await this.sendCommand('Page.screenshot');
        return result.screenshot;
    }
}

// Helper to wait
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function main() {
    const client = new CamouWSClient('ws://localhost:9222');

    try {
        // Connect
        await client.connect();

        // Get version
        const version = await client.getVersion();
        console.log(`\nBrowser: Firefox ${version.version}`);
        console.log(`User-Agent: ${version.userAgent}\n`);

        // Navigate to a page
        console.log('Navigating to example.com...');
        await client.navigate('https://example.com');
        await sleep(1000);

        // Get page info
        const title = await client.getTitle();
        const url = await client.getURL();
        console.log(`Title: ${title}`);
        console.log(`URL: ${url}\n`);

        // Evaluate JavaScript
        console.log('Running JavaScript...');
        const h1Text = await client.evaluate("document.querySelector('h1').textContent");
        console.log(`H1 text: ${h1Text}\n`);

        // Query element
        console.log('Finding element...');
        const element = await client.querySelector('p');
        console.log(`Found: ${element.tagName} - ${element.textContent.substring(0, 50)}...\n`);

        // Navigate to a search page
        console.log('Navigating to DuckDuckGo...');
        await client.navigate('https://duckduckgo.com');
        await sleep(2000);

        // Type into search box
        console.log('Typing into search box...');
        await client.type('#searchbox_input', 'Camoufox browser');
        await sleep(500);

        // Click search button
        console.log('Clicking search button...');
        await client.click("button[type='submit']");
        await sleep(2000);

        // Get new title
        const searchTitle = await client.getTitle();
        console.log(`Search results page: ${searchTitle}\n`);

        // Take screenshot
        console.log('Taking screenshot...');
        const screenshot = await client.screenshot();
        console.log(`Screenshot captured (${screenshot.length} bytes)\n`);

        // You can save the screenshot:
        // const fs = require('fs');
        // const base64Data = screenshot.replace(/^data:image\/png;base64,/, '');
        // fs.writeFileSync('screenshot.png', base64Data, 'base64');

        console.log('✅ All operations completed successfully!');

    } catch (error) {
        console.error('❌ Error:', error.message);
        console.error(error.stack);
    } finally {
        client.disconnect();
    }
}

// Run if executed directly
if (require.main === module) {
    main().catch(console.error);
}

module.exports = CamouWSClient;
