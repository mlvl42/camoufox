#!/usr/bin/env python3
"""
CamouWS Python Client Example

Shows how to connect to Camoufox via WebSocket and perform basic automation.

Requirements:
    pip install websockets

Usage:
    python example_client.py
"""

import asyncio
import json
import websockets


class CamouWSClient:
    """Simple WebSocket client for CamouWS protocol."""

    def __init__(self, url="ws://localhost:9222"):
        self.url = url
        self.ws = None
        self.message_id = 0
        self.pending_responses = {}

    async def connect(self):
        """Connect to CamouWS server."""
        self.ws = await websockets.connect(self.url)
        print(f"Connected to {self.url}")

    async def disconnect(self):
        """Disconnect from server."""
        if self.ws:
            await self.ws.close()
            print("Disconnected")

    async def send_command(self, method, params=None):
        """
        Send a command and wait for response.

        Args:
            method: Command method (e.g., "Page.navigate")
            params: Command parameters dict

        Returns:
            Response result dict

        Raises:
            Exception: If command returns an error
        """
        self.message_id += 1
        message = {
            "id": self.message_id,
            "method": method
        }
        if params:
            message["params"] = params

        # Send command
        await self.ws.send(json.dumps(message))
        print(f"→ {method}")

        # Wait for response
        response_text = await self.ws.recv()
        response = json.loads(response_text)

        # Check for errors
        if "error" in response:
            error = response["error"]
            raise Exception(f"{error['message']}")

        print(f"← {method} OK")
        return response.get("result", {})

    async def get_version(self):
        """Get browser version."""
        return await self.send_command("Browser.getVersion")

    async def navigate(self, url):
        """Navigate to a URL."""
        return await self.send_command("Page.navigate", {"url": url})

    async def evaluate(self, expression):
        """Execute JavaScript and return result."""
        result = await self.send_command("Page.evaluate", {"expression": expression})
        return result.get("value")

    async def get_title(self):
        """Get current page title."""
        result = await self.send_command("Page.getTitle")
        return result.get("title")

    async def get_url(self):
        """Get current page URL."""
        result = await self.send_command("Page.getURL")
        return result.get("url")

    async def query_selector(self, selector):
        """Find element by CSS selector."""
        return await self.send_command("Page.querySelector", {"selector": selector})

    async def click(self, selector):
        """Click an element."""
        return await self.send_command("Page.click", {"selector": selector})

    async def type(self, selector, text):
        """Type text into an input."""
        return await self.send_command("Page.type", {"selector": selector, "text": text})

    async def screenshot(self):
        """Take a screenshot."""
        result = await self.send_command("Page.screenshot")
        return result.get("screenshot")


async def main():
    """Example usage of CamouWS client."""

    client = CamouWSClient("ws://localhost:9222")

    try:
        # Connect
        await client.connect()

        # Get version
        version = await client.get_version()
        print(f"\nBrowser: Firefox {version['version']}")
        print(f"User-Agent: {version['userAgent']}\n")

        # Navigate to a page
        print("Navigating to example.com...")
        await client.navigate("https://example.com")
        await asyncio.sleep(1)  # Wait for page load

        # Get page info
        title = await client.get_title()
        url = await client.get_url()
        print(f"Title: {title}")
        print(f"URL: {url}\n")

        # Evaluate JavaScript
        print("Running JavaScript...")
        result = await client.evaluate("document.querySelector('h1').textContent")
        print(f"H1 text: {result}\n")

        # Query element
        print("Finding element...")
        element = await client.query_selector("p")
        print(f"Found: {element['tagName']} - {element['textContent'][:50]}...\n")

        # Navigate to a search page (example with forms)
        print("Navigating to DuckDuckGo...")
        await client.navigate("https://duckduckgo.com")
        await asyncio.sleep(2)

        # Type into search box
        print("Typing into search box...")
        await client.type("#searchbox_input", "Camoufox browser")
        await asyncio.sleep(0.5)

        # Click search button
        print("Clicking search button...")
        await client.click("button[type='submit']")
        await asyncio.sleep(2)

        # Get new title
        title = await client.get_title()
        print(f"Search results page: {title}\n")

        # Take screenshot
        print("Taking screenshot...")
        screenshot_data = await client.screenshot()
        print(f"Screenshot captured ({len(screenshot_data)} bytes)\n")

        # You can save the screenshot:
        # import base64
        # with open("screenshot.png", "wb") as f:
        #     # Remove data:image/png;base64, prefix
        #     img_data = screenshot_data.split(',')[1]
        #     f.write(base64.b64decode(img_data))

        print("✅ All operations completed successfully!")

    except Exception as e:
        print(f"❌ Error: {e}")
        import traceback
        traceback.print_exc()

    finally:
        await client.disconnect()


if __name__ == "__main__":
    asyncio.run(main())
