const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const output = path.join(root, "dist");
const files = [
  "index.html",
  "ClickXMedia_Final_Ad_720p.mp4",
  "services.html",
  "contact.html",
  "account.html",
  "admin.html",
  "portal.html",
  "app.js",
  "account.js",
  "admincode.js",
  "checkout.html","inbox.js","policies.html","cart.js","cart.css","merchant.js","portal.js","upi.js","qr.js","upi.css",
  "stitch-effects.js",
  "stitch-theme.css",
  "tailwind.css",
  "favicon.png",
  "favicon.svg"
];

fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });

files.forEach((file) => {
  const source = path.join(root, file);
  if (!fs.existsSync(source)) {
    throw new Error(`Missing production file: ${file}`);
  }
  fs.copyFileSync(source, path.join(output, file));
});

fs.cpSync(path.join(root, "images"), path.join(output, "images"), { recursive: true });
