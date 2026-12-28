Build a modern, fast, client-side QR code generator web app with a clean,
tactile aesthetic inspired by Linear and Raycast.

Core Functionality

• Live Instant Preview: Update the QR code in real time as the user types or
adjusts settings—no "Generate" button needed.

• Content Types (Tabs):
	• URL / Text: Standard link or plain text input
	(default to a sample URL so a live QR code renders
	immediately on page load).
	
	• Wi-Fi: Network Name (SSID), Password, Encryption type
	(WPA/WPA2, WEP, None), and a "Hidden Network" checkbox.
	
	• vCard (Contact): First/Last name, Phone, Email, Company,
	and Website.
	
	• Email: Recipient address, Subject, and Body.
	
• Customization Controls:
	• Colors: Foreground color picker, background color picker,
	and a toggle for a transparent background. Include 4–5 curated
	high-contrast color presets.
	
	• Styling: Dot style selector (Square, Rounded, Dots) and
	Corner eye style selector (Square, Extra Rounded, Dot).
	
	• Center Logo: Drag-and-drop or file upload for a center logo
	(PNG/SVG/JPG) with a size slider and a "Remove Logo" button.
	Automatically bump error correction to High (H) when a logo is added.
	
	• Technical Settings: Error correction level selector (L, M, Q, H)
	and quiet zone (margin) size slider.
	
• Export & Utility:
	• Download buttons for PNG (with resolution options: 512px,
	1024px, 2048px) and SVG (vector).
	
	• A Copy Image to Clipboard button with a brief "Copied!"
	toast notification.
	
	• Contrast Warning: Show a subtle, helpful warning badge
	if the foreground and background colors have low contrast that
	could hurt scannability.

Layout & UI Design

       • Split-Screen Workspace: A two-column layout on desktop
       (controls on the left, sticky live QR preview + download
       actions on the right) that stacks cleanly on mobile.
       
       • Theme: Crisp light mode default with a sleek dark mode
       toggle in the top header.
       
       • Library: Use qr-code-styling (or a comparable client-side
       canvas/SVG QR library) so custom dot shapes, corner eyes, and
       embedded logos render sharply and export cleanly.
       
       • Zero Backend: Keep everything 100% client-side in the
       browser for instant speed and user privacy.

Technical Requirements:
- Use HTML, CSS, JavaScript and Next.js in a single index.html file.
- Install packages locally.
- Make layout compatible for both desktop and mobile rendering.
- Use beautiful modern UI.
- Ensure all control elements work.
- Test the application for runtime errors and fix any issues.